import { diaDaData, diaDoMes, emCentavos, mudarMes } from './formatar';

export function idEhLocal(valor) {
  return typeof valor === 'string' && valor.startsWith('local:');
}

export function idTemporario(id, posicao = 'id') {
  return 'local:' + id + ':' + posicao;
}

export const colunasComReferencia = [
  'id',
  'id_conta_usuario',
  'id_conta_origem',
  'id_conta_destino',
  'id_cartao',
  'id_meta_gasto',
];

export function idsRelacionados(lancamento) {
  const ids = [];
  for (const campo of colunasComReferencia) {
    const valor = lancamento[campo];
    if (idEhLocal(valor)) ids.push(valor.split(':')[1]);
  }
  return ids;
}

export function resolverIdLocal(valor, fila) {
  if (!idEhLocal(valor)) return valor;
  const [, id, posicao] = valor.split(':');
  const confirmacao = fila.get(id)?.ds_confirmacao;
  if (posicao === 'id') return confirmacao?.id;
  return confirmacao?.ids?.[Number(posicao)] ?? (posicao === '0' ? confirmacao?.id : undefined);
}

export function resolverReferencias(lancamento, fila) {
  const dados = { ...lancamento };
  for (const campo of colunasComReferencia) {
    if (!idEhLocal(dados[campo])) continue;
    dados[campo] = resolverIdLocal(dados[campo], fila);
    if (!dados[campo]) return null;
  }
  return dados;
}

function dataDaParcela(data, indice) {
  const mes = mudarMes(data.slice(0, 7), indice);
  return diaDoMes(mes, data.slice(8));
}

export function montarLinhas(dados) {
  const { acao, frequencia, parcelas, data } = dados;
  const quantidade = frequencia === 'parcelada' ? Number(parcelas) : 1;
  const total = emCentavos(dados.valor);
  const centavosPorParcela = Math.floor(total / quantidade);
  const sobra = total % quantidade;
  const linhas = Array.from({ length: quantidade });

  for (let indice = 0; indice < linhas.length; indice++) {
    let valor = dados.valor;
    if (quantidade !== 1) {
      const centavos = centavosPorParcela + (indice < sobra ? 1 : 0);
      valor = (centavos / 100).toFixed(2);
    }

    const linha = {
      ['ds_motivo_' + acao]: dados.descricao,
      ['vl_' + acao]: valor,
      ['dt_' + acao]: dataDaParcela(data, indice) + 'T12:00:00-03:00',
      ['id_categoria_' + acao]: dados.id_categoria,
      id_conta_usuario: dados.id_conta_usuario,
    };

    if (quantidade > 1) linha.nr_parcela = indice + 1;
    if (acao === 'saida') {
      linha.id_forma_pagamento = dados.id_forma_pagamento;
      linha.ic_pago = Boolean(dados.pago && indice === 0);
      linha.dt_vencimento = dataDaParcela(dados.vencimento, indice);
      linha.dt_pagamento = null;
      if (linha.ic_pago) {
        linha.dt_pagamento = data < diaDaData(dados.ocorrido_em)
          ? data + 'T12:00:00-03:00'
          : dados.ocorrido_em;
      }
      if (dados.id_cartao) linha.id_cartao = dados.id_cartao;
      if (dados.id_meta_gasto) linha.id_meta_gasto = indice === 0 ? dados.id_meta_gasto : null;
    }
    linhas[indice] = linha;
  }

  return linhas;
}

export function dadosParaApi(dados) {
  const { acao, id, data, frequencia, ocorrido_em } = dados;
  switch (acao) {
    case 'entrada':
    case 'saida': {
      if (id) {
        const [lancamento] = montarLinhas({ ...dados, frequencia: 'unica' });
        const campoData = 'dt_' + acao;
        const dataAnterior = dados.original?.[campoData];
        if (dataAnterior?.length > 10 && diaDaData(dataAnterior) === data) {
          lancamento[campoData] = dataAnterior;
        }
        if (acao === 'saida') {
          delete lancamento.dt_pagamento;
          lancamento.id_cartao ??= null;
        }
        return ['editar_' + acao, { id, lancamento, ocorrido_em }];
      }

      const linhas = montarLinhas(dados);
      if (frequencia !== 'fixa') return ['tb_' + acao + 's', linhas];
      if (acao === 'entrada') return ['fn_criar_entrada_fixa', { p_entrada: linhas[0], p_inicio: data }];
      return ['fn_criar_despesa_fixa', { p_saida: linhas[0], p_inicio: data }];
    }
    case 'conta': {
      const conta = {
        nm_conta_usuario: dados.nome,
        id_tipo_conta: dados.id_tipo_conta,
        vl_saldo_conta_usuario: dados.saldo,
      };
      if (dados.banco) conta.cd_ispb_banco = dados.banco === 'sem-banco' ? null : dados.banco;

      let detalhes = null;
      if ('titular' in dados) {
        detalhes = {
          nm_titular: dados.titular || null,
          ds_agencia: dados.agencia || null,
          ds_numero_conta: dados.numero || null,
        };
      }
      return ['fn_salvar_conta_financeira', { p_id: id || null, p_conta: conta, p_detalhes: detalhes }];
    }
    case 'transferencia':
      return ['tb_transferencias', [{
        id_conta_origem: dados.id_conta_origem,
        id_conta_destino: dados.id_conta_destino,
        vl_transferencia: dados.valor,
        dt_transferencia: data + 'T12:00:00-03:00',
        ds_observacao: dados.descricao || null,
      }]];
    case 'meta':
      return ['tb_metas_gastos', [{
        nm_meta_gasto: dados.nome,
        vl_limite_meta: dados.valor,
        id_categoria_saida: dados.id_categoria_saida,
        dt_mes_referencia: dados.mes + '-01',
      }]];
    case 'pix':
      return ['tb_chaves_pix', [{
        id_conta_usuario: dados.id_conta_usuario,
        tp_chave: dados.tipo,
        ds_chave: dados.chave,
      }]];
    case 'cartao':
      return ['tb_cartoes', [{
        id_conta_usuario: dados.id_conta_usuario,
        nm_cartao: dados.nome,
        tp_cartao: dados.tipo,
        nr_final: dados.final,
        dt_validade: dados.validade ? dados.validade + '-01' : null,
        nr_dia_vencimento: dados.tipo !== 'debito' && dados.dia ? Number(dados.dia) : null,
      }]];
    case 'pagar':
      return ['pagar', { id, dt_pagamento: ocorrido_em }];
    case 'pagar_fixa':
      return ['fn_pagar_despesa_fixa', { p_id: id, p_mes: dados.mes + '-01', p_pagamento: ocorrido_em }];
    case 'receber_entrada_fixa':
      return ['fn_receber_entrada_fixa', { p_id: id, p_mes: dados.mes + '-01' }];
    default:
      throw new Error('Operação inválida.');
  }
}
