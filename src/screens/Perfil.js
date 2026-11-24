import { useContext, useEffect, useState } from 'react';
import { FinanceiroContext } from '../financeiro/contexto';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { identificadorDaSessao } from '../../services/api/autenticacao';
import { Button, Icon, IconButton } from '../../components/Controles';
import Pagina from '../../components/Pagina';
import { colors, ui } from '../styles/estilos';

export default function Perfil({ navigation }) {
  const { financeiro, sessao, sairDaConta } = useContext(FinanceiroContext);
  const [foto, setFoto] = useState(null);
  const chaveDaFoto = 'financas.profile.photo:' + identificadorDaSessao(sessao);
  useEffect(() => {
    let montado = true;
    async function buscarFoto() {
      const dados = Object.fromEntries(await AsyncStorage.multiGet([chaveDaFoto, '@usuario_cadastrado', '@usuario_foto_perfil']));
      const perfilAntigo = JSON.parse(dados['@usuario_cadastrado'] ?? 'null');
      const mesmaConta = perfilAntigo?.email?.trim().toLowerCase() === sessao.email?.toLowerCase();
      const fotoAntiga = mesmaConta ? dados['@usuario_foto_perfil'] : null;
      if (montado) setFoto(dados[chaveDaFoto] || fotoAntiga);
    }
    buscarFoto().catch(() => {});
    return () => { montado = false; };
  }, [chaveDaFoto, sessao.email]);

  async function escolherFoto() {
    try {
      const resultado = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.7 });
      if (!resultado.canceled) {
        const uri = resultado.assets[0].uri;
        await AsyncStorage.setItem(chaveDaFoto, uri);
        setFoto(uri);
      }
    } catch {
      Alert.alert('Perfil', 'Não foi possível selecionar a foto.');
    }
  }

  return <Pagina financeiro={financeiro}>
    <View style={ui.between}><Text style={ui.title}>Perfil</Text><IconButton name="close" label="Fechar perfil" onPress={navigation.goBack} /></View>
    <View style={ui.card}>
      {foto ? <Image source={{ uri: foto }} accessibilityLabel="Foto do perfil" style={styles.avatar} /> : <Icon name="account-circle-outline" size={60} />}
      <Text style={ui.subtitle}>{sessao.name}</Text>
      <Text style={ui.muted}>{sessao.email}</Text>
      <Button label="Alterar foto" secondary onPress={escolherFoto} />
      <Button label="Sair da conta" danger onPress={sairDaConta} />
    </View>
  </Pagina>;
}

const styles = StyleSheet.create({
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.verdeClaro },
});
