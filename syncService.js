import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { randomUUID } from 'expo-crypto';
import {
  adicionarNaFila, buscarDadosDoMes, buscarFila, buscarUltimaRevisao, confirmarEnvio,
  corrigirOperacao, descartarOperacao, prepararEnvio, registrarFalhaNaFila, salvarDadosDoMes,
} from './storage';
import { buscarLancamentosAntigos } from './services/dadosAntigos';
import { criarClienteFinanceiro, montarOperacao, mensagemMigracao, mensagemDeOperacao } from './services/api/supabase';
import { identificadorDaSessao } from './services/api/autenticacao';
import { montarDadosDoMes } from './src/financeiro/mes';
import { dataEmSaoPaulo } from './src/financeiro/formatar';
import { idsRelacionados, resolverReferencias } from './src/financeiro/lancamentos';

function lancamentoPodeSerCorrigido(erro) {
  return [400, 409, 422].includes(erro.status) && erro.code !== 'PGRST204';
}

async function enviarFila(usuario, cliente, sinal, podeEnviar) {
  const fila = await buscarFila(usuario);
  const operacoesPorId = new Map(fila.map(operacao => [operacao.cd_operacao, operacao]));
  let enviouAlguma;

  do {
    enviouAlguma = false;
    for (const operacao of fila) {
      if (!podeEnviar()) return;
      if (operacao.ds_confirmacao || operacao.ds_erro) continue;

      const perdeuReferencia = idsRelacionados(operacao.ds_dados_operacao).some(id => !operacoesPorId.has(id));
      if (perdeuReferencia) {
        operacao.ds_erro = 'Um registro vinculado foi removido. Selecione outra conta ou cartão.';
        await registrarFalhaNaFila(usuario, operacao.cd_operacao, operacao.ds_erro);
        continue;
      }

      const dados = resolverReferencias(operacao.ds_dados_operacao, operacoesPorId);
      if (!dados) continue;

      const envio = operacao.ds_requisicao ?? await montarOperacao(operacao.id_requisicao, dados);
      if (!operacao.ds_requisicao && !await prepararEnvio(usuario, operacao.cd_operacao, envio)) continue;

      try {
        const confirmacao = await cliente.enviarOperacao(envio, sinal);
        await confirmarEnvio(usuario, operacao.cd_operacao, confirmacao);
        operacao.ds_confirmacao = confirmacao;
        enviouAlguma = true;
      } catch (erro) {
        if (sinal.aborted) return;
        if (!lancamentoPodeSerCorrigido(erro)) {
          if (erro.code === '42501') erro.operacaoId = operacao.cd_operacao;
          throw erro;
        }

        operacao.ds_erro = mensagemDeOperacao(erro);
        await registrarFalhaNaFila(usuario, operacao.cd_operacao, operacao.ds_erro);
      }
    }
  } while (enviouAlguma && fila.some(operacao => !operacao.ds_confirmacao && !operacao.ds_erro));
}

async function enviarFilaComAviso(usuario, cliente, sinal, podeEnviar) {
  try {
    await enviarFila(usuario, cliente, sinal, podeEnviar);
    return null;
  } catch (erro) {
    if (erro.code === 'PGRST202') return mensagemDeOperacao(erro);
    throw erro;
  }
}

function descreverErro(erro) {
  if (erro.status === 401) return 'Entre novamente para sincronizar.';
  if (erro.status === 0 || ['42501', 'PGRST202'].includes(erro.code)) return mensagemDeOperacao(erro);
  return 'Falha na sincronização. Tente novamente.';
}

