import * as SecureStore from 'expo-secure-store';
import { requisitar, SupabaseError, url } from './api';

const chaveDaSessao = 'financas.supabase.session';
const enderecoDaConfirmacao = process.env.EXPO_PUBLIC_SUPABASE_AUTH_REDIRECT_URL?.trim() || 'financas://auth/confirmado';
const redirecionamento = '?redirect_to=' + encodeURIComponent(enderecoDaConfirmacao);

function requisitarAuth(caminho, body) {
  return requisitar('/auth/v1/' + caminho, { body });
}

function acessoDaResposta(resposta) {
  return { token: resposta.access_token, expires: Date.now() + resposta.expires_in * 1000 };
}

export async function entrar(email, senha) {
  const resposta = await requisitarAuth('token?grant_type=password', { email, password: senha });
  const perfis = await requisitar('/rest/v1/rpc/vincular_usuario_auth', { token: resposta.access_token, body: {} });
  const perfil = perfis?.[0];
  if (!perfil?.cd_usuario || !resposta.user?.id || !resposta.refresh_token) {
    throw new Error('O perfil financeiro está indisponível.');
  }
  const sessao = {
    url, id: resposta.user.id, userId: perfil.cd_usuario,
    email: resposta.user.email, name: perfil.nm_usuario, refresh: resposta.refresh_token,
  };
  await salvarSessao(sessao);
  return { session: sessao, access: acessoDaResposta(resposta) };
}

export async function cadastrar(nome, email, senha) {
  const resposta = await requisitarAuth('signup' + redirecionamento, { email, password: senha, data: { nome } });
  if (resposta?.access_token) return 'Conta criada. Entre com seu e-mail e senha.';
  return 'Confirme sua conta pelo link enviado ao seu e-mail.';
}

export function reenviarConfirmacao(email) {
  return requisitarAuth('resend' + redirecionamento, { email, type: 'signup' });
}

export function solicitarRedefinicao(email) {
  return requisitarAuth('recover', { email });
}

function lerProvaDeRecuperacao(email, entrada) {
  if (/^\d{6,10}$/.test(entrada)) {
    return { email, token: entrada };
  }

  if (/^https:\/\/\S+$/.test(entrada)) {
    try {
      const link = new URL(entrada);
      const parametros = link.searchParams;
      const tipo = parametros.get('type');
      const linkDoSupabase = link.origin === url && link.pathname === '/auth/v1/verify';
      const linkDeRecuperacao = tipo === 'recovery' ||
        (!tipo && parametros.get('rota') === 'redefinir-senha');
      const hash = parametros.get('token_hash') ?? (linkDoSupabase ? parametros.get('token') : null);
      if (linkDeRecuperacao && /^[A-Za-z0-9_-]{16,256}$/.test(hash ?? '')) {
        return { token_hash: hash };
      }
    } catch {
      // A mesma mensagem cobre links malformados.
    }
  }

  throw new Error('Cole o link de recuperação ou digite o código recebido por e-mail.');
}

export async function verificarRecuperacao(email, entrada) {
  const prova = lerProvaDeRecuperacao(email, entrada.trim());
  const resposta = await requisitarAuth('verify', { type: 'recovery', ...prova });
  const token = resposta?.access_token;
  if (typeof token !== 'string' || !token) {
    throw new SupabaseError('Resposta de recuperação inválida.', 502);
  }
  if (typeof resposta.user?.email !== 'string' || resposta.user.email.toLowerCase() !== email) {
    encerrarRecuperacao(token);
    throw new Error('Use o link ou código enviado para o e-mail informado.');
  }
  return token;
}

export function atualizarSenha(token, senha) {
  return requisitar('/auth/v1/user', { method: 'PUT', token, body: { password: senha } });
}

export function encerrarRecuperacao(token) {
  if (token) {
    void requisitar('/auth/v1/logout?scope=local', { token, body: {} }).catch(() => {});
  }
}

export async function restaurarSessao() {
  const json = await SecureStore.getItemAsync(chaveDaSessao);
  if (!json) return null;

  const sessao = JSON.parse(json);
  if (sessao?.url !== url || !sessao.id || !sessao.refresh) return null;
  return sessao;
}

function salvarSessao(sessao) {
  return SecureStore.setItemAsync(chaveDaSessao, JSON.stringify(sessao));
}

export function limparSessao() {
  return SecureStore.deleteItemAsync(chaveDaSessao);
}

export function identificadorDaSessao(sessao) {
  return sessao.url + '|' + sessao.id;
}

export function mensagemDeAutenticacao(erro) {
  const mensagens = {
    invalid_credentials: 'E-mail ou senha incorretos.',
    email_not_confirmed: 'Confirme seu e-mail antes de entrar.',
    user_already_exists: 'Este e-mail já está cadastrado.',
    email_exists: 'Este e-mail já está cadastrado.',
    weak_password: 'A senha precisa ter pelo menos 8 caracteres.',
    PGRST202: 'O serviço de perfil precisa ser configurado.',
  };
  return mensagens[erro.code] ?? erro.message;
}

export function criarSessaoAutenticada(sessao, acessoInicial) {
  let sessaoAtual = sessao;
  let acesso = acessoInicial;
  let renovacao;

  async function atualizarAcesso() {
    try {
      const resposta = await requisitarAuth('token?grant_type=refresh_token', { refresh_token: sessaoAtual.refresh });
      if (resposta.user?.id !== sessaoAtual.id || !resposta.refresh_token || !resposta.access_token) {
        throw new SupabaseError('Entre novamente para sincronizar.', 401);
      }
      sessaoAtual = { ...sessaoAtual, refresh: resposta.refresh_token };
      await salvarSessao(sessaoAtual);
      acesso = acessoDaResposta(resposta);
      return acesso.token;
    } catch (erro) {
      if ([400, 401, 403].includes(erro.status)) {
        throw new SupabaseError('Entre novamente para sincronizar.', 401, erro.code);
      }
      throw erro;
    }
  }

  function renovarToken() {
    // As consultas dividem a mesma renovação enquanto ela estiver em andamento.
    if (!renovacao) {
      renovacao = atualizarAcesso().finally(() => { renovacao = null; });
    }
    return renovacao;
  }

  async function requisitarAutorizado(caminho, opcoes = {}) {
    const token = acesso?.expires > Date.now() + 30000 ? acesso.token : await renovarToken();
    try {
      return await requisitar(caminho, { ...opcoes, token });
    } catch (erro) {
      if (erro.status !== 401 || opcoes.signal?.aborted) throw erro;
      const tokenAtual = acesso?.token !== token ? acesso?.token : await renovarToken();
      return requisitar(caminho, { ...opcoes, token: tokenAtual });
    }
  }

  return {
    requisitarAutorizado,
    aguardarRenovacao: () => renovacao?.catch(() => {}),
  };
}
