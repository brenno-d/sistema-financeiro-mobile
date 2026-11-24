function normalizarValor(valor) {
  const texto = String(valor ?? '').trim();
  if (/^-?\d{1,3}(\.\d{3})+,\d{1,2}$/.test(texto)) {
    return texto.replace(/\./g, '');
  }
  return texto;
}

export function amount(valor, aceitaNegativo) {
  const texto = normalizarValor(valor);
  const numero = Number(texto.replace(',', '.'));
  if (aceitaNegativo) {
    if (!texto) return '0.00';
    if (!/^-?\d{1,9}([,.]\d{1,2})?$/.test(texto)) {
      throw new Error('Informe um saldo válido com até duas casas decimais.');
    }
  } else if (!/^\d{1,6}([,.]\d{1,2})?$/.test(texto) || numero <= 0) {
    throw new Error(
      'Informe um valor entre R$ 0,01 e R$ 999.999,99, com até duas casas decimais.'
    );
  }
  return numero.toFixed(2);
}

function separarDecimais(valor) {
  return /^(-?)(\d+)(?:[,.](\d{1,2}))?$/.exec(valor);
}

export function displayMoney(valor) {
  const partes = separarDecimais(normalizarValor(valor));
  if (!partes) return String(valor ?? '');

  const [, sinal, inteiro, fracao = ''] = partes;
  const inteiroFormatado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return sinal + inteiroFormatado + ',' + fracao.padEnd(2, '0');
}

export function maskMoney(texto, valorAnterior) {
  const exibido = displayMoney(valorAnterior);
  const foiColado = texto.includes('R$') || texto.length > exibido.length + 1;
  const valor = texto.replace(/R\$\s*/g, '').trim();

  if (foiColado) {
    let normalizado = normalizarValor(valor);
    if (/^-?\d{1,3}(\.\d{3})+$/.test(valor)) {
      normalizado = valor.replace(/\./g, '');
    }
    const partes = separarDecimais(normalizado);
    if (!partes) return valor;

    const [, sinal, inteiro, fracao = ''] = partes;
    return sinal + inteiro + '.' + fracao.padEnd(2, '0');
  }

  const digitos = valor.replace(/\D/g, '');
  const apagandoZero = exibido === '0,00' && texto.length < exibido.length && !/[1-9]/.test(digitos);
  if (!digitos || apagandoZero) return valor === '-' ? '-' : '';

  const completo = digitos.replace(/^0+/, '').padStart(3, '0');
  const sinal = valor.startsWith('-') ? '-' : '';
  return sinal + completo.slice(0, -2) + '.' + completo.slice(-2);
}

export function parseFormDate(valor) {
  let iso = String(valor ?? '').trim();
  const brasileiro = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(iso);
  if (brasileiro) {
    const [, dia, mes, ano] = brasileiro;
    iso = ano + '-' + mes + '-' + dia;
  }
  if (!/^(20\d{2}|2100)-\d{2}-\d{2}$/.test(iso)) return null;

  const data = new Date(iso + 'T12:00:00Z');
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

export function localCalendarDate(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia, 12);
}

export function calendarDateValue(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return [ano, mes, dia].join('-');
}
