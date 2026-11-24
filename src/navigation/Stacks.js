import { useContext, useRef } from 'react';
import { Alert, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Header from '../../components/header';
import { useFinanceiro } from '../../syncService';
import { FinanceiroContext } from '../financeiro/contexto';
import FormularioFinanceiro from '../screens/FormularioFinanceiro';
import Perfil from '../screens/Perfil';
import Sincronizacao from '../screens/Sincronizacao';
import { colors, ui } from '../styles/estilos';
import Tabs from './Tabs';

const Stack = createNativeStackNavigator();

function AreaFinanceira({ children, navigation, route }) {
  const { financeiro } = useContext(FinanceiroContext);
  const insets = useSafeAreaInsets();
  const nasAbas = route.name === 'Abas';

  function abrirPainel(painel) {
    if (route.name === painel) return;
    if (nasAbas) navigation.navigate(painel);
    else navigation.replace(painel);
  }

  return (
    <View style={ui.pagina}>
      <Header
        financeiro={financeiro}
        abrirPerfil={() => abrirPainel('Perfil')}
        abrirSincronizacao={() => abrirPainel('Sincronizacao')}
      />
      <View style={[ui.grow, !nasAbas && { paddingBottom: insets.bottom }]}>
        {children}
      </View>
    </View>
  );
}

function renderizarAreaFinanceira({ children, navigation, route }) {
  return <AreaFinanceira navigation={navigation} route={route}>{children}</AreaFinanceira>;
}

export default function Stacks({ sessao, acessoInicial, aoSair }) {
  const financeiro = useFinanceiro(sessao, acessoInicial);
  const confirmando = useRef(false);

  function confirmarLancamento(dados, titulo) {
    if (confirmando.current) return;
    confirmando.current = true;
    const pagamento = dados.acao !== 'receber_entrada_fixa';
    Alert.alert(pagamento ? 'Confirmar pagamento?' : 'Confirmar recebimento?', titulo, [
      { text: 'Cancelar', style: 'cancel', onPress: () => { confirmando.current = false; } },
      { text: 'Confirmar', onPress: async () => {
        try {
          await financeiro.salvarLancamento(dados);
        } catch (erro) {
          Alert.alert('Falha ao salvar', erro.message);
        } finally {
          confirmando.current = false;
        }
      } },
    ]);
  }

  function sairDaConta() {
    Alert.alert('Sair da conta?', 'As pendências ficam no aparelho e voltam a sincronizar no próximo acesso desta conta.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: async () => {
        try {
          await financeiro.encerrarSincronizacao();
          await aoSair();
        } catch (erro) {
          Alert.alert('Falha ao sair', erro.message);
        }
      } },
    ]);
  }

  return (
    <FinanceiroContext.Provider value={{ financeiro, sessao, confirmarLancamento, sairDaConta }}>
      <Stack.Navigator
        initialRouteName="Abas"
        screenOptions={{
          headerShown: false,
          animation: 'none',
          gestureEnabled: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Group screenLayout={renderizarAreaFinanceira}>
          <Stack.Screen name="Abas" component={Tabs} />
          <Stack.Screen name="Perfil" component={Perfil} />
          <Stack.Screen name="Sincronizacao" component={Sincronizacao} />
        </Stack.Group>
        <Stack.Screen name="Formulario" component={FormularioFinanceiro} />
      </Stack.Navigator>
    </FinanceiroContext.Provider>
  );
}
