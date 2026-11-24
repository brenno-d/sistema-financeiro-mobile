import { diaDaData, emCentavos } from './formatar';
import { idEhLocal } from './lancamentos';
import { contasAPagarDoMes } from './mes';

export function nomeDaConta(dadosDoMes, id) {
  const conta = dadosDoMes.contas.find(registro => registro.cd_conta_usuario === id);
  return conta?.nm_conta_usuario ?? 'Conta indisponível';
}

export function nomeDaCategoria(dadosDoMes, tipo, id) {
  if (tipo === 'entrada') {
    const categoria = dadosDoMes.categorias_entrada.find(registro => registro.cd_categoria_entrada === id);
    return categoria?.nm_categoria_entrada ?? 'Sem categoria';
  }
  const categoria = dadosDoMes.categorias_saida.find(registro => registro.cd_categoria_saida === id);
  return categoria?.ds_categoria_saida ?? 'Sem categoria';
}

function nomeDaFormaDePagamento(dadosDoMes, id) {
  const pagamento = dadosDoMes.formas_pagamento.find(registro => registro.cd_forma_pagamento === id);
  return pagamento?.nm_forma_pagamento ?? '';
}

export function nomeDoCartao(cartao) {
  return cartao.nm_cartao + ' · ' + cartao.nr_final;
}

export function acaoDePagamento(despesa) {
  if (!despesa.projetada) return { acao: 'pagar', id: despesa.cd_saida };
  return {
    acao: 'pagar_fixa',
    id: despesa.id_saida_fixa,
    mes: diaDaData(despesa.dt_saida).slice(0, 7),
  };
}

function montarEdicao(tipo, registro, data) {
  const id = registro['cd_' + tipo];
  if (registro.projetada || !(idEhLocal(id) || Number(id) > 0)) return null;

  const dadosIniciais = {
    id, original: registro, data,
    descricao: registro['ds_motivo_' + tipo],
    valor: registro['vl_' + tipo],
    id_conta_usuario: registro.id_conta_usuario,
    id_categoria: registro['id_categoria_' + tipo],
  };
  if (tipo === 'saida') {
    dadosIniciais.vencimento = diaDaData(registro.dt_vencimento ?? registro.dt_saida);
    dadosIniciais.pago = Boolean(registro.ic_pago);
    dadosIniciais.id_forma_pagamento = registro.id_forma_pagamento;
    dadosIniciais.id_cartao = registro.id_cartao;
  }
  return { acao: tipo, dadosIniciais };
}

function acaoDoLancamento(tipo, registro, data) {
  if (tipo === 'saida' && !registro.ic_pago) return acaoDePagamento(registro);
  if (tipo === 'entrada' && registro.projetada) {
    return { acao: 'receber_entrada_fixa', id: registro.id_entrada_fixa, mes: data.slice(0, 7) };
  }
  return null;
}

function horarioDaOperacao(data) {
  if (!data) return 0;
  return Date.parse(data.length === 10 ? data + 'T12:00:00-03:00' : data) || 0;
}

function horarioDeCriacao(registro) {
  return horarioDaOperacao(registro.ocorrido_em ?? registro.dt_criacao_lancamento ?? registro.created_at);
}

export function montarExtrato(dadosDoMes) {
  const lancamentos = [];
  for (const tipo of ['entrada', 'saida']) {
    const registros =
      tipo === 'entrada'
        ? dadosDoMes.historico_entradas
        : [...dadosDoMes.historico_saidas, ...contasAPagarDoMes(dadosDoMes).filter(despesa => despesa.projetada)];
    for (const registro of registros) {
      const dataDaOperacao = registro['dt_' + tipo];
      const data = diaDaData(dataDaOperacao);
      const efetivado =
        tipo === 'entrada'
          ? !registro.projetada && data <= dadosDoMes.hoje
          : registro.ic_pago && diaDaData(registro.dt_pagamento || data) <= dadosDoMes.hoje;
      lancamentos.push({
        id: tipo + ':' + registro['cd_' + tipo],
        tipo,
        data,
        horario: horarioDaOperacao(dataDaOperacao),
        horarioDeCriacao: horarioDeCriacao(registro),
        edit: montarEdicao(tipo, registro, data),
        status: efetivado ? 'efetivado' : 'pendente',
        descricao: registro['ds_motivo_' + tipo],
        valor: emCentavos(registro['vl_' + tipo]),
        conta: registro.id_conta_usuario,
        categoria: nomeDaCategoria(dadosDoMes, tipo, registro['id_categoria_' + tipo]),
        cartao: registro.id_cartao,
        categoriaId: tipo + ':' + registro['id_categoria_' + tipo],
        parcela: registro.nr_parcela,
        localPending: registro.localPending,
        metodo: tipo === 'saida' ? nomeDaFormaDePagamento(dadosDoMes, registro.id_forma_pagamento) : '',
        action: acaoDoLancamento(tipo, registro, data),
      });
    }
  }
  for (const transferencia of dadosDoMes.transferencias) {
    const data = diaDaData(transferencia.dt_transferencia);
    lancamentos.push({
      id: 'transferencia:' + transferencia.cd_transferencia,
      tipo: 'transferencia',
      data,
      horario: horarioDaOperacao(transferencia.dt_transferencia),
      horarioDeCriacao: horarioDeCriacao(transferencia),
      status: data <= dadosDoMes.hoje ? 'efetivado' : 'pendente',
      descricao: transferencia.ds_observacao || 'Transferência entre contas',
      valor: emCentavos(transferencia.vl_transferencia),
      conta: transferencia.id_conta_origem,
      destino: transferencia.id_conta_destino,
      categoria: 'Transferência',
      categoriaId: 'transferencia',
      localPending: transferencia.localPending,
    });
  }
  return lancamentos.sort(
    (a, b) =>
      b.horario - a.horario ||
      b.horarioDeCriacao - a.horarioDeCriacao ||
      String(a.descricao ?? '').localeCompare(
        String(b.descricao ?? ''),
        'pt-BR'
      ) ||
      a.id.localeCompare(b.id)
  );
}
