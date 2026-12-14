// Caja para escribir en el chat, con el botón de enviar dentro
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Send } from 'lucide-react-native';
import { useState, type ComponentRef, type Ref } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';

import { Pressy } from './ui';
import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';

/** Caracteres, sin contar espacios, a partir de los cuales aparece el botón */
const MIN_CHARS = 2;
/** El mismo degradado del icono de la app, de abajo a la izquierda hacia arriba a la derecha */
const ICON_GRADIENT = ['#22d3ee', '#6366f1', '#e879f9'] as const;

export function MessageInput({ ref, value, onChangeText, onSend, editing }: {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** se está corrigiendo un mensaje: el botón guarda en vez de enviar */
  editing: boolean;
}) {
  // por puntos de código: un emoji cuenta como uno, no como dos
  const ready = [...value.replace(/\s/g, '')].length >= MIN_CHARS;
  const Icon = editing ? Check : Send;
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
        placeholder={tr('Escribe un mensaje')} placeholderTextColor={colors.muted}
        value={value} onChangeText={onChangeText} multiline maxLength={2000} />
      {ready && (
        <Animated.View entering={ZoomIn.springify().damping(14).stiffness(220)} exiting={ZoomOut.duration(160)}
          style={{ position: 'absolute', right: 0, bottom: 0 }}>
          <Pressy label={editing ? tr('Guardar cambios') : tr('Enviar')} onPress={onSend}>
            <LinearGradient colors={ICON_GRADIENT} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }}
              style={{ width: 48, height, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
              <Icon color="#fff" size={editing ? 23 : 21} />
            </LinearGradient>
          </Pressy>
        </Animated.View>
      )}
    </View>
  );
}
