import { dataEmSaoPaulo, diaDaData, diaDoMes, emCentavos, mesesHistoricoDespesas, mudarMes } from './formatar';
import { colunasComReferencia, dadosParaApi, idEhLocal, idsRelacionados, idTemporario, montarLinhas, resolverIdLocal } from './lancamentos';

export function despesasFixasDoMes(dadosDoMes, mes = dadosDoMes.mes) {
  return dadosDoMes.fixas
    .filter(
      (recorrencia) =>
        recorrencia.dt_inicio.slice(0, 7) <= mes &&
        (!recorrencia.dt_fim || recorrencia.dt_fim.slice(0, 7) >= mes)
    )
    .map((recorrencia) => ({
      ...recorrencia,
      vencimento: diaDoMes(mes, recorrencia.dt_dia_saida_fixa),
    }));
}

function projetarDespesa(recorrencia) {
  return {
    id_saida_fixa: recorrencia.cd_saida_fixa,
    cd_saida: 'fixa:' + recorrencia.cd_saida_fixa,
    projetada: true,
    ds_motivo_saida: recorrencia.nm_saida_fixa,
    vl_saida: recorrencia.vl_saida_fixa,
    id_conta_usuario: recorrencia.id_conta_usuario,
    id_categoria_saida: recorrencia.id_categoria_saida,
    id_forma_pagamento: recorrencia.id_forma_pagamento,
    id_cartao: recorrencia.id_cartao,
    dt_vencimento: recorrencia.vencimento,
    dt_saida: recorrencia.vencimento,
    ic_pago: false,
    localPending: recorrencia.localPending,
  };
}

function projetarReceita(recorrencia, mes) {
  return {
    id_entrada_fixa: recorrencia.cd_entrada_fixa,
    cd_entrada: 'fixa:' + recorrencia.cd_entrada_fixa + ':' + mes,
    projetada: true,
    dt_entrada: diaDoMes(mes, recorrencia.dt_inicio.slice(8, 10)),
    ds_motivo_entrada: recorrencia.ds_motivo_entrada,
    vl_entrada: recorrencia.vl_entrada,
    id_categoria_entrada: recorrencia.id_categoria_entrada,
    id_conta_usuario: recorrencia.id_conta_usuario,
    localPending: recorrencia.localPending,
  };
}

export function contasAPagarDoMes(dadosDoMes, mes = dadosDoMes.mes) {
  const contas = [...dadosDoMes.pendentes];
  for (const recorrencia of despesasFixasDoMes(dadosDoMes, mes)) {
    const jaLancada = dadosDoMes.historico_saidas.some(saida =>
      saida.id_saida_fixa === recorrencia.cd_saida_fixa && diaDaData(saida.dt_saida).startsWith(mes)
    );
    if (!jaLancada) contas.push(projetarDespesa(recorrencia));
  }

  return contas.sort((a, b) => {
    const vencimentoA = diaDaData(a.dt_vencimento || a.dt_saida);
    const vencimentoB = diaDaData(b.dt_vencimento || b.dt_saida);
    return vencimentoA.localeCompare(vencimentoB);
  });
}

const listasDoMes = [
  'historico_entradas',
  'historico_saidas',
  'transferencias',
  'fixas',
  'pendentes',
  'metas_lancamento',
  'fixas_entrada',
  'contas',
  'cartoes',
  'chaves_pix',
  'detalhes_contas',
  'categorias_entrada',
  'categorias_saida',
  'formas_pagamento',
  'tipos_conta',
];
const dadosDeReferencia = [
  'contas',
  'cartoes',
  'chaves_pix',
  'detalhes_contas',
  'categorias_entrada',
  'categorias_saida',
  'formas_pagamento',
  'tipos_conta',
  'bancos',
  'metas_disponiveis',
  'metas_lancamento',
  'vinculo_meta_disponivel',
  'extensao_disponivel',
  'entradas_recorrentes_disponiveis',
  'bancos_disponiveis',
  'credito_receitas_disponivel',
  'saldo_movimentacoes_disponivel',
];
function salvarNaLista(lista, chave, registro) {
  const indice = lista.findIndex(item => item[chave] === registro[chave]);
  if (indice === -1) lista.push(registro);
  else lista[indice] = { ...lista[indice], ...registro };
}

function somarSaldoPendente(dadosDoMes, conta, valor, data) {
  if (!data || diaDaData(data) > dadosDoMes.hoje) return;
  const saldos = dadosDoMes.movimentacoesSaldoPendentes;
  const saldoDaConta = saldos.get(conta) ?? 0;
  saldos.set(conta, saldoDaConta + valor);
}

