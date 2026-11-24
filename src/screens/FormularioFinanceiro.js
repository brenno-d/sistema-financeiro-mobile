import { useContext, useRef, useState } from 'react';
import { FinanceiroContext } from '../financeiro/contexto';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BankLogo, Button, Field, IconButton, Select } from '../../components/Controles';
import { DateField, MoneyField } from '../../components/MovementFields';
import { camposDoFormulario, nomesFormularios } from '../formularios/campos';
import { validarFormulario } from '../formularios/validacao';
import { parseFormDate } from '../formularios/valores';
import { colunasComReferencia } from '../financeiro/lancamentos';
import { colors, ui } from '../styles/estilos';

function valoresIniciais(dadosDoMes, configuracao) {
  const dadosIniciais = configuracao.operacao?.ds_dados_operacao ?? configuracao.dadosIniciais ?? {};
  return {
    data: dadosDoMes.hoje,
    vencimento: dadosDoMes.hoje,
    mes: dadosDoMes.mes,
    banco: 'sem-banco',
    frequencia: 'unica',
    id_meta_gasto: '',
    ...dadosIniciais,
  };
}

export default function FormularioFinanceiro({ route, navigation }) {
  const { financeiro } = useContext(FinanceiroContext);
  const { dadosDoMes, salvarLancamento } = financeiro;
  const { configuracao } = route.params;
  const { acao, contaId, operacao, idAntigo } = configuracao;
  const [valoresDigitados, setValoresDigitados] = useState(() => valoresIniciais(dadosDoMes, configuracao));
  const valores = { ...valoresDigitados };
  for (const campo of colunasComReferencia) {
    if (valores[campo]) valores[campo] = dadosDoMes.resolveId(valores[campo]);
  }
  const [calendarioAberto, setCalendarioAberto] = useState(null);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const bloqueado = useRef(false);
  const editandoLancamento = Boolean(
    valores.id && (acao === 'entrada' || acao === 'saida')
  );
  const lancamentoRecorrente =
    editandoLancamento &&
    Boolean(valores.original?.id_entrada_fixa || valores.original?.id_saida_fixa);
  const contaFixa = lancamentoRecorrente ? valores.id_conta_usuario : contaId;
  const campos = camposDoFormulario(dadosDoMes, acao, valores, contaFixa);

  usePreventRemove(salvando, ({ data: { action: acaoDeNavegacao } }) => {
    if (!bloqueado.current) navigation.dispatch(acaoDeNavegacao);
  });

  function alterarCampo(campo, valor) {
    setValoresDigitados(anteriores => {
      const novos = { ...anteriores, [campo]: valor };
      if (campo === 'id_conta_usuario') novos.id_cartao = '';
      if (campo === 'data') {
        if (anteriores.data === anteriores.vencimento) novos.vencimento = valor;
        if (anteriores.id_meta_gasto && parseFormDate(valor)?.slice(0, 7) !== parseFormDate(anteriores.data)?.slice(0, 7)) {
          novos.id_meta_gasto = '';
        }
      }
      return novos;
    });
  }

  async function salvarFormulario() {
    if (bloqueado.current) return;
    bloqueado.current = true;
    setSalvando(true);
    setErro(null);
    try {
      await salvarLancamento(
        validarFormulario(acao, campos, valores, dadosDoMes.resolveId(contaFixa)),
        { operacao, idAntigo }
      );
      bloqueado.current = false;
      navigation.goBack();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      bloqueado.current = false;
      setSalvando(false);
    }
  }

  function renderizarCampo({ key: campo, choices: opcoes, label, kind: tipo, maxLength }) {
    const value = valores[campo];
    const onChange = valor => alterarCampo(campo, valor);

    if (opcoes) {
      const renderIcon = campo === 'banco'
        ? opcao => <BankLogo code={opcao.value} label={opcao.label} />
        : undefined;
      return <Select key={campo} label={label} value={value} options={opcoes} onChange={onChange} renderIcon={renderIcon} />;
    }

    if (tipo === 'money') {
      return <MoneyField key={campo} label={label} value={value} onChange={onChange} />;
    }

    if (tipo === 'date') {
      return (
        <DateField key={campo} label={label} value={value} onChange={onChange} today={dadosDoMes.hoje}
          open={calendarioAberto === campo} onOpen={() => setCalendarioAberto(campo)} onClose={() => setCalendarioAberto(null)} />
      );
    }

    if (tipo === 'switch') {
      return (
        <View key={campo} style={ui.between}>
          <Text style={ui.label}>{label}</Text>
          <Switch accessibilityLabel={label} value={Boolean(value)} onValueChange={onChange} trackColor={{ true: colors.primary }} />
        </View>
      );
    }

    let teclado = 'default';
    if (tipo === 'integer') teclado = 'number-pad';
    if (tipo === 'amount' || tipo === 'balance') teclado = 'decimal-pad';
    return (
      <Field key={campo} label={label} value={String(value ?? '')} onChangeText={onChange}
        maxLength={maxLength} keyboardType={teclado} placeholder={tipo === 'month' ? 'MM/AAAA' : undefined}
        autoCapitalize={campo === 'chave' ? 'none' : 'sentences'} />
    );
  }

  return (
    <SafeAreaView
      style={[StyleSheet.absoluteFillObject, ui.pagina]}
      edges={['bottom']}
      accessibilityViewIsModal>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={ui.grow}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={ui.content}>
          <View style={ui.between}>
            <Text accessibilityRole="header" style={[ui.title, ui.grow]}>
              {editandoLancamento
                ? 'Editar ' + nomesFormularios[acao].toLowerCase()
                : nomesFormularios[acao]}
            </Text>
            <IconButton
              name="close"
              label="Fechar formulário"
              disabled={salvando}
              onPress={navigation.goBack}
            />
          </View>
          {configuracao.idAntigo && (
            <Text style={ui.muted}>
              Revise o lançamento e selecione a conta e a categoria.
            </Text>
          )}
          {lancamentoRecorrente && (
            <Text style={ui.muted}>
              Edite esta ocorrência dentro do mês e da conta da recorrência.
            </Text>
          )}
          {editandoLancamento && valores.original?.nr_parcela && (
            <Text style={ui.muted}>
              Editando a parcela {valores.original.nr_parcela}.
            </Text>
          )}
          {operacao?.ds_erro && <Text style={ui.erro}>{operacao.ds_erro}</Text>}
          {campos.map(renderizarCampo)}
          {valores.id_meta_gasto && (
            <Text style={ui.muted}>
              {valores.frequencia === 'unica'
                ? 'A despesa entra na meta quando for paga.'
                : 'A meta vale para o primeiro lançamento, quando ele for pago.'}
            </Text>
          )}
          {erro && (
            <Text accessibilityLiveRegion="polite" style={ui.erro}>
              {erro}
            </Text>
          )}
          <Button label="Salvar" onPress={salvarFormulario} busy={salvando} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
