import { useContext } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { FinanceiroContext } from '../financeiro/contexto';
import { Icon } from '../../components/Controles';
import Pagina from '../../components/Pagina';
import { ui } from '../styles/estilos';
import { nomesFormularios } from '../formularios/campos';

export default function Novo({ navigation }) {
  const { financeiro } = useContext(FinanceiroContext);
  const { dadosDoMes } = financeiro;
  const acoes = [
    ['entrada', 'arrow-down-circle-outline', dadosDoMes.contas.length && dadosDoMes.categorias_entrada.length],
    ['saida', 'arrow-up-circle-outline', dadosDoMes.contas.length && dadosDoMes.categorias_saida.length && dadosDoMes.formas_pagamento.length],
    ['transferencia', 'swap-horizontal', dadosDoMes.contas.length >= 2],
    ['conta', 'bank-outline', dadosDoMes.tipos_conta.length],
    ['meta', 'flag-outline', dadosDoMes.metas_disponiveis && dadosDoMes.categorias_saida.length],
  ];
  function abrirFormulario(acao) {
    navigation.navigate('Formulario', { configuracao: { acao } });
  }

  return <Pagina financeiro={financeiro}>
    <Text accessibilityRole="header" style={ui.title}>Novo lançamento</Text>
    {!financeiro.temDadosDeReferencia && <Text style={ui.muted}>Conecte-se à internet para carregar contas e categorias no primeiro acesso.</Text>}
    {financeiro.temDadosDeReferencia && !dadosDoMes.contas.length && <Text style={ui.muted}>Cadastre uma conta para registrar receitas e despesas.</Text>}
    {acoes.map(([acao, icone, habilitada]) => <Pressable key={acao} accessibilityRole="button"
      accessibilityState={{ disabled: !habilitada }} disabled={!habilitada} onPress={() => abrirFormulario(acao)} style={[ui.card, ui.between, !habilitada && styles.desabilitado]}>
      <Icon name={icone} /><Text style={[ui.subtitle, ui.grow]}>{nomesFormularios[acao]}</Text><Icon name="chevron-right" />
    </Pressable>)}
  </Pagina>;
}

const styles = StyleSheet.create({
  desabilitado: { opacity: 0.5 },
});
