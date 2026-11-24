import { StyleSheet } from 'react-native';

export const colors = {
  background: '#F4FAEF', card: '#FFFFFF', preto: '#203318', muted: '#4B5E41', linha: '#D5E6CC',
  primary: '#315B22', verdeClaro: '#E3F8D3', verdeClarinho: '#EFF9E7',
  vermelho: '#923B59', vermelhoClaro: '#FBE8EF', amarelo: '#70531F', amareloClaro: '#FFF4CF',
};

export const ui = StyleSheet.create({
  pagina: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 28, gap: 14 },
  title: { color: colors.preto, fontSize: 26, fontWeight: '800' },
  subtitle: { color: colors.preto, fontSize: 18, fontWeight: '700' },
  text: { color: colors.preto, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  label: { color: colors.preto, fontWeight: '600', marginBottom: 6 },
  input: { minHeight: 46, borderColor: colors.linha, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, color: colors.preto, backgroundColor: colors.card, fontSize: 15 },
  card: { padding: 15, backgroundColor: colors.card, borderRadius: 16, borderColor: colors.linha, borderWidth: 1, gap: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  grow: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  erro: { color: colors.vermelho, fontSize: 14 },
  dinheiro: { fontSize: 22, fontWeight: '800', color: colors.preto },
  entrada: { color: colors.primary },
  saida: { color: colors.vermelho },
  divisor: { height: 1, backgroundColor: colors.linha },
});
