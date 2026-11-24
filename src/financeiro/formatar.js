export const mesesHistoricoDespesas = 12;

const formatoDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const formatoMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const formatoMes = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function dataEmSaoPaulo(data = new Date()) {
  const partes = Object.fromEntries(
    formatoDia.formatToParts(data).map(parte => [parte.type, parte.value])
  );
  return [partes.year, partes.month, partes.day].join('-');
}

export function diaDaData(valor) {
  if (!valor) return '';
  return valor.length === 10 ? valor : dataEmSaoPaulo(new Date(valor));
}

export function emCentavos(valor) {
  return Math.round(Number(valor ?? 0) * 100);
}

export function emReais(valor) {
  return formatoMoeda.format(valor / 100);
}

export function somarValores(registros, campo) {
  return registros.reduce((total, registro) => total + emCentavos(registro[campo]), 0);
}

export function nomeDoMes(mes) {
  return formatoMes.format(new Date(mes + '-01T12:00:00Z'));
}

export function formatarData(valor) {
  return diaDaData(valor).split('-').reverse().join('/');
}

export function normalizarTexto(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function mudarMes(mes, quantidade) {
  const data = new Date(mes + '-01T12:00:00Z');
  data.setUTCMonth(data.getUTCMonth() + quantidade);
  return data.toISOString().slice(0, 7);
}

export function diaDoMes(mes, dia) {
  const proximoMes = mudarMes(mes, 1) + '-01T12:00:00Z';
  const ultimoDia = new Date(Date.parse(proximoMes) - 86400000).getUTCDate();
  const numero = Math.min(ultimoDia, Number(dia));
  return mes + '-' + String(numero).padStart(2, '0');
}

export function periodoDe90Dias(mes, hoje) {
  const fim = mes === hoje.slice(0, 7) ? hoje : diaDoMes(mes, 31);
  const inicio = new Date(Date.parse(fim + 'T12:00:00Z') - 89 * 86400000);
  return [inicio.toISOString().slice(0, 10), fim];
}
