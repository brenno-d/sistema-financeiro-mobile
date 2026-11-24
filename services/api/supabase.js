import * as Crypto from 'expo-crypto';
import { dadosParaApi } from '../../src/financeiro/lancamentos';
import { dataEmSaoPaulo, mesesHistoricoDespesas, mudarMes } from '../../src/financeiro/formatar';
import bancos from '../../assets/bancos.json';
import { criarSessaoAutenticada } from './autenticacao';

async function consultarTabelaOpcional(consulta) {
  try {
    return { dados: await consulta, disponivel: true };
  } catch (erro) {
    if (erro.status === 404 && ['42P01', 'PGRST205'].includes(erro.code)) {
      return { dados: [], disponivel: false };
    }
    throw erro;
  }
}

export function criarClienteFinanceiro(sessao, acessoInicial) {
  const { requisitarAutorizado, aguardarRenovacao } = criarSessaoAutenticada(sessao, acessoInicial);

  async function buscarRegistros(tabela, colunaDeOrdem, sinal, filtros = {}) {
    const consulta = new URLSearchParams({
      select: '*',
      order: colunaDeOrdem + '.asc',
      ...filtros,
      limit: '500',
    });
    const registros = [];

    while (true) {
      consulta.set('offset', String(registros.length));
      const { data: pagina, range: intervalo } = await requisitarAutorizado('/rest/v1/' + tabela + '?' + consulta, {
        signal: sinal,
        headers: { Prefer: 'count=exact' },
        includeRange: true,
      });
      if (!Array.isArray(pagina)) throw new Error('Dados inválidos recebidos na sincronização.');

      registros.push(...pagina);
      const total = Number(intervalo?.split('/')[1]);
      if (!pagina.length || (Number.isFinite(total) && registros.length >= total)) return registros;
    }
  }

  function buscarDoUsuario(tabela, colunaDeOrdem, sinal, filtros = {}) {
    return buscarRegistros(tabela, colunaDeOrdem, sinal, { ...filtros, id_usuario: 'eq.' + sessao.userId });
  }

  async function buscarLancamentos(mes, sinal) {
    const inicio = mudarMes(mes, -5) + '-01T00:00:00-03:00';
    const inicioDeDespesas = mudarMes(mes, 1 - mesesHistoricoDespesas) + '-01T00:00:00-03:00';
    const fim = mudarMes(mes, 1) + '-01T00:00:00-03:00';
    const entreDatas = (campo, desde = inicio) => campo + '.gte.' + desde + ',' + campo + '.lt.' + fim;
    const filtroPorData = campo => ({ and: '(' + entreDatas(campo) + ')' });
    const filtroDeDespesas = {
      or: '(and(' + entreDatas('dt_saida', inicioDeDespesas) + '),and(ic_pago.eq.true,' +
        entreDatas('dt_pagamento', inicioDeDespesas) + '))',
    };

    const [historico_entradas, historico_saidas, transferencias, fixas, pendentes] = await Promise.all([
      buscarDoUsuario('tb_entradas', 'cd_entrada', sinal, filtroPorData('dt_entrada')),
      buscarDoUsuario('tb_saidas', 'cd_saida', sinal, filtroDeDespesas),
      buscarDoUsuario('tb_transferencias', 'cd_transferencia', sinal, filtroPorData('dt_transferencia')),
      buscarDoUsuario('tb_saidas_fixas', 'cd_saida_fixa', sinal, { ic_ativa: 'eq.true' }),
      buscarDoUsuario('tb_saidas', 'cd_saida', sinal, { ic_pago: 'eq.false' }),
    ]);
    return { historico_entradas, historico_saidas, transferencias, fixas, pendentes };
  }

  async function atualizarSaldos(funcao, sinal) {
    try {
      await requisitarAutorizado('/rest/v1/rpc/' + funcao, { body: {}, signal: sinal });
      return true;
    } catch (erro) {
      if (erro.status === 404 && erro.code === 'PGRST202') return false;
      throw erro;
    }
  }

  async function buscarContas(sinal) {
    const saldosAtualizados = Promise.all([
      atualizarSaldos('fn_atualizar_saldos_receitas', sinal),
      atualizarSaldos('fn_atualizar_saldos_movimentacoes', sinal),
    ]);

    async function buscarContasAtivas() {
      // A consulta de contas aguarda as duas chamadas de saldo.
      await saldosAtualizados;
      return buscarDoUsuario('tb_contas_usuarios', 'cd_conta_usuario', sinal, { ic_ativa: 'eq.true' });
    }

    const [contas, detalhes, pix, cartoes, [creditoReceitas, saldoMovimentacoes]] = await Promise.all([
      buscarContasAtivas(),
      consultarTabelaOpcional(buscarDoUsuario('tb_detalhes_contas', 'id_conta_usuario', sinal)),
      consultarTabelaOpcional(buscarDoUsuario('tb_chaves_pix', 'cd_chave_pix', sinal)),
      consultarTabelaOpcional(buscarDoUsuario('tb_cartoes', 'cd_cartao', sinal)),
      saldosAtualizados,
    ]);
    return {
      contas,
      detalhes_contas: detalhes.dados,
      chaves_pix: pix.dados,
      cartoes: cartoes.dados,
      extensao_disponivel: detalhes.disponivel && pix.disponivel && cartoes.disponivel,
      credito_receitas_disponivel: creditoReceitas,
      saldo_movimentacoes_disponivel: saldoMovimentacoes,
    };
  }

  async function buscarCadastros(sinal) {
    const [categorias_entrada, categorias_saida, formas_pagamento, tipos_conta] = await Promise.all([
      buscarRegistros('tb_categoria_entrada', 'cd_categoria_entrada', sinal),
      buscarRegistros('tb_categorias_saidas', 'cd_categoria_saida', sinal),
      buscarRegistros('tb_formas_pagamentos', 'cd_forma_pagamento', sinal),
      buscarRegistros('tb_tipos_contas', 'cd_tipo_conta', sinal),
    ]);
    return { categorias_entrada, categorias_saida, formas_pagamento, tipos_conta };
  }

  async function podeVincularMeta(sinal) {
    const consulta = new URLSearchParams({
      select: 'id_meta_gasto',
      id_usuario: 'eq.' + sessao.userId,
      limit: '0',
    });
    try {
      await requisitarAutorizado('/rest/v1/tb_saidas?' + consulta, { signal: sinal });
      return true;
    } catch (erro) {
      if (['42703', 'PGRST204'].includes(erro.code)) return false;
      throw erro;
    }
  }

  async function buscarRecursosOpcionais(sinal) {
    const [metas, receitasFixas, fila, vinculoMetaDisponivel] = await Promise.all([
      consultarTabelaOpcional(buscarDoUsuario('tb_metas_gastos', 'cd_meta_gasto', sinal)),
      consultarTabelaOpcional(buscarDoUsuario('tb_entradas_fixas', 'cd_entrada_fixa', sinal, { ic_ativa: 'eq.true' })),
      consultarTabelaOpcional(requisitarAutorizado('/rest/v1/tb_operacoes_mobile?select=operacao&limit=0', { signal: sinal })),
      podeVincularMeta(sinal),
    ]);
    return {
      metas_lancamento: metas.dados,
      fixas_entrada: receitasFixas.dados,
      metas_disponiveis: metas.disponivel,
      vinculo_meta_disponivel: metas.disponivel && vinculoMetaDisponivel,
      entradas_recorrentes_disponiveis: receitasFixas.disponivel,
      bancos_disponiveis: receitasFixas.disponivel,
      sincronizacao_disponivel: fila.disponivel,
    };
  }

  async function buscarPainel(mes, sinal) {
    const [contas, lancamentos, cadastros, recursosOpcionais] = await Promise.all([
      buscarContas(sinal),
      buscarLancamentos(mes, sinal),
      buscarCadastros(sinal),
      buscarRecursosOpcionais(sinal),
    ]);
    return {
      mes,
      hoje: dataEmSaoPaulo(),
      ...lancamentos,
      ...contas,
      ...cadastros,
      ...recursosOpcionais,
      bancos,
      meses_historico_saidas: mesesHistoricoDespesas,
    };
  }

  async function enviarOperacao(envio, sinal) {
    const editando = ['editar_entrada', 'editar_saida'].includes(envio.p_acao);
    const funcao = editando ? 'fn_editar_lancamento_mobile' : 'fn_sincronizar_financas';
    try {
      const confirmacao = await requisitarAutorizado('/rest/v1/rpc/' + funcao, { body: envio, signal: sinal });
      if (!(Number(confirmacao?.id) > 0)) throw new Error('A sincronização não confirmou a operação.');
      return confirmacao;
    } catch (erro) {
      if (editando && erro.code === 'PGRST202') erro.avisoMigracao = 'Ative a migração 007 para sincronizar edições.';
      throw erro;
    }
  }

  return { buscarPainel, enviarOperacao, aguardarRenovacao };
}

export async function montarOperacao(id, lancamento) {
  const [acao, dados] = dadosParaApi(lancamento);
  const json = JSON.stringify([acao, dados]);
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, json);
  return { p_operacao: id, p_hash: hash, p_acao: acao, p_dados: dados };
}

export const mensagemMigracao = 'Ative a migração 004 para sincronizar alterações.';

export function mensagemDeOperacao(erro) {
  if (erro.code === 'PGRST202') return erro.avisoMigracao ?? mensagemMigracao;
  if (erro.code === '42501') return 'Permissão negada na sincronização (42501). ' + erro.message;
  if (erro.code === '23505') return 'Já existe um registro com esses dados.';
  if (erro.code === '23503') return 'A conta, categoria ou cartão vinculado está indisponível.';
  if (erro.code === '23514' || erro.code === '22P02') return 'Confira os dados informados.';
  if (erro.code === 'P0002') return 'O registro não está mais disponível.';
  return erro.message;
}
