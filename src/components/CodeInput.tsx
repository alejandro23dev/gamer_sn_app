// Código de 6 dígitos en 6 casillas, una cifra en cada una. Al escribir se pasa a la
// siguiente y al borrar en una vacía se vuelve a la anterior.
import { useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';

import { TextInput } from './Text';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

const LENGTH = 6;

export function CodeInput({ value, onChange, onSubmit }: {
  /** las casillas vacías intermedias van como espacios */
  value: string;
  onChange: (code: string) => void;
  onSubmit?: () => void;
}) {
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [focused, setFocused] = useState<number | null>(null);
  const digits = Array.from({ length: LENGTH }, (_, i) => value[i]?.trim() ?? '');

  const focus = (index: number) => inputs.current[Math.max(0, Math.min(index, LENGTH - 1))]?.focus();
  const emit = (next: string[]) => onChange(next.map((d) => d || ' ').join('').trimEnd());

  function type(index: number, text: string) {
    let typed = text.replace(/\D/g, '');
    if (text && !typed) return;
    // la casilla ya tenía una cifra y se escribió otra: vale la nueva
    if (typed.length === 2 && digits[index]) typed = typed.replace(digits[index], '');
    const next = [...digits];
    if (!typed) {
      next[index] = '';
    } else {
      // un código pegado o autocompletado se reparte entre las casillas
      const start = typed.length >= LENGTH ? 0 : index;
      [...typed.slice(0, LENGTH - start)].forEach((d, i) => (next[start + i] = d));
      focus(start + typed.length);
    }
    emit(next);
  }

  function erase(index: number) {
    if (digits[index] || index === 0) return;
    const next = [...digits];
    next[index - 1] = '';
    emit(next);
    focus(index - 1);
  }

  return (
    <View className="flex-row gap-2">
      {digits.map((digit, i) => (
        <TextInput
          key={i}
          ref={(input) => {
            inputs.current[i] = input;
          }}
          className={`h-14 flex-1 rounded-2xl border bg-white/5 ${focused === i ? 'border-cyan-400' : 'border-white/10'}`}
          style={{
            minWidth: 0, color: '#fff', fontSize: 24, textAlign: 'center', textAlignVertical: 'center',
            paddingVertical: 0, paddingHorizontal: 0, includeFontPadding: false,
          }}
          accessibilityLabel={tr('Cifra {i} de {n} del código', { i: i + 1, n: LENGTH })}
          value={digit}
          // la primera admite el código entero para poder pegarlo; solo se ve una cifra
          maxLength={i === 0 ? LENGTH : 2}
          keyboardType="number-pad"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          textContentType={i === 0 ? 'oneTimeCode' : 'none'}
          autoFocus={i === 0}
          selectTextOnFocus
          selectionColor={colors.cyan}
          onChangeText={(text) => type(i, text)}
          onKeyPress={(e) => e.nativeEvent.key === 'Backspace' && erase(i)}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(i)}
          onBlur={() => setFocused((current) => (current === i ? null : current))}
        />
      ))}
    </View>
  );
}
