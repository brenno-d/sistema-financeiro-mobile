import React, { useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import { formatarData } from '../src/financeiro/formatar';
import {
  calendarDateValue,
  displayMoney,
  localCalendarDate,
  maskMoney,
  parseFormDate,
} from '../src/formularios/valores';
import { Button, Icon } from './Controles';
import { colors, ui } from '../src/styles/estilos';

const dataMinima = localCalendarDate('2000-01-01');
const dataMaxima = localCalendarDate('2100-12-31');

export function MoneyField({ label, value, onChange }) {
  return (
    <View>
      <Text style={ui.label}>{label}</Text>
      <View style={[ui.input, ui.row]}>
        <Text style={styles.currency}>R$</Text>
        <TextInput
          accessibilityLabel={label + ' em reais'}
          keyboardType="number-pad"
          placeholder="0,00"
          placeholderTextColor={colors.muted}
          value={displayMoney(value)}
          onChangeText={(text) => onChange(maskMoney(text, value))}
          style={[ui.text, ui.grow, styles.moneyInput]}
        />
      </View>
    </View>
  );
}

export function DateField({
  label,
  value,
  today,
  onChange,
  open,
  onOpen,
  onClose,
}) {
  const [dataProvisoria, setDataProvisoria] = useState(null);
  const dataSelecionada = parseFormDate(value);
  const dataExibida = dataSelecionada ? formatarData(dataSelecionada) : 'Selecionar data';

  function abrirCalendario() {
    Keyboard.dismiss();
    const dataInicial = localCalendarDate(dataSelecionada ?? today);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        mode: 'date',
        display: 'calendar',
        value: dataInicial,
        minimumDate: dataMinima,
        maximumDate: dataMaxima,
        positiveButton: { label: 'Confirmar' },
        negativeButton: { label: 'Cancelar' },
        onChange: (event, date) => {
          if (event.type === 'set' && date) onChange(calendarDateValue(date));
        },
      });
    } else if (open) {
      onClose();
    } else {
      setDataProvisoria(dataInicial);
      onOpen();
    }
  }

  return (
    <View>
      <Text style={ui.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', ' + dataExibida}
        accessibilityState={{ expanded: open }}
        onPress={abrirCalendario}
        style={[ui.input, ui.row]}>
        <Icon name="calendar-month-outline" />
        <Text style={[ui.grow, dataSelecionada ? styles.dateValue : ui.muted]}>
          {dataExibida}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} />
      </Pressable>
      {open && dataProvisoria && (
        <View style={[ui.card, styles.calendar]}>
          <DateTimePicker
            mode="date"
            value={dataProvisoria}
            minimumDate={dataMinima}
            maximumDate={dataMaxima}
            display="inline"
            accentColor={colors.primary}
            onChange={(event, date) => {
              if (event.type === 'set' && date) setDataProvisoria(date);
            }}
            style={styles.picker}
          />
          <View style={[ui.wrap, styles.calendarActions]}>
            <Button label="Cancelar" secondary onPress={onClose} />
            <Button
              label="Confirmar"
              onPress={() => {
                onChange(calendarDateValue(dataProvisoria));
                onClose();
              }}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  currency: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  moneyInput: {
    minHeight: 46,
    paddingHorizontal: 0,
    paddingVertical: 7,
    fontVariant: ['tabular-nums'],
  },
  dateValue: { color: colors.preto, fontSize: 15, fontVariant: ['tabular-nums'] },
  calendar: { marginTop: 6, padding: 8 },
  picker: { alignSelf: 'stretch' },
  calendarActions: { justifyContent: 'flex-end', paddingHorizontal: 4 },
});