function atualizarSaldoEstimado(dadosDoMes, tipo, lancamento, sinal = 1) {
  const receita = tipo === 'entrada';
  if (!receita && !lancamento.ic_pago) return;

  const valor = receita ? emCentavos(lancamento.vl_entrada) : -emCentavos(lancamento.vl_saida);
  const data = receita ? lancamento.dt_entrada : lancamento.dt_pagamento ?? lancamento.dt_saida;
  somarSaldoPendente(dadosDoMes, lancamento.id_conta_usuario, sinal * valor, data);
}

function guardarNoHistorico(dadosDoMes, tipo, lancamento) {
  if (tipo === 'entrada') {
    if (estaNoHistorico(dadosDoMes.mes, lancamento.dt_entrada)) {
      salvarNaLista(dadosDoMes.historico_entradas, 'cd_entrada', lancamento);
    }
  } else if (despesaEstaNoHistorico(dadosDoMes.mes, lancamento)) {
    salvarNaLista(dadosDoMes.historico_saidas, 'cd_saida', lancamento);
  }
}

function registrarDespesaPaga(dadosDoMes, despesa) {
  if (despesa.saldoEmFila) atualizarSaldoEstimado(dadosDoMes, 'saida', despesa);
  guardarNoHistorico(dadosDoMes, 'saida', despesa);
}

function aplicarEdicaoDeLancamento(dadosDoMes, dados, avisoPendente, estimarSaldo) {
  const { acao, id } = dados;
  const despesa = acao === 'saida';
  const chave = 'cd_' + acao;
  const historico = despesa ? 'historico_saidas' : 'historico_entradas';
  const temMesmoId = item => item[chave] === id;
  let existente = dadosDoMes[historico].find(temMesmoId);
  if (!existente && despesa) existente = dadosDoMes.pendentes.find(temMesmoId);
  const anterior = existente ?? dados.original;

  const [, { lancamento }] = dadosParaApi(dados);
  const despesaPendenteNoBanco = despesa && anterior && !anterior.ic_pago && !anterior.localPending;
  const atualizaSaldo = estimarSaldo && Boolean(existente?.saldoEmFila || despesaPendenteNoBanco);
  const editado = {
    ...anterior,
    ...lancamento,
    ...avisoPendente,
    [chave]: id,
    saldoEmFila: atualizaSaldo,
    ocorrido_em: anterior?.ocorrido_em,
  };

  if (despesa) {
    editado.dt_pagamento = null;
    if (dados.pago) {
      editado.dt_pagamento = anterior?.ic_pago
        ? anterior.dt_pagamento ?? anterior.dt_saida
        : dados.ocorrido_em;
    }

    dadosDoMes.pendentes = dadosDoMes.pendentes.filter(item => !temMesmoId(item));
    if (!editado.ic_pago) salvarNaLista(dadosDoMes.pendentes, chave, editado);
  }
  if (atualizaSaldo) {
    if (existente?.saldoEmFila) atualizarSaldoEstimado(dadosDoMes, acao, existente, -1);
    atualizarSaldoEstimado(dadosDoMes, acao, editado);
  }
  dadosDoMes[historico] = dadosDoMes[historico].filter(item => !temMesmoId(item));
  guardarNoHistorico(dadosDoMes, acao, editado);
}

