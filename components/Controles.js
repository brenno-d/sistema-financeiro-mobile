import React, { useState } from 'react';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import bankLogos from '../assets/bancosLogos';
import { nomeDoMes, mudarMes, normalizarTexto, emReais } from '../src/financeiro/formatar';
import { colors, ui } from '../src/styles/estilos';

export function Icon({ name, size = 22, color = colors.primary }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

export function BankLogo({ code, label = '', size = 28 }) {
  const logo = /^\d{8}$/.test(code) ? bankLogos[code] : null;
  const initials = code === 'sem-banco' ? '' : label.trim().slice(0, 2).toUpperCase();
  let marca = <Icon name="bank-outline" size={size > 28 ? 22 : 17} />;
  if (logo) marca = <Image source={logo} style={styles.bankAsset} resizeMode="contain" fadeDuration={0} />;
  else if (initials) marca = <Text style={[styles.bankInitials, { fontSize: size > 28 ? 15 : 12 }]}>{initials}</Text>;

  return <View accessible={false} importantForAccessibility="no-hide-descendants"
    style={[styles.bankMark, { width: size, height: size, borderRadius: size > 28 ? 8 : 5 }, logo && styles.bankImage]}>
    {marca}
  </View>;
}

export function IconButton({ name, label, onPress, disabled }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.iconButton, (disabled || pressed) && styles.dim]}>
      <Icon name={name} />
    </Pressable>
  );
}

export function Button({ label, onPress, secondary, danger, disabled, busy }) {
  const indisponivel = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: indisponivel, busy: Boolean(busy) }}
      disabled={indisponivel} onPress={onPress}
      style={({ pressed }) => [styles.button, secondary && styles.secondary, danger && styles.danger, (indisponivel || pressed) && styles.dim]}>
      {busy && <ActivityIndicator color={colors.primary} />}
      <Text style={[styles.buttonText, secondary && { color: colors.primary }, danger && { color: colors.vermelho }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, ...props }) {
  return <View><Text style={ui.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted}
      style={ui.input} value={value ?? ''} onChangeText={onChangeText} {...props} />
  </View>;
}

export function Select({ label, options, value, onChange, renderIcon }) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const termo = normalizarTexto(busca.trim());
  const opcoesFiltradas = options.filter(opcao => normalizarTexto(opcao.label).includes(termo));
  const opcaoSelecionada = options.find(opcao => opcao.value === value);
  const textoSelecionado = opcaoSelecionada?.label ?? 'Selecione';
  function alternarLista() {
    setBusca('');
    setAberto(!aberto);
  }
  return (
    <View>
      <Text style={ui.label}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + (textoSelecionado)}
        accessibilityState={{ expanded: aberto }} onPress={alternarLista} style={[ui.input, ui.between, styles.selectTrigger]}>
        {opcaoSelecionada && renderIcon?.(opcaoSelecionada)}
        <Text style={[ui.text, ui.grow]}>{textoSelecionado}</Text>
        <Icon name={aberto ? 'chevron-up' : 'chevron-down'} />
      </Pressable>
      {aberto && <View style={styles.selectList}>
        {options.length > 8 && <TextInput accessibilityLabel={'Buscar ' + label.toLowerCase()} style={ui.input}
          placeholder="Buscar" placeholderTextColor={colors.muted} value={busca} onChangeText={setBusca} />}
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 192 }}>
          {!opcoesFiltradas.length && <Text style={styles.option}>Nenhuma opção disponível.</Text>}
          {opcoesFiltradas.slice(0, 40).map(option => (
            <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: value === option.value }}
              onPress={() => { onChange(option.value); setAberto(false); }}
              style={[styles.option, renderIcon && ui.row, value === option.value && styles.secondary]}>
              {renderIcon?.(option)}
              <Text style={[ui.text, renderIcon && ui.grow]}>{option.label}</Text>
            </Pressable>
          ))}
          {opcoesFiltradas.length > 40 && <Text style={[ui.muted, styles.option]}>Use a busca para ver mais opções.</Text>}
        </ScrollView>
      </View>}
    </View>
  );
}

export function Chips({ options, value, onChange }) {
  return <View style={ui.wrap}>
    {options.map(option => (
      <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: option.value === value }}
        onPress={() => onChange(option.value)} style={[styles.chip, option.value === value && styles.secondary]}>
        <Text style={styles.chipText}>{option.label}</Text>
      </Pressable>
    ))}
  </View>;
}

export function Badge({ children, tone = 'amber' }) {
  const fundo = { red: styles.badgeRed, green: styles.secondary }[tone] ?? styles.badgeAmber;
  const texto = { red: ui.saida, amber: { color: colors.amarelo } }[tone];
  return <View style={[styles.badge, fundo]}>
    <Text style={[styles.chipText, texto]}>{children}</Text>
  </View>;
}

export function MonthControl({ month, onChange }) {
  return <View style={ui.between}>
    <IconButton name="chevron-left" label="Mês anterior" disabled={month <= '2000-01'} onPress={() => onChange(mudarMes(month, -1))} />
    <Text accessibilityLiveRegion="polite" style={[ui.text, { fontWeight: '700', textTransform: 'capitalize' }]}>{nomeDoMes(month)}</Text>
    <IconButton name="chevron-right" label="Próximo mês" disabled={month >= '2100-12'} onPress={() => onChange(mudarMes(month, 1))} />
  </View>;
}

export function Section({ title, action, children }) {
  return <View style={ui.card}>
    <View style={ui.between}><Text accessibilityRole="header" style={[ui.subtitle, ui.grow]}>{title}</Text>{action}</View>
    {children}
  </View>;
}

export function Bar({ ratio, tone }) {
  return <View style={styles.track}><View style={[styles.fill, {
    width: Math.min(100, Math.max(0, ratio * 100)) + '%',
    backgroundColor: tone === 'red' ? colors.vermelho : colors.primary,
  }]} /></View>;
}

export function AmountBar({ label, value, max, tone }) {
  return <View style={{ gap: 4 }}>
    <View style={ui.between}><Text style={ui.muted}>{label}</Text><Text style={ui.text}>{emReais(value)}</Text></View>
    <Bar ratio={max ? value / max : 0} tone={tone} />
  </View>;
}

const styles = StyleSheet.create({
  bankMark: { alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden', backgroundColor: '#e9eee4' },
  bankImage: { backgroundColor: colors.card },
  bankAsset: { width: '100%', height: '100%' },
  bankInitials: { color: '#526347', fontWeight: '600' },
  selectTrigger: { paddingVertical: 6 },
  button: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.verdeClaro, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  iconButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.verdeClaro, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 14, fontWeight: '700', color: colors.preto, textAlign: 'center' },
  secondary: { backgroundColor: colors.verdeClarinho },
  danger: { backgroundColor: colors.vermelhoClaro },
  dim: { opacity: 0.55 },
  selectList: { padding: 5, borderWidth: 1, borderColor: colors.linha, borderRadius: 10, marginTop: 4, backgroundColor: colors.card },
  option: { padding: 10, borderRadius: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.linha, backgroundColor: colors.card },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  badge: { alignSelf: 'flex-start', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  badgeAmber: { backgroundColor: colors.amareloClaro },
  badgeRed: { backgroundColor: colors.vermelhoClaro },
  track: { height: 7, backgroundColor: colors.background, borderRadius: 6, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 6 },
});
