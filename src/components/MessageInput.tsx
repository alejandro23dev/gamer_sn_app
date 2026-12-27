// Caja para escribir en el chat, con el botón de enviar dentro
import { LinearGradient } from 'expo-linear-gradient';
import { Check, SendHorizontal } from 'lucide-react-native';
import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, View } from 'react-native';

import { TextInput } from './Text';
import { tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';

export const MAX_MESSAGE = 2000;
/** Caracteres, sin contar espacios, a partir de los cuales aparece el botón */
const MIN_CHARS = 2;
/** Cuánto se inclina hacia arriba la flecha de enviar */
const SEND_TILT = '-25deg';
/** El mismo degradado del icono de la app, de abajo a la izquierda hacia arriba a la derecha */
const ICON_GRADIENT = ['#22d3ee', '#6366f1', '#e879f9'] as const;

export function MessageInput({ ref, value, onChangeText, onSend, onCaret, editing, placeholder }: {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** dónde está el cursor (useMentions.ts) */
  onCaret?: (caret: number) => void;
  /** se está corrigiendo un mensaje: el botón guarda en vez de enviar */
  editing: boolean;
  /** por defecto, «Escribe un mensaje» */
  placeholder?: string;
}) {
  // por puntos de código: un emoji cuenta como uno, no como dos
  const ready = [...value.replace(/\s/g, '')].length >= MIN_CHARS;
  // el botón mide lo mismo que la caja, también cuando crece con varias líneas
  const [height, setHeight] = useState(48);

  return (
    <View className="flex-1 rounded-3xl bg-white/10" onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <TextInput
        ref={ref}
        // el hueco de la derecha está siempre: así el texto no salta al aparecer el botón
        style={{
          minHeight: 48, maxHeight: 130, color: '#fff', fontSize: 18,
          paddingTop: 12, paddingBottom: 12, paddingLeft: 16, paddingRight: 56, includeFontPadding: false,
          textAlign: 'left', textAlignVertical: 'center',
        }}
        placeholder={placeholder ?? tr('Escribe un mensaje')} placeholderTextColor={colors.muted}
        value={value} onChangeText={onChangeText} multiline maxLength={MAX_MESSAGE}
        onSelectionChange={onCaret && ((e) => onCaret(e.nativeEvent.selection.end))} />
      {/* aparece y desaparece sin animación */}
      {ready && (
        <Pressable accessibilityRole="button" accessibilityLabel={editing ? tr('Guardar cambios') : tr('Enviar')}
          onPress={() => { tap(); onSend(); }} style={{ position: 'absolute', right: 0, bottom: 0 }}>
          <LinearGradient colors={ICON_GRADIENT} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }}
            style={{ width: 48, height, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
            {editing ? (
              <Check color="#fff" size={23} />
            ) : (
              // la flecha apunta a la derecha, algo inclinada hacia arriba
              <View style={{ transform: [{ rotate: SEND_TILT }] }}>
                <SendHorizontal color="#fff" size={23} />
              </View>
            )}
          </LinearGradient>
        </Pressable>
      )}
    </View>
  );
}
