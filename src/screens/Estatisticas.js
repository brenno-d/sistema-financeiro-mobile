import { useContext, useState } from 'react';
import { FinanceiroContext } from '../financeiro/contexto';
import { Text, View } from 'react-native';
import { nomeDaCategoria } from '../financeiro/extrato';
import { emCentavos, diaDaData, nomeDoMes, mudarMes, emReais, somarValores } from '../financeiro/formatar';
import { despesasFixasDoMes } from '../financeiro/mes';
import { AmountBar, Chips, Section } from '../../components/Controles';
import Pagina from '../../components/Pagina';
import { ui } from '../styles/estilos';
import { opcoes } from '../utils/opcoes';

const periodos = opcoes([['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses']]);

export default function Estatisticas() {
  const { financeiro } = useContext(FinanceiroContext);
  const { dadosDoMes } = financeiro;
  const [periodo, setPeriodo] = useState('6');
  const quantidadeDeMeses = Number(periodo);
  const gastosFixos = despesasFixasDoMes(dadosDoMes);
  const total = somarValores(gastosFixos, 'vl_saida_fixa');
  const totaisPorCategoria = new Map();
  for (const gasto of gastosFixos) {
    const totalAnterior = totaisPorCategoria.get(gasto.id_categoria_saida) ?? 0;
    totaisPorCategoria.set(gasto.id_categoria_saida, totalAnterior + emCentavos(gasto.vl_saida_fixa));
  }
  const historico = Array.from({ length: quantidadeDeMeses }, (_, indice) => {
    const mes = mudarMes(dadosDoMes.mes, indice + 1 - quantidadeDeMeses);
    const valor = somarValores(dadosDoMes.historico_saidas.filter(despesa => diaDaData(despesa.dt_saida).startsWith(mes) && despesa.ic_pago &&
      diaDaData(despesa.dt_pagamento || despesa.dt_saida) <= dadosDoMes.hoje), 'vl_saida');
    return { mes, valor };
  });
  const temHistorico = quantidadeDeMeses <= (dadosDoMes.meses_historico_saidas ?? 6);
  const temValoresNoHistorico = financeiro.mesBaixado || historico.some(registro => registro.valor);
  const maiorValorHistorico = Math.max(...historico.map(registro => registro.valor));
  return <Pagina financeiro={financeiro}>
    <Text accessibilityRole="header" style={ui.title}>Estatísticas</Text>
    <Section title="Gastos fixos">
      {(financeiro.mesBaixado || gastosFixos.length > 0) && <Text style={ui.dinheiro}>{emReais(total)}</Text>}
      {!gastosFixos.length && <Text style={ui.muted}>{financeiro.mesBaixado ? 'Nenhum gasto fixo neste mês.' : 'Aguardando dados de gastos fixos.'}</Text>}
      {[...totaisPorCategoria].sort((a, b) => b[1] - a[1]).map(([categoriaId, valor]) =>
        <AmountBar key={categoriaId} label={nomeDaCategoria(dadosDoMes, 'saida', categoriaId) + ' · ' + Math.round(valor / total * 100) + '%'} value={valor} max={total} />)}
      {gastosFixos.map(gasto => <View key={gasto.cd_saida_fixa} style={ui.between}>
        <Text style={[ui.text, ui.grow]}>{gasto.nm_saida_fixa} · dia {gasto.dt_dia_saida_fixa}</Text>
        <Text style={ui.label}>{emReais(emCentavos(gasto.vl_saida_fixa))}</Text>
      </View>)}
    </Section>
    <Section title="Histórico de despesas pagas">
      <Chips options={periodos} value={periodo} onChange={setPeriodo} />
      {!temHistorico && <Text style={ui.muted}>{financeiro.sincronizando ? 'Carregando o histórico de 12 meses…' : 'Sincronize para carregar o histórico de 12 meses.'}</Text>}
      {temHistorico && !temValoresNoHistorico && <Text style={ui.muted}>Aguardando dados do histórico.</Text>}
      {temHistorico && temValoresNoHistorico && <>
        <Text style={ui.dinheiro}>{emReais(historico.reduce((total, registro) => total + registro.valor, 0))}</Text>
        {historico.map(registro => <AmountBar key={registro.mes} label={nomeDoMes(registro.mes)} value={registro.valor}
          max={maiorValorHistorico} tone="red" />)}
      </>}
    </Section>
  </Pagina>;
}
