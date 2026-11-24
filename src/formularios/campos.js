import { nomeDoCartao } from '../financeiro/extrato';
import { opcoes, opcoesDeRegistros } from '../utils/opcoes';
import { parseFormDate } from './valores';

export const nomesFormularios = {
  entrada: 'Receita', saida: 'Despesa', transferencia: 'Transferência',
  conta: 'Conta', meta: 'Meta de gastos', pix: 'Chave Pix', cartao: 'Cartão',
};

const frequencias = opcoes([['unica', 'Única'], ['fixa', 'Fixa (mensal)'], ['parcelada', 'Parcelada']]);
const tiposPix = opcoes([['cpf', 'CPF'], ['cnpj', 'CNPJ'], ['email', 'E-mail'], ['telefone', 'Telefone'], ['aleatoria', 'Aleatória']]);
const tiposCartao = opcoes([['debito', 'Débito'], ['credito', 'Crédito'], ['multiplo', 'Múltiplo']]);

function campo(chave, rotulo, tipo, limite, opcional = false) {
  return { key: chave, label: rotulo, kind: tipo, maxLength: limite, optional: opcional };
}

function selecao(chave, rotulo, opcoes, opcional = false) {
  return { key: chave, label: rotulo, choices: opcoes, optional: opcional };
}

function opcoesDeBancos(bancos = {}) {
  const pares = Object.entries(bancos);
  const primeiroBanco = '33923798';
  const destaque = pares.find(([codigo]) => codigo === primeiroBanco);
  const outrosBancos = pares.filter(([codigo]) => codigo !== primeiroBanco);
  const lista = destaque ? [destaque, ...outrosBancos] : outrosBancos;
  return [{ value: 'sem-banco', label: 'Sem banco vinculado' }, ...opcoes(lista)];
}

const campoValor = campo('valor', 'Valor', 'money');
const campoData = campo('data', 'Data do lançamento', 'date', 10);

function camposDeLancamento(dadosDoMes, acao, valores, camposDaConta) {
  const eDespesa = acao === 'saida';
  let categorias;
  if (eDespesa) {
    categorias = opcoesDeRegistros(dadosDoMes.categorias_saida, 'cd_categoria_saida', 'ds_categoria_saida');
  } else {
    categorias = opcoesDeRegistros(dadosDoMes.categorias_entrada, 'cd_categoria_entrada', 'nm_categoria_entrada');
  }

  const campos = [
    campo('descricao', 'Descrição', 'text', eDespesa ? 60 : 45),
    campoValor,
    campoData,
    ...camposDaConta,
    selecao('id_categoria', 'Categoria', categorias),
  ];

  if (eDespesa) {
    const pagamentos = opcoesDeRegistros(dadosDoMes.formas_pagamento, 'cd_forma_pagamento', 'nm_forma_pagamento');
    campos.push(
      campo('vencimento', 'Vencimento', 'date', 10),
      selecao('id_forma_pagamento', 'Forma de pagamento', pagamentos),
    );

    const cartoes = dadosDoMes.cartoes.filter(cartao => cartao.id_conta_usuario === valores.id_conta_usuario);
    if (cartoes.length) {
      const opcoesCartao = [{ value: '', label: 'Nenhum' }, ...opcoesDeRegistros(cartoes, 'cd_cartao', nomeDoCartao)];
      campos.push(selecao('id_cartao', 'Cartão vinculado (opcional)', opcoesCartao, true));
    }
    if (!valores.id && dadosDoMes.vinculo_meta_disponivel) {
      const mes = parseFormDate(valores.data)?.slice(0, 7);
      const metas = dadosDoMes.metas_lancamento.filter(meta => meta.dt_mes_referencia === mes + '-01');
      if (metas.length) {
        const opcoesMeta = [{ value: '', label: 'Sem meta' }, ...opcoesDeRegistros(metas, 'cd_meta_gasto', 'nm_meta_gasto')];
        campos.push(selecao('id_meta_gasto', 'Meta de gastos (opcional)', opcoesMeta, true));
      }
    }
    campos.push({ key: 'pago', label: 'Já paga', kind: 'switch' });
  }

  if (valores.id) return campos;

  const disponiveis = frequencias.filter(opcao => {
    if (opcao.value === 'unica') return true;
    if (!eDespesa) return dadosDoMes.entradas_recorrentes_disponiveis;
    return opcao.value === 'parcelada' || dadosDoMes.extensao_disponivel;
  });
  campos.push(selecao('frequencia', 'Frequência', disponiveis));
  if (valores.frequencia === 'parcelada') campos.push(campo('parcelas', 'Quantidade de parcelas', 'integer', 2));
  return campos;
}

export function camposDoFormulario(dadosDoMes, acao, valores, contaFixa) {
  const contas = opcoesDeRegistros(dadosDoMes.contas, 'cd_conta_usuario', 'nm_conta_usuario');
  const camposDaConta = contaFixa ? [] : [selecao('id_conta_usuario', 'Conta', contas)];

  switch (acao) {
    case 'entrada':
    case 'saida':
      return camposDeLancamento(dadosDoMes, acao, valores, camposDaConta);
    case 'transferencia':
      return [
        selecao('id_conta_origem', 'Conta de origem', contas),
        selecao('id_conta_destino', 'Conta de destino', contas),
        campoValor,
        campoData,
        campo('descricao', 'Descrição', 'text', 60, true),
      ];
    case 'conta': {
      const tipos = opcoesDeRegistros(dadosDoMes.tipos_conta, 'cd_tipo_conta', 'nm_tipo_conta');
      const campos = [campo('nome', 'Nome da conta', 'text', 45), selecao('id_tipo_conta', 'Tipo de conta', tipos)];
      if (dadosDoMes.bancos_disponiveis) campos.push(selecao('banco', 'Instituição', opcoesDeBancos(dadosDoMes.bancos)));
      campos.push(campo('saldo', 'Saldo (R$)', 'balance', 16, true));
      if (dadosDoMes.extensao_disponivel) {
        campos.push(
          campo('titular', 'Titular (opcional)', 'text', 120, true),
          campo('agencia', 'Agência (opcional)', 'text', 15, true),
          campo('numero', 'Número da conta (opcional)', 'text', 30, true),
        );
      }
      return campos;
    }
    case 'meta': {
      const categorias = opcoesDeRegistros(dadosDoMes.categorias_saida, 'cd_categoria_saida', 'ds_categoria_saida');
      return [
        campo('nome', 'Nome da meta', 'text', 60), selecao('id_categoria_saida', 'Categoria da despesa', categorias),
        campo('valor', 'Limite (R$)', 'amount', 16), campo('mes', 'Mês de referência', 'month', 7),
      ];
    }
    case 'pix':
      return [...camposDaConta, selecao('tipo', 'Tipo de chave', tiposPix), campo('chave', 'Chave Pix', 'text', 180)];
    default: {
      const campos = [
        ...camposDaConta, campo('nome', 'Nome do cartão', 'text', 60), selecao('tipo', 'Tipo de cartão', tiposCartao),
        campo('final', 'Últimos quatro dígitos', 'integer', 4), campo('validade', 'Validade (opcional)', 'month', 7, true),
      ];
      if (valores.tipo !== 'debito') campos.push(campo('dia', 'Dia do vencimento (opcional)', 'integer', 2, true));
      return campos;
    }
  }
}
