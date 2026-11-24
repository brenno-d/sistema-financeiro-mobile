import { useContext } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, Text, View } from 'react-native';
import { Icon, MonthControl } from '../../components/Controles';
import { FinanceiroContext } from '../financeiro/contexto';
import Contas from '../screens/Contas';
import Estatisticas from '../screens/Estatisticas';
import Extrato from '../screens/Extrato';
import Novo from '../screens/Novo';
import VisaoGeral from '../screens/VisaoGeral';
import { colors, ui } from '../styles/estilos';

const Tab = createBottomTabNavigator();

function PeriodoDaAba() {
  const { financeiro } = useContext(FinanceiroContext);

  return (
    <View style={styles.period}>
      <MonthControl month={financeiro.mes} onChange={financeiro.selecionarMes} />
      {!financeiro.mesBaixado && !financeiro.sincronizando && (
        <Text style={ui.muted}>Este mês ainda não foi baixado neste aparelho.</Text>
      )}
    </View>
  );
}

export default function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        header: () => <PeriodoDaAba />,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tab.Screen
        name="Visão geral"
        component={VisaoGeral}
        options={{
          headerShown: true,
          tabBarLabel: 'Início',
          tabBarIcon: ({ color, size }) => <Icon name="view-dashboard-outline" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Extrato"
        component={Extrato}
        options={{
          headerShown: true,
          tabBarLabel: 'Extrato',
          tabBarIcon: ({ color, size }) => <Icon name="format-list-bulleted" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Novo"
        component={Novo}
        options={{
          tabBarLabel: 'Novo',
          tabBarIcon: ({ color, size }) => <Icon name="plus-circle-outline" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Contas"
        component={Contas}
        options={{
          tabBarLabel: 'Contas',
          tabBarIcon: ({ color, size }) => <Icon name="bank-outline" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Estatísticas"
        component={Estatisticas}
        options={{
          tabBarLabel: 'Análises',
          tabBarIcon: ({ color, size }) => <Icon name="chart-bar" color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  period: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 6,
    backgroundColor: colors.verdeClarinho,
    borderBottomWidth: 1,
    borderColor: colors.linha,
  },
  tabBar: { backgroundColor: colors.verdeClaro, borderColor: colors.linha },
  tabBarLabel: { fontSize: 11, fontWeight: '600' },
});
