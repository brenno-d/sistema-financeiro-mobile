import axios from 'axios';

export const url = "https://pinqndiuokwcybulhvez.supabase.co";
const chave = "sb_publishable_LyNOu1VMmHUsyIIlhp7wwA_jWV9ozOz";

function chavePublicaValida(valor) {
  if (valor.startsWith('sb_publishable_')) return true;
  try {
    const codigo = valor.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(codigo)).role === 'anon';
  } catch {
    return false;
  }
}

export const configurado = /^https:\/\/[^/?#@]+$/i.test(url) && chavePublicaValida(chave);

export class SupabaseError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const api = axios.create({
  baseURL: url,
  timeout: 20000,
  headers: { apikey: chave },
  responseType: 'text',
  validateStatus: () => true,
});

export async function requisitar(caminho, {
  token, body, signal, headers, includeRange, method = body === undefined ? 'GET' : 'POST',
} = {}) {
  if (!configurado) throw new Error('Configure a conexão para sincronizar.');

  const cabecalhos = {};
  if (token) cabecalhos.Authorization = 'Bearer ' + token;
  if (body !== undefined) cabecalhos['Content-Type'] = 'application/json';
  let resposta;
  try {
    resposta = await api.request({
      url: caminho, method, data: body, signal, headers: { ...cabecalhos, ...headers },
    });
  } catch {
    throw new SupabaseError('Sincronização indisponível no momento. As alterações continuam no aparelho.', 0);
  }

  let dados;
  try {
    dados = resposta.data ? JSON.parse(resposta.data) : null;
  } catch {
    throw new SupabaseError('O serviço de sincronização retornou uma resposta inválida.', resposta.status);
  }

  if (resposta.status < 200 || resposta.status >= 300) {
    const mensagem = dados?.message ?? dados?.msg ?? dados?.error_description;
    throw new SupabaseError(
      mensagem ?? 'Não foi possível acessar o serviço de sincronização.',
      resposta.status, dados?.error_code ?? dados?.code,
    );
  }

  if (includeRange) return { data: dados, range: resposta.headers.get('Content-Range') ?? null };
  return dados;
}