export function useFinanceiro(sessao, acessoInicial) {
  const usuario = identificadorDaSessao(sessao);
  const cliente = useMemo(() => criarClienteFinanceiro(sessao, acessoInicial), [sessao, acessoInicial]);

  const [mes, setMes] = useState(() => dataEmSaoPaulo().slice(0, 7));
  const [dadosLocais, setDadosLocais] = useState({ mes, fila: [] });
  const [lancamentosAntigos, setLancamentosAntigos] = useState([]);
  const [sincronizando, setSincronizando] = useState(false);
  const [online, setOnline] = useState(null);
  const [erroSincronizacao, setErroSincronizacao] = useState(null);
  const [erroArmazenamento, setErroArmazenamento] = useState(null);

  const mesSelecionado = useRef(mes);
  const cicloAtual = useRef(null);
  const conexao = useRef(null);
  const sincronizacaoSolicitada = useRef(false);
  const sincronizacaoEmAndamento = useRef(null);
  const tentarNovamente = useRef(false);
  const versaoDaLeitura = useRef(0);

  const atualizarTela = useCallback(async () => {
    const sinal = cicloAtual.current?.signal;
    if (!sinal || sinal.aborted) return;

    const leitura = ++versaoDaLeitura.current;
    const mesDaLeitura = mesSelecionado.current;
    const leituraAtual = () => !sinal.aborted && leitura === versaoDaLeitura.current;
    try {
      const { mesSalvo, ultimoMesSalvo } = await buscarDadosDoMes(usuario, mesDaLeitura);
      const fila = await buscarFila(usuario);
      if (!leituraAtual()) return;

      setDadosLocais({ mes: mesDaLeitura, mesSalvo, ultimoMesSalvo, fila });
      setErroArmazenamento(null);
    } catch {
      if (leituraAtual()) setErroArmazenamento('Não foi possível abrir o SQLite. Tente novamente.');
    }
  }, [usuario]);

  const sincronizar = useCallback(() => {
    sincronizacaoSolicitada.current = true;
    const sinal = cicloAtual.current?.signal;
    if (!sinal || sinal.aborted || conexao.current === false || sincronizacaoEmAndamento.current) return;

    const podeEnviar = () => !sinal.aborted && conexao.current !== false;

    async function sincronizarMes() {
      const avisoDaFila = await enviarFilaComAviso(usuario, cliente, sinal, podeEnviar);
      if (!podeEnviar()) return;

      const revisao = await buscarUltimaRevisao(usuario);
      const mesAtual = mesSelecionado.current;
      const painel = await cliente.buscarPainel(mesAtual, sinal);
      await salvarDadosDoMes(usuario, mesAtual, revisao, painel);

      const aviso = avisoDaFila ?? (painel.sincronizacao_disponivel ? null : mensagemMigracao);
      tentarNovamente.current = Boolean(aviso);
      if (!sinal.aborted) setErroSincronizacao(aviso ? { status: 503, mensagem: aviso } : null);
    }

    async function processarPedidos() {
      try {
        while (sincronizacaoSolicitada.current && podeEnviar()) {
          sincronizacaoSolicitada.current = false;
          try {
            await sincronizarMes();
          } catch (erro) {
            tentarNovamente.current = erro.status !== 401;
            if (!sinal.aborted) {
              setErroSincronizacao({
                status: erro.status,
                operacaoId: erro.operacaoId,
                mensagem: descreverErro(erro),
              });
            }
          }
          if (!sinal.aborted) await atualizarTela();
        }
      } finally {
        sincronizacaoEmAndamento.current = null;
        const sinalAtual = cicloAtual.current?.signal;
        if (sinalAtual && !sinalAtual.aborted) {
          setSincronizando(false);
          if (sinalAtual !== sinal && sincronizacaoSolicitada.current) sincronizar();
        }
      }
    }

    setSincronizando(true);
    sincronizacaoEmAndamento.current = processarPedidos();
  }, [atualizarTela, cliente, usuario]);

  useEffect(() => {
    const controlador = new AbortController();
    cicloAtual.current = controlador;
    void atualizarTela();

    async function carregarLancamentosAntigos() {
      try {
        const lancamentos = await buscarLancamentosAntigos(sessao.email);
        if (!controlador.signal.aborted) setLancamentosAntigos(lancamentos);
      } catch {
      }
    }

    carregarLancamentosAntigos();

    const pararDeOuvirConexao = NetInfo.addEventListener(rede => {
      const semInternet = rede.isConnected === false || rede.isInternetReachable === false;
      const disponivel = semInternet ? false : rede.isConnected;
      const voltouAConectar = disponivel === true && conexao.current !== true;
      conexao.current = disponivel;
      setOnline(disponivel);
      if (voltouAConectar) sincronizar();
    });

    const estadoDoApp = AppState.addEventListener('change', estado => {
      if (estado !== 'active') return;
      NetInfo.refresh().catch(() => {});
      sincronizar();
    });

    const timer = setInterval(() => {
      if (tentarNovamente.current && AppState.currentState === 'active' &&
          conexao.current !== false && !sincronizacaoEmAndamento.current) {
        sincronizar();
      }
    }, 45000);

    return () => {
      controlador.abort();
      cicloAtual.current = null;
      pararDeOuvirConexao();
      estadoDoApp.remove();
      clearInterval(timer);
    };
  }, [atualizarTela, sincronizar, sessao.email]);

  function selecionarMes(novoMes) {
    if (novoMes === mesSelecionado.current) return;
    mesSelecionado.current = novoMes;
    setMes(novoMes);
    void atualizarTela();
    if (conexao.current === true) sincronizar();
  }

  async function salvarLancamento(lancamento, { operacao, idAntigo } = {}) {
    const horario = operacao?.ds_dados_operacao.ocorrido_em ?? new Date().toISOString();
    const dados = { ...lancamento, ocorrido_em: horario };
    if (operacao) await corrigirOperacao(usuario, operacao.cd_operacao, randomUUID(), dados);
    else await adicionarNaFila(usuario, randomUUID(), dados, idAntigo);

    await atualizarTela();
    sincronizar();
  }

  async function removerDaFila(operacao) {
    const fila = await buscarFila(usuario);
    const temDependentes = fila.some(item =>
      !item.ds_confirmacao && idsRelacionados(item.ds_dados_operacao).includes(operacao.cd_operacao)
    );
    if (temDependentes) throw new Error('Remova primeiro as operações que dependem deste registro.');

    await descartarOperacao(usuario, operacao.cd_operacao);
    await atualizarTela();
  }

  async function encerrarSincronizacao() {
    cicloAtual.current?.abort();
    await sincronizacaoEmAndamento.current;
    await cliente.aguardarRenovacao();
  }

  const dadosDoMes = useMemo(() => {
    const mesSalvo = dadosLocais.mes === mes ? dadosLocais.mesSalvo : null;
    const ultimoMesSalvo = mesSalvo ? null : dadosLocais.ultimoMesSalvo ?? dadosLocais.mesSalvo;
    return montarDadosDoMes(mesSalvo, ultimoMesSalvo, mes, dadosLocais.fila);
  }, [dadosLocais, mes]);

  const operacoesPendentes = dadosLocais.fila.filter(operacao => !operacao.ds_confirmacao);
  const idsImportados = new Set(dadosLocais.fila.map(operacao => operacao.id_lancamento_antigo).filter(Boolean));

  return {
    mes, selecionarMes, dadosDoMes, operacoesPendentes, sincronizando, online,
    erroSincronizacao, erroArmazenamento,
    mesBaixado: dadosLocais.mes === mes && Boolean(dadosLocais.mesSalvo),
    temDadosDeReferencia: Boolean(dadosLocais.mesSalvo || dadosLocais.ultimoMesSalvo),
    lancamentosAntigos: lancamentosAntigos.filter(item => !idsImportados.has(item.idAntigo)),
    salvarLancamento, removerDaFila, sincronizar, encerrarSincronizacao,
  };
}
