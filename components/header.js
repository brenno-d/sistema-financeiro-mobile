import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, IconButton } from './Controles';
import { colors, ui } from '../src/styles/estilos';

export function estadoDaSincronizacao(financeiro) {
  if (financeiro.erroArmazenamento) return { texto: financeiro.erroArmazenamento, icone: 'database-alert-outline', tom: 'amber' };
  if (financeiro.erroSincronizacao?.status === 401) return { texto: 'Entre novamente para sincronizar', icone: 'account-alert-outline', tom: 'amber' };
  if (financeiro.online === false) return { texto: financeiro.operacoesPendentes.length ? 'Offline · alterações salvas no aparelho' : 'Offline', icone: 'cloud-off-outline', tom: 'amber' };
  if (financeiro.sincronizando) return { texto: 'Sincronizando…', icone: 'cloud-sync-outline', tom: 'green' };
  if (financeiro.erroSincronizacao) return { texto: financeiro.erroSincronizacao.status === 0 ? 'Sincronização indisponível' : 'Sincronização precisa de atenção', icone: 'cloud-alert-outline', tom: 'amber' };
  if (financeiro.operacoesPendentes.length) return { texto: 'Há alterações aguardando sincronização', icone: 'cloud-upload-outline', tom: 'amber' };
  if (!financeiro.temDadosDeReferencia) return { texto: 'Aguardando conexão para sincronizar', icone: 'cloud-outline', tom: 'amber' };
  return { texto: 'Sincronizado', icone: 'cloud-check-outline', tom: 'green' };
}

export default function Header({ financeiro, abrirPerfil, abrirSincronizacao }) {
  const { texto, icone, tom } = estadoDaSincronizacao(financeiro);

  return (
    <View style={styles.header}>
      <View style={ui.between}>
        <Text style={ui.title}>myFin</Text>
        <IconButton name="account-circle-outline" label="Abrir perfil" onPress={abrirPerfil} />
      </View>
      <Pressable style={[styles.status, { backgroundColor: tom === 'green' ? colors.card : colors.amareloClaro }]}
        accessibilityRole="button" accessibilityLabel={'Abrir sincronização. ' + texto + '. ' + financeiro.operacoesPendentes.length + ' pendências.'}
        onPress={abrirSincronizacao}>
        <Icon name={icone} size={19} color={tom === 'green' ? colors.primary : colors.amarelo} />
        <Text accessibilityLiveRegion="polite" style={[ui.muted, ui.grow]}>{texto}</Text>
        {financeiro.operacoesPendentes.length > 0 && <Text style={ui.label}>{financeiro.operacoesPendentes.length}</Text>}
        <Icon name="chevron-right" size={19} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 7, backgroundColor: colors.verdeClaro, borderBottomColor: colors.linha, borderBottomWidth: 1, gap: 6 },
  status: { minHeight: 40, paddingHorizontal: 9, paddingVertical: 5, gap: 7, flexDirection: 'row', alignItems: 'center', borderRadius: 10 },
});