function aplicarOperacao(dadosDoMes, operacao, fila, estimarSaldo) {
  const dados = { ...operacao.ds_dados_operacao };
  for (const campo of colunasComReferencia) {
    const valor = dados[campo];
    if (idEhLocal(valor)) dados[campo] = resolverIdLocal(valor, fila) || valor;
  }
  const id = operacao.ds_confirmacao?.id ?? idTemporario(operacao.cd_operacao);
  const avisoPendente = { localPending: !operacao.ds_confirmacao, ocorrido_em: dados.ocorrido_em };
  const { acao, frequencia } = dados;
  if (acao === 'entrada' || acao === 'saida') {
    if (dados.id) {
      aplicarEdicaoDeLancamento(dadosDoMes, dados, avisoPendente, estimarSaldo);
      return;
    }
    const chave = 'cd_' + acao;
    for (const [indice, lancamento] of montarLinhas(dados).entries()) {
      const idPadrao = frequencia === 'unica' && operacao.ds_confirmacao
        ? id : idTemporario(operacao.cd_operacao, String(indice));
      const item = {
        ...lancamento,
        ...avisoPendente,
        saldoEmFila: estimarSaldo,
        [chave]: operacao.ds_confirmacao?.ids?.[indice] ?? idPadrao,
      };
      if (frequencia === 'fixa') {
        item['id_' + acao + '_fixa'] = id;
        if (acao === 'entrada') {
          salvarNaLista(dadosDoMes.fixas_entrada, 'cd_entrada_fixa', {
            ...item,
            cd_entrada_fixa: id,
            dt_inicio: dados.data,
          });
        } else {
          salvarNaLista(dadosDoMes.fixas, 'cd_saida_fixa', {
            ...item,
            cd_saida_fixa: id,
            dt_inicio: dados.data,
            nm_saida_fixa: dados.descricao,
            vl_saida_fixa: dados.valor,
            dt_dia_saida_fixa: Number(dados.vencimento.slice(8)),
          });
        }
      }
      if (estimarSaldo) atualizarSaldoEstimado(dadosDoMes, acao, item);
      guardarNoHistorico(dadosDoMes, acao, item);
      if (acao === 'saida' && !item.ic_pago) salvarNaLista(dadosDoMes.pendentes, chave, item);
    }
    return;
  }
  const [, dadosDaApi] = dadosParaApi(dados);
  switch (acao) {
    case 'conta': {
      const conta = dados.id || id;
      // O saldo informado no formulário substitui o saldo após os lançamentos anteriores da fila.
      dadosDoMes.movimentacoesSaldoPendentes.delete(conta);
      salvarNaLista(dadosDoMes.contas, 'cd_conta_usuario', {
        ...dadosDaApi.p_conta,
        cd_conta_usuario: conta,
        ic_ativa: true,
        ...avisoPendente,
      });
      if (dadosDaApi.p_detalhes)
        salvarNaLista(dadosDoMes.detalhes_contas, 'id_conta_usuario', {
          ...dadosDaApi.p_detalhes,
          id_conta_usuario: conta,
          ...avisoPendente,
        });
      break;
    }
    case 'transferencia': {
      const transferencia = dadosDaApi[0];
      if (estimarSaldo) {
        const valor = emCentavos(transferencia.vl_transferencia);
        somarSaldoPendente(
          dadosDoMes,
          transferencia.id_conta_origem,
          -valor,
          transferencia.dt_transferencia
        );
        somarSaldoPendente(
          dadosDoMes,
          transferencia.id_conta_destino,
          valor,
          transferencia.dt_transferencia
        );
      }
      if (estaNoHistorico(dadosDoMes.mes, transferencia.dt_transferencia))
        salvarNaLista(dadosDoMes.transferencias, 'cd_transferencia', {
          ...transferencia,
          cd_transferencia: id,
          ...avisoPendente,
        });
      break;
    }
    case 'meta':
      salvarNaLista(dadosDoMes.metas_lancamento, 'cd_meta_gasto', {
        ...dadosDaApi[0],
        cd_meta_gasto: id,
        ...avisoPendente,
      });
      break;
    case 'pix':
      salvarNaLista(dadosDoMes.chaves_pix, 'cd_chave_pix', {
        ...dadosDaApi[0],
        cd_chave_pix: id,
        ...avisoPendente,
      });
      break;
    case 'cartao':
      salvarNaLista(dadosDoMes.cartoes, 'cd_cartao', { ...dadosDaApi[0], cd_cartao: id, ...avisoPendente });
      break;
    case 'pagar': {
      const lancamento =
        dadosDoMes.pendentes.find((s) => s.cd_saida === dados.id) ??
        dadosDoMes.historico_saidas.find((s) => s.cd_saida === dados.id);
      if (lancamento) {
        const despesaPaga = {
          ...lancamento,
          ...avisoPendente,
          ocorrido_em: lancamento.ocorrido_em,
          ic_pago: true,
          dt_pagamento: dados.ocorrido_em,
          saldoEmFila: estimarSaldo && !lancamento.ic_pago,
        };
        registrarDespesaPaga(dadosDoMes, despesaPaga);
      }
      dadosDoMes.pendentes = dadosDoMes.pendentes.filter((s) => s.cd_saida !== dados.id);
      break;
    }
    case 'pagar_fixa': {
      const recorrencia = despesasFixasDoMes(dadosDoMes, dados.mes).find(
        (item) => item.cd_saida_fixa === dados.id
      );
      if (recorrencia) {
        const despesaPaga = {
          ...projetarDespesa(recorrencia),
          ...avisoPendente,
          cd_saida: id,
          projetada: false,
          ic_pago: true,
          dt_pagamento: dados.ocorrido_em,
          saldoEmFila: estimarSaldo,
        };
        registrarDespesaPaga(dadosDoMes, despesaPaga);
      }
      break;
    }
    case 'receber_entrada_fixa': {
      const recorrencia = dadosDoMes.fixas_entrada.find((item) => item.cd_entrada_fixa === dados.id);
      if (recorrencia) {
        const receita = {
          ...projetarReceita(recorrencia, dados.mes),
          ...avisoPendente,
          cd_entrada: id,
          projetada: false,
          saldoEmFila: estimarSaldo,
        };
        if (estimarSaldo) atualizarSaldoEstimado(dadosDoMes, 'entrada', receita);
        if (estaNoHistorico(dadosDoMes.mes, dados.mes + '-01'))
          salvarNaLista(dadosDoMes.historico_entradas, 'cd_entrada', receita);
      }
      break;
    }
  }
}

