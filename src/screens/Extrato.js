import { useContext, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { FinanceiroContext } from '../financeiro/contexto';
import { nomeDaConta, nomeDoCartao, montarExtrato } from '../financeiro/extrato';
import { formatarData, periodoDe90Dias, normalizarTexto } from '../financeiro/formatar';
import { Button, Chips, Field, Select } from '../../components/Controles';
import CardLancamento from '../../components/cardLancamento';
import { colors, ui } from '../styles/estilos';
import { opcoes, opcoesDeRegistros } from '../utils/opcoes';

const tipos = opcoes([['', 'Todos'], ['entrada', 'Receitas'], ['saida', 'Despesas'], ['transferencia', 'Transferências']]);
const situacoes = opcoes([['', 'Todos'], ['efetivado', 'Efetivado'], ['pendente', 'Pendente']]);
const periodos = opcoes([['90', 'Últimos 90 dias'], ['month', 'Mês selecionado']]);
const filtrosIniciais = { tipo: '', situacao: '', conta: '', categoria: '', cartao: '', busca: '' };
const todos = [{ value: '', label: 'Todos' }];

export default function Extrato({ navigation, route }) {
  const { financeiro, confirmarLancamento } = useContext(FinanceiroContext);
  const { dadosDoMes, sincronizando, sincronizar, mesBaixado } = financeiro;
  const [periodo, setPeriodo] = useState('90');
  const [filtros, setFiltros] = useState(filtrosIniciais);
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const contaDaRota = route.params?.contaId;

  useEffect(() => {
    if (contaDaRota === undefined) return;

    setFiltros({ ...filtrosIniciais, conta: contaDaRota });
    setMostrarFiltros(true);
    navigation.setParams({ contaId: undefined });
  }, [contaDaRota, navigation]);

  function abrirFormulario(configuracao) {
    navigation.navigate('Formulario', { configuracao });
  }

  function alterarFiltro(campo, valor) {
    setFiltros(anteriores => {
      const atualizados = { ...anteriores, [campo]: valor };
      if (campo === 'conta') atualizados.cartao = '';
      return atualizados;
    });
  }

  const lancamentos = useMemo(() => montarExtrato(dadosDoMes), [dadosDoMes]);
  const [inicio, fim] = periodoDe90Dias(dadosDoMes.mes, dadosDoMes.hoje);
  const busca = normalizarTexto(filtros.busca.trim());
  const contaDoFiltro = dadosDoMes.resolveId(filtros.conta);
  const cartaoDoFiltro = dadosDoMes.resolveId(filtros.cartao);

  function passaNosFiltros(lancamento) {
    const foraDoPeriodo = periodo === 'month'
      ? !lancamento.data.startsWith(dadosDoMes.mes)
      : lancamento.data < inicio || lancamento.data > fim;

    if (foraDoPeriodo) return false;
    if (filtros.tipo && lancamento.tipo !== filtros.tipo) return false;
    if (filtros.situacao && lancamento.status !== filtros.situacao) return false;
    if (filtros.conta && ![lancamento.conta, lancamento.destino].includes(contaDoFiltro)) return false;
    if (filtros.categoria && lancamento.categoriaId !== filtros.categoria) return false;
    if (filtros.cartao && lancamento.cartao !== cartaoDoFiltro) return false;
    if (!busca) return true;

    const nomeDaContaDeOrigem = nomeDaConta(dadosDoMes, lancamento.conta);
    const nomeDoDestino = lancamento.destino && nomeDaConta(dadosDoMes, lancamento.destino);
    const textoDoLancamento = [lancamento.descricao, lancamento.categoria, nomeDaContaDeOrigem, nomeDoDestino];
    return normalizarTexto(textoDoLancamento.filter(Boolean).join(' ')).includes(busca);
  }

  const lancamentosFiltrados = lancamentos.filter(passaNosFiltros);
  const categorias = [
    ...dadosDoMes.categorias_entrada.map(categoria => ({
      value: 'entrada:' + categoria.cd_categoria_entrada,
      label: 'Receita · ' + categoria.nm_categoria_entrada,
    })),
    ...dadosDoMes.categorias_saida.map(categoria => ({
      value: 'saida:' + categoria.cd_categoria_saida,
      label: 'Despesa · ' + categoria.ds_categoria_saida,
    })),
    { value: 'transferencia', label: 'Transferências' },
  ];
  const cartoesDaConta = filtros.conta
    ? dadosDoMes.cartoes.filter(cartao => cartao.id_conta_usuario === contaDoFiltro)
    : dadosDoMes.cartoes;

  return <FlatList style={ui.pagina} contentContainerStyle={ui.content} data={lancamentosFiltrados}
    keyExtractor={lancamento => lancamento.id} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={sincronizando} onRefresh={sincronizar} tintColor={colors.primary} />}
    ListHeaderComponent={<View style={styles.cabecalho}>
      <Text accessibilityRole="header" style={ui.title}>Extrato</Text>
      <Chips value={periodo} options={periodos} onChange={setPeriodo} />
      <Field label="Buscar lançamentos" value={filtros.busca} onChangeText={valor => alterarFiltro('busca', valor)} />
      <Button label={mostrarFiltros ? 'Ocultar filtros' : 'Mostrar filtros'} secondary onPress={() => setMostrarFiltros(!mostrarFiltros)} />
      {mostrarFiltros && <View style={ui.card}>
        <Select label="Tipo" options={tipos} value={filtros.tipo} onChange={valor => alterarFiltro('tipo', valor)} />
        <Select label="Status" options={situacoes} value={filtros.situacao} onChange={valor => alterarFiltro('situacao', valor)} />
        <Select label="Conta" options={[...todos, ...opcoesDeRegistros(dadosDoMes.contas, 'cd_conta_usuario', 'nm_conta_usuario')]} value={contaDoFiltro} onChange={valor => alterarFiltro('conta', valor)} />
        <Select label="Categoria" options={[...todos, ...categorias]} value={filtros.categoria} onChange={valor => alterarFiltro('categoria', valor)} />
        <Select label="Cartão" options={[...todos, ...opcoesDeRegistros(cartoesDaConta, 'cd_cartao', nomeDoCartao)]} value={cartaoDoFiltro} onChange={valor => alterarFiltro('cartao', valor)} />
        <Button label="Limpar filtros" secondary onPress={() => setFiltros(filtrosIniciais)} />
      </View>}
      <Text style={ui.muted}>{lancamentosFiltrados.length} {lancamentosFiltrados.length === 1 ? 'lançamento' : 'lançamentos'}
        {periodo === '90' ? ' · ' + formatarData(inicio) + ' a ' + formatarData(fim) : ''}</Text>
    </View>}
    renderItem={({ item: lancamento }) => (
      <CardLancamento lancamento={lancamento} dadosDoMes={dadosDoMes} confirmarLancamento={confirmarLancamento} abrirFormulario={abrirFormulario} />
    )}
    ListEmptyComponent={<Text style={ui.muted}>{mesBaixado ? 'Nenhum lançamento encontrado.' : 'Aguardando dados do extrato deste mês.'}</Text>} />;
}

const styles = StyleSheet.create({
  cabecalho: { gap: 12 },
});
