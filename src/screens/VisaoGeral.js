import { useContext, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FinanceiroContext } from '../financeiro/contexto';
import { nomeDaConta, acaoDePagamento } from '../financeiro/extrato';
import { emCentavos, formatarData, diaDaData, emReais, somarValores } from '../financeiro/formatar';
import { contasAPagarDoMes } from '../financeiro/mes';
import { AmountBar, Badge, Bar, Chips, IconButton, Section } from '../../components/Controles';
import Pagina, { AvisoPendente } from '../../components/Pagina';
import { ui } from '../styles/estilos';
import { opcoes } from '../utils/opcoes';

const iconePagamento = 'check-circle-outline';

export default function VisaoGeral({ navigation }) {
  const { financeiro, confirmarLancamento } = useContext(FinanceiroContext);
  const [mostrarProjecao, setMostrarProjecao] = useState(false);
  const { dadosDoMes } = financeiro;
  const contasAPagar = contasAPagarDoMes(dadosDoMes);
  const receitasDoMes = dadosDoMes.entradas.filter(receita =>
    mostrarProjecao || (!receita.projetada && diaDaData(receita.dt_entrada) <= dadosDoMes.hoje)
  );
  const despesasDoMes = dadosDoMes.saidas.filter(despesa =>
    mostrarProjecao || (despesa.ic_pago && diaDaData(despesa.dt_pagamento || despesa.dt_saida) <= dadosDoMes.hoje)
  );
  const receitas = somarValores(receitasDoMes, 'vl_entrada');
  let despesas = somarValores(despesasDoMes, 'vl_saida');
  if (mostrarProjecao) {
    const futuras = contasAPagar.filter(despesa => despesa.projetada);
    despesas += somarValores(futuras, 'vl_saida');
  }
  const maiorValor = Math.max(receitas, despesas);
  function abrirFormulario(acao) {
    navigation.navigate('Formulario', { configuracao: { acao } });
  }

  return <Pagina financeiro={financeiro}>
    <Text accessibilityRole="header" style={ui.title}>Visão geral</Text>
    {(financeiro.mesBaixado || dadosDoMes.entradas.length > 0 || dadosDoMes.saidas.length > 0) && <Section title="Receitas e despesas">
      <Chips options={opcoes([['actual', 'Realizado'], ['forecast', 'Projetado']])}
        value={mostrarProjecao ? 'forecast' : 'actual'} onChange={value => setMostrarProjecao(value === 'forecast')} />
      <View><Text style={ui.muted}>{mostrarProjecao ? 'Saldo projetado do mês' : 'Saldo realizado do mês'}</Text>
        <Text style={[ui.dinheiro, receitas < despesas && ui.saida]}>{emReais(receitas - despesas)}</Text></View>
      <AmountBar label="Receitas" value={receitas} max={maiorValor} />
      <AmountBar label="Despesas" value={despesas} max={maiorValor} tone="red" />
    </Section>}
    <Section title="Contas a pagar" action={<IconButton name="plus" label="Nova despesa" disabled={!financeiro.temDadosDeReferencia} onPress={() => abrirFormulario('saida')} />}>
      {contasAPagar.length ? <Text style={ui.dinheiro}>{emReais(somarValores(contasAPagar, 'vl_saida'))}</Text> :
        <Text style={ui.muted}>{financeiro.mesBaixado ? 'Nenhuma conta em aberto.' : 'Aguardando dados das contas a pagar.'}</Text>}
      {contasAPagar.map(contaAPagar => {
        const vencimento = diaDaData(contaAPagar.dt_vencimento || contaAPagar.dt_saida);
        return <View key={contaAPagar.cd_saida} style={ui.between}>
          <View style={ui.grow}><Text style={ui.label}>{contaAPagar.ds_motivo_saida}</Text>
            <Text style={ui.muted}>{formatarData(vencimento)} · {nomeDaConta(dadosDoMes, contaAPagar.id_conta_usuario)}{contaAPagar.id_saida_fixa ? ' · Fixa' : ''}</Text>
            <View style={ui.wrap}>
              {vencimento < dadosDoMes.hoje && <Badge tone="red">Em atraso</Badge>}
              <AvisoPendente pending={contaAPagar.localPending} />
            </View>
          </View>
          <Text style={ui.saida}>{emReais(emCentavos(contaAPagar.vl_saida))}</Text>
          <IconButton name={iconePagamento} label={'Marcar como paga: ' + contaAPagar.ds_motivo_saida}
            disabled={contaAPagar.projetada && !dadosDoMes.extensao_disponivel} onPress={() => confirmarLancamento(acaoDePagamento(contaAPagar), contaAPagar.ds_motivo_saida)} />
        </View>;
      })}
    </Section>
    <Section title="Metas de gastos" action={<IconButton name="plus" label="Nova meta" disabled={!dadosDoMes.metas_disponiveis} onPress={() => abrirFormulario('meta')} />}>
      {!dadosDoMes.metas.length && <Text style={ui.muted}>{financeiro.mesBaixado ? (dadosDoMes.metas_disponiveis ? 'Nenhuma meta para este mês.' : 'Metas indisponíveis no momento.') : 'Aguardando dados das metas.'}</Text>}
      {dadosDoMes.metas.map(meta => {
        const gasto = somarValores(dadosDoMes.saidas.filter(despesa => despesa.id_meta_gasto === meta.cd_meta_gasto &&
          despesa.ic_pago && diaDaData(despesa.dt_pagamento || despesa.dt_saida) <= dadosDoMes.hoje), 'vl_saida');
        const limite = emCentavos(meta.vl_limite_meta);
        return <View key={meta.cd_meta_gasto} style={styles.meta}>
          <View style={ui.between}><Text style={[ui.label, ui.grow]}>{meta.nm_meta_gasto}</Text>
            <Text style={limite < gasto ? ui.saida : ui.muted}>{limite ? Math.round(gasto / limite * 100) : 0}% utilizado</Text></View>
          <Bar ratio={limite ? gasto / limite : 0} tone={gasto > limite ? 'red' : undefined} />
          <Text style={ui.muted}>{emReais(gasto)} de {emReais(limite)} · {gasto > limite ? 'Excedeu ' : 'Restam '}{emReais(Math.abs(limite - gasto))}</Text>
          <AvisoPendente pending={meta.localPending} />
        </View>;
      })}
    </Section>
  </Pagina>;
}

const styles = StyleSheet.create({
  meta: { gap: 7 },
});