function estaNoHistorico(mes, data, quantidadeDeMeses = 6) {
  const mesDoLancamento = diaDaData(data).slice(0, 7);
  const primeiroMes = mudarMes(mes, 1 - quantidadeDeMeses);
  return mesDoLancamento >= primeiroMes && mesDoLancamento <= mes;
}

function despesaEstaNoHistorico(mes, despesa) {
  return estaNoHistorico(mes, despesa.dt_saida, mesesHistoricoDespesas) ||
    estaNoHistorico(mes, despesa.dt_pagamento, mesesHistoricoDespesas);
}

export function montarDadosDoMes(
  mesBaixado,
  mesDeReferencia,
  mes,
  fila,
  hoje = dataEmSaoPaulo()
) {
  const dadosDoMes = {};
  if (mesBaixado) Object.assign(dadosDoMes, mesBaixado.ds_dados_painel);
  else if (mesDeReferencia?.ds_dados_painel) {
    for (const campo of dadosDeReferencia) dadosDoMes[campo] = mesDeReferencia.ds_dados_painel[campo];
  }
  dadosDoMes.metas_lancamento ??= dadosDoMes.metas;
  for (const campo of listasDoMes) dadosDoMes[campo] = [...(dadosDoMes[campo] ?? [])];
  dadosDoMes.mes = mes;
  dadosDoMes.hoje = hoje;
  dadosDoMes.movimentacoesSaldoPendentes = new Map();
  const operacoesPorId = new Map(fila.map((operacao) => [operacao.cd_operacao, operacao]));
  const revisaoBaixada = mesBaixado?.nr_revisao ?? mesDeReferencia?.nr_revisao ?? 0;
  dadosDoMes.resolveId = valor => idEhLocal(valor) ? resolverIdLocal(valor, operacoesPorId) || valor : valor;
  const operacoesInvalidas = new Set();
  for (const operacao of fila) {
    if (operacao.ds_erro || idsRelacionados(operacao.ds_dados_operacao).some((id) => operacoesInvalidas.has(id))) {
      operacoesInvalidas.add(operacao.cd_operacao);
      continue;
    }
    const confirmadaNoMesBaixado = operacao.ds_confirmacao && operacao.nr_revisao <= revisaoBaixada;
    if (
      !confirmadaNoMesBaixado ||
      (!mesBaixado && !['conta', 'pix', 'cartao'].includes(operacao.ds_dados_operacao.acao))
    ) {
      aplicarOperacao(dadosDoMes, operacao, operacoesPorId, !confirmadaNoMesBaixado);
    }
  }
  for (const recorrencia of dadosDoMes.fixas_entrada) {
    for (let offset = -5; offset <= 0; offset++) {
      const period = mudarMes(mes, offset);
      if (
        recorrencia.dt_inicio.slice(0, 7) <= period &&
        !dadosDoMes.historico_entradas.some(
          (e) =>
            e.id_entrada_fixa === recorrencia.cd_entrada_fixa &&
            diaDaData(e.dt_entrada).startsWith(period)
        )
      ) {
        dadosDoMes.historico_entradas.push(projetarReceita(recorrencia, period));
      }
    }
  }
  dadosDoMes.entradas = dadosDoMes.historico_entradas.filter((row) =>
    diaDaData(row.dt_entrada).startsWith(mes)
  );
  dadosDoMes.saidas = dadosDoMes.historico_saidas.filter((row) =>
    diaDaData(row.dt_saida).startsWith(mes)
  );
  dadosDoMes.metas = dadosDoMes.metas_lancamento.filter(meta => meta.dt_mes_referencia === mes + '-01');
  return dadosDoMes;
}
