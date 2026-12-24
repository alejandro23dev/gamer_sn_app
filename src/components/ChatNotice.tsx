// Aviso de normas del chat: se ve 10 segundos y se oculta 1 minuto, y así mientras se está en el chat
import { useFocusEffect } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';

import { Text } from './Text';
import { tr } from '@/lib/i18n';

const SHOWN_MS = 10_000;
const HIDDEN_MS = 60_000;

export function ChatNotice() {
  const [visible, setVisible] = useState(true);

  // Al entrar (o volver) al chat empieza visible; al salir se detiene el reloj
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      const show = (on: boolean) => {
        setVisible(on);
        timer = setTimeout(() => show(!on), on ? SHOWN_MS : HIDDEN_MS);
      };
      show(true);
      return () => clearTimeout(timer);
    }, []),
  );

  if (!visible) return null;
  return (
    <Animated.View entering={FadeInUp.duration(250)} exiting={FadeOutUp.duration(250)}
      className="mx-4 mb-1 flex-row items-center gap-2 rounded-2xl bg-amber-500/10 px-3 py-2">
      <ShieldCheck size={16} color="#fcd34d" />
      <View className="flex-1">
        <Text className="text-xs leading-4 text-amber-100">
          {tr('Sé respetuoso. Solo se envía texto: si recibes un archivo, no lo abras y reporta la cuenta.')}
        </Text>
      </View>
    </Animated.View>
  );
}
