import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Autenticacao from './src/screens/Autenticacao';
import Stacks from './src/navigation/Stacks';
import { colors, ui } from './src/styles/estilos';
import { removerSenhaAntiga } from './services/dadosAntigos';
import { limparSessao, restaurarSessao } from './services/api/autenticacao';

const tema = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: colors.primary, background: colors.background, card: colors.card, text: colors.preto, border: colors.linha },
};

function FinanceiroMobile() {
  const [loginAtivo, setLoginAtivo] = useState(undefined);
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let montado = true;

    async function carregarSessao() {
      try {
        const session = await restaurarSessao();
        if (montado) setLoginAtivo(session ? { session } : null);
      } catch {
        if (!montado) return;
        setAviso('A sessão local está indisponível. Entre novamente.');
        setLoginAtivo(null);
      }
    }

    removerSenhaAntiga().catch(() => {});
    carregarSessao();
    return () => { montado = false; };
  }, []);

  async function sairDaConta() {
    await limparSessao();
    setLoginAtivo(null);
  }

  let tela;
  if (loginAtivo === undefined) {
    tela = <ActivityIndicator style={ui.grow} color={colors.primary} />;
  } else if (loginAtivo) {
    const { session, access } = loginAtivo;
    tela = (
      <NavigationContainer key={session.id} theme={tema}>
        <Stacks sessao={session} acessoInicial={access} aoSair={sairDaConta} />
      </NavigationContainer>
    );
  } else {
    tela = <Autenticacao aviso={aviso} aoEntrar={setLoginAtivo} />;
  }

  const bordasSeguras = loginAtivo
    ? ['top', 'left', 'right']
    : ['top', 'bottom', 'left', 'right'];
  return (
    <SafeAreaView style={ui.pagina} edges={bordasSeguras}>
      {tela}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <FinanceiroMobile />
    </SafeAreaProvider>
  );
}
