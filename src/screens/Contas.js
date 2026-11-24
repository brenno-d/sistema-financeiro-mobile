import { useContext, useState } from 'react';
import { FinanceiroContext } from '../financeiro/contexto';
import { Alert, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { nomeDoCartao, montarExtrato } from '../financeiro/extrato';
import { emCentavos, periodoDe90Dias, emReais, somarValores } from '../financeiro/formatar';
import { BankLogo, Button, Icon, IconButton, Section } from '../../components/Controles';
import Pagina, { AvisoPendente } from '../../components/Pagina';
import CardLancamento from '../../components/cardLancamento';
import { ui } from '../styles/estilos';

function nomeBanco(dadosDoMes, conta) {
  return dadosDoMes.bancos?.[conta.cd_ispb_banco] ??
    dadosDoMes.tipos_conta.find(tipo => tipo.cd_tipo_conta === conta.id_tipo_conta)?.nm_tipo_conta ?? '';
}

function SaldoDaConta({ dadosDoMes, conta }) {
  const saldo = emCentavos(conta.vl_saldo_conta_usuario);
  const saldoPendente = dadosDoMes.movimentacoesSaldoPendentes.get(conta.cd_conta_usuario) ?? 0;
  return <>
    <Text style={ui.dinheiro}>{emReais(saldo)}</Text>
    {saldoPendente !== 0 && <Text style={ui.muted}>Saldo estimado após sincronizar · {emReais(saldo + saldoPendente)}</Text>}
  </>;
}

export default function Contas({ navigation }) {
  const { financeiro, confirmarLancamento } = useContext(FinanceiroContext);
  const { dadosDoMes } = financeiro;
  const [idContaSelecionada, setIdContaSelecionada] = useState(null);
  const [chaveCopiada, setChaveCopiada] = useState(null);
  function abrirFormulario(configuracao) {
    navigation.navigate('Formulario', { configuracao });
  }

  const conta = dadosDoMes.contas.find(conta => conta.cd_conta_usuario === dadosDoMes.resolveId(idContaSelecionada));
  const avisosSaldo = <>
    {dadosDoMes.credito_receitas_disponivel === false && <Text style={ui.muted}>Ative a migração 005 para sincronizar o saldo das receitas.</Text>}
    {dadosDoMes.saldo_movimentacoes_disponivel === false && <Text style={ui.muted}>Ative a migração 006 para sincronizar o saldo de despesas e transferências.</Text>}
  </>;
  if (!conta) return <Pagina financeiro={financeiro}>
    <View style={ui.between}>
      <Text accessibilityRole="header" style={ui.title}>Contas</Text>
      <IconButton name="plus" label="Adicionar conta" disabled={!dadosDoMes.tipos_conta.length} onPress={() => abrirFormulario({ acao: 'conta' })} />
    </View>
    {avisosSaldo}
    {(financeiro.temDadosDeReferencia || dadosDoMes.contas.length > 0) && <Section title="Patrimônio total"><Text style={ui.dinheiro}>{emReais(somarValores(dadosDoMes.contas, 'vl_saldo_conta_usuario'))}</Text></Section>}
    {!dadosDoMes.contas.length && <Text style={ui.muted}>{financeiro.temDadosDeReferencia ? 'Nenhuma conta cadastrada.' : 'Aguardando dados das contas.'}</Text>}
    {dadosDoMes.contas.map(contaDaLista => <Pressable style={ui.card} key={contaDaLista.cd_conta_usuario} accessibilityRole="button" onPress={() => setIdContaSelecionada(contaDaLista.cd_conta_usuario)}>
      <View style={ui.row}>
        <BankLogo code={contaDaLista.cd_ispb_banco} label={dadosDoMes.bancos?.[contaDaLista.cd_ispb_banco] ?? contaDaLista.nm_conta_usuario} size={43} />
        <View style={ui.grow}>
          <Text style={ui.subtitle}>{contaDaLista.nm_conta_usuario}</Text>
          <Text style={ui.muted}>{nomeBanco(dadosDoMes, contaDaLista)}</Text>
        </View>
        <Icon name="chevron-right" />
      </View>
      <SaldoDaConta dadosDoMes={dadosDoMes} conta={contaDaLista} />
      <AvisoPendente pending={contaDaLista.localPending} />
    </Pressable>)}
  </Pagina>;

  const contaId = conta.cd_conta_usuario;
  const detalhes = dadosDoMes.detalhes_contas.find(registro => registro.id_conta_usuario === contaId);
  const chavesPix = dadosDoMes.chaves_pix.filter(registro => registro.id_conta_usuario === contaId);
  const cartoes = dadosDoMes.cartoes.filter(registro => registro.id_conta_usuario === contaId);
  const [inicio, fim] = periodoDe90Dias(dadosDoMes.mes, dadosDoMes.hoje);
  const lancamentos = montarExtrato(dadosDoMes).filter(lancamento =>
    [lancamento.conta, lancamento.destino].includes(contaId) && lancamento.data >= inicio && lancamento.data <= fim
  );
  async function copiarChavePix(chavePix) {
    try {
      const copiou = await Clipboard.setStringAsync(chavePix.ds_chave);
      if (!copiou) throw new Error('Falha ao copiar.');
      setChaveCopiada(chavePix.cd_chave_pix);
    } catch {
      Alert.alert('Chave Pix', 'Não foi possível copiar a chave.');
    }
  }

  function editarConta() {
    abrirFormulario({ acao: 'conta', dadosIniciais: {
      id: contaId, nome: conta.nm_conta_usuario, saldo: conta.vl_saldo_conta_usuario, id_tipo_conta: conta.id_tipo_conta,
      banco: conta.cd_ispb_banco || 'sem-banco', titular: detalhes?.nm_titular,
      agencia: detalhes?.ds_agencia, numero: detalhes?.ds_numero_conta,
    } });
  }
  return <Pagina financeiro={financeiro}>
    <View style={ui.between}>
      <IconButton name="arrow-left" label="Voltar às contas" onPress={() => setIdContaSelecionada(null)} />
      <Text accessibilityRole="header" style={[ui.title, ui.grow]}>{conta.nm_conta_usuario}</Text>
      <IconButton name="pencil-outline" label="Editar conta" onPress={editarConta} />
    </View>
    <View style={ui.card}>
      <View style={ui.row}>
        <BankLogo code={conta.cd_ispb_banco} label={dadosDoMes.bancos?.[conta.cd_ispb_banco] ?? conta.nm_conta_usuario} size={43} />
        <Text style={[ui.text, ui.grow]}>{nomeBanco(dadosDoMes, conta)}</Text>
      </View>
      <SaldoDaConta dadosDoMes={dadosDoMes} conta={conta} />
      {avisosSaldo}
      {detalhes?.nm_titular && <Text style={ui.text}>Titular · {detalhes.nm_titular}</Text>}
      {detalhes?.ds_agencia && <Text style={ui.text}>Agência · {detalhes.ds_agencia}</Text>}
      {detalhes?.ds_numero_conta && <Text style={ui.text}>Conta · {detalhes.ds_numero_conta}</Text>}
      <AvisoPendente pending={conta.localPending} />
    </View>
    <Section title="Chaves Pix" action={<IconButton name="plus" label="Adicionar chave Pix" disabled={!dadosDoMes.extensao_disponivel} onPress={() => abrirFormulario({ acao: 'pix', contaId })} />}>
      {chavesPix.length ? chavesPix.map(chavePix => <View key={chavePix.cd_chave_pix} style={ui.between}>
        <View style={ui.grow}>
          <Text style={ui.label}>{chavePix.tp_chave.toUpperCase()}</Text>
          <Text selectable style={ui.text}>{chavePix.ds_chave}</Text>
          <AvisoPendente pending={chavePix.localPending} />
          {chaveCopiada === chavePix.cd_chave_pix && <Text accessibilityLiveRegion="polite" style={ui.muted}>Chave copiada</Text>}
        </View>
        <IconButton name={chaveCopiada === chavePix.cd_chave_pix ? 'check' : 'content-copy'}
          label={'Copiar chave Pix ' + chavePix.tp_chave} onPress={() => copiarChavePix(chavePix)} />
      </View>) : <Text style={ui.muted}>{dadosDoMes.extensao_disponivel ? 'Nenhuma chave cadastrada.' : 'Cadastro de Pix indisponível.'}</Text>}
    </Section>
    <Section title="Cartões vinculados" action={<IconButton name="plus" label="Adicionar cartão" disabled={!dadosDoMes.extensao_disponivel} onPress={() => abrirFormulario({ acao: 'cartao', contaId })} />}>
      {cartoes.length ? cartoes.map(cartao => <View key={cartao.cd_cartao}>
        <Text style={ui.label}>{nomeDoCartao(cartao)}</Text>
        <Text style={ui.muted}>{({ debito: 'Débito', credito: 'Crédito', multiplo: 'Múltiplo' })[cartao.tp_cartao]}
          {cartao.dt_validade && ' · Validade ' + cartao.dt_validade.slice(0, 7).split('-').reverse().join('/')}
          {cartao.nr_dia_vencimento && ' · Vence dia ' + cartao.nr_dia_vencimento}</Text>
        <AvisoPendente pending={cartao.localPending} />
      </View>) : <Text style={ui.muted}>{dadosDoMes.extensao_disponivel ? 'Nenhum cartão cadastrado.' : 'Cadastro de cartões indisponível.'}</Text>}
    </Section>
    <Section title="Extrato da conta" action={<Button label="Ver extrato" secondary onPress={() => navigation.navigate('Extrato', { contaId })} />}>
      <Text style={ui.muted}>Últimos 90 dias</Text>
      {!lancamentos.length && <Text style={ui.muted}>{financeiro.mesBaixado ? 'Nenhum lançamento no período.' : 'Extrato deste mês indisponível no dispositivo.'}</Text>}
      {lancamentos.slice(0, 8).map(lancamento => <CardLancamento key={lancamento.id} lancamento={lancamento} dadosDoMes={dadosDoMes} confirmarLancamento={confirmarLancamento} abrirFormulario={abrirFormulario} />)}
    </Section>
  </Pagina>;
}
