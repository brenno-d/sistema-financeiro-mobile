import { diaDaData, emCentavos } from '../financeiro/formatar';
import { amount, parseFormDate } from './valores';

function validarData(valor, rotulo) {
  const data = parseFormDate(valor);
  if (!data) throw new Error('Informe uma data válida em ' + rotulo.toLowerCase() + ' (DD/MM/AAAA).');
  return data;
}

function documentoValido(valor, tamanho) {
  if (valor.length !== tamanho || !/^\d+$/.test(valor) || /^(\d)\1+$/.test(valor)) return false;

  const digitos = [...valor].map(Number);
  for (let posicao = tamanho - 2; posicao < tamanho; posicao++) {
    let soma = 0;
    for (let i = 0; i < posicao; i++) {
      const peso = tamanho === 11 ? posicao + 1 - i : ((posicao - i - 1) % 8) + 2;
      soma += digitos[i] * peso;
    }
    const resto = soma % 11;
    if (digitos[posicao] !== (resto < 2 ? 0 : 11 - resto)) return false;
  }
  return true;
}

const formatosPix = {
  cpf: valor => documentoValido(valor, 11),
  cnpj: valor => documentoValido(valor, 14),
  email: valor => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor),
  telefone: valor => /^\+?[1-9]\d{9,14}$/.test(valor),
  aleatoria: valor => /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(valor),
};

function lerCampo(campo, valor) {
  const { label: rotulo, choices: opcoes, optional: opcional, kind: tipo, maxLength: limite } = campo;
  const nome = rotulo.toLowerCase();

  if (opcoes) {
    if (!valor && opcional) return;
    if (!valor || !opcoes.some(opcao => opcao.value === valor)) {
      throw new Error('Selecione ' + nome + '.');
    }
    return valor;
  }

  if (tipo === 'switch') return Boolean(valor);
  if (tipo === 'money' || tipo === 'amount' || tipo === 'balance') {
    return amount(valor, tipo === 'balance');
  }

  const texto = String(valor).trim();
  if (!texto && !opcional) throw new Error('Preencha ' + nome + '.');
  if (texto.length > limite) throw new Error('Verifique o tamanho de ' + nome + '.');
  if (!texto) return '';
  if (tipo === 'integer' && !/^\d+$/.test(texto)) {
    throw new Error('Informe apenas números em ' + nome + '.');
  }
  if (tipo === 'date') return validarData(texto, rotulo);
  if (tipo === 'month') {
    const brasileiro = /^(\d{2})\/(\d{4})$/.exec(texto);
    const mes = brasileiro ? brasileiro[2] + '-' + brasileiro[1] : texto;
    return validarData(mes + '-01', rotulo).slice(0, 7);
  }
  return texto;
}

function validarParcelas(dados) {
  if (!dados.parcelas) return;

  const parcelas = Number(dados.parcelas);
  if (parcelas < 2 || parcelas > 60 || emCentavos(dados.valor) < parcelas) {
    throw new Error('Informe de 2 a 60 parcelas, com pelo menos R$ 0,01 por parcela.');
  }
  for (const data of [dados.data, dados.vencimento]) {
    if (!data) continue;
    const [ano, mes] = data.split('-').map(Number);
    const ultimoMes = ano * 12 + mes + parcelas - 1;
    if (ultimoMes > 2100 * 12 + 12) {
      throw new Error('As parcelas devem terminar até dezembro de 2100.');
    }
  }
}

export function validarFormulario(acao, campos, valores, contaFixa) {
  const dados = { acao };
  if (valores.id) dados.id = valores.id;
  if (contaFixa) dados.id_conta_usuario = contaFixa;
  if (valores.id && (acao === 'entrada' || acao === 'saida')) dados.original = valores.original;

  for (const campo of campos) {
    const valor = lerCampo(campo, valores[campo.key] ?? '');
    if (valor !== undefined) dados[campo.key] = valor;
  }

  const original = valores.original;
  if (original?.id_entrada_fixa || original?.id_saida_fixa) {
    const mesOriginal = diaDaData(original['dt_' + acao]).slice(0, 7);
    if (dados.data.slice(0, 7) !== mesOriginal) {
      throw new Error('Escolha uma data dentro do mês desta ocorrência.');
    }
  }
  if (acao === 'transferencia' && dados.id_conta_origem === dados.id_conta_destino) {
    throw new Error('Escolha contas diferentes para origem e destino.');
  }
  validarParcelas(dados);
  if (acao === 'cartao') {
    const dia = Number(dados.dia);
    const finalValido = /^\d{4}$/.test(dados.final);
    if (!finalValido || (dados.dia && (dia < 1 || dia > 31))) {
      throw new Error('Confira os quatro últimos dígitos e o dia de vencimento (1 a 31).');
    }
  }
  if (acao === 'pix' && !formatosPix[dados.tipo](dados.chave)) {
    throw new Error('Confira a chave Pix. Use apenas dígitos para CPF ou CNPJ e inclua o DDI no telefone.');
  }
  return dados;
}
