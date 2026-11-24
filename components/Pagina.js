import { RefreshControl, ScrollView } from 'react-native';
import { Badge } from './Controles';
import { colors, ui } from '../src/styles/estilos';

export default function Pagina({ financeiro, children }) {
  return <ScrollView style={ui.pagina} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled"
    refreshControl={<RefreshControl refreshing={financeiro.sincronizando} onRefresh={financeiro.sincronizar} tintColor={colors.primary} />}>
    {children}
  </ScrollView>;
}

export function AvisoPendente({ pending }) {
  return pending ? <Badge>Aguardando sincronização</Badge> : null;
}
