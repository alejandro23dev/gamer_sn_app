// Avisos breves de algo que ya se ha hecho (por ejemplo, eliminar una publicación): salen abajo, en el centro, con un sonido, y se van
// solos. No tapan nada ni reciben toques. Para preguntar o explicar algo está Dialog.tsx.
import { useVideoPlayer } from 'expo-video';
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { useTabSpace } from './FloatingTabBar';
import { Text } from './Text';
import { prepare } from '@/lib/chatSounds';

type Toast = { text: string; icon: LucideIcon };

const DELETED = require('../../assets/ui/eliminado.wav');
/** Lo que se queda a la vista */
const SHOWN = 2600;

let present: ((toast: Toast) => void) | null = null;

export const showToast = (toast: Toast) => present?.(toast);

/** Se monta una sola vez en la raíz */
export function ToastHost() {
  // por encima de la barra de pestañas; en las demás pantallas, a la misma altura
  const bottom = useTabSpace();
  // `id`: si llega otro mientras se ve uno, entra de nuevo
  const [current, setCurrent] = useState<(Toast & { id: number }) | null>(null);
  const player = useVideoPlayer(DELETED, prepare);

  useEffect(() => {
    let id = 0;
    present = (toast) => {
      setCurrent({ ...toast, id: ++id });
      AccessibilityInfo.announceForAccessibility(toast.text);
      try { player.replay(); } catch (e) { console.log('Sonido del aviso:', e); }
    };
    return () => {
      present = null;
    };
  }, [player]);

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setCurrent(null), SHOWN);
    return () => clearTimeout(timer);
  }, [current]);

  const Icon = current?.icon;
  return (
    // el contenedor está siempre: si se quitara con el aviso, no se vería cómo se va
    <View style={[styles.place, { bottom }]} pointerEvents="none">
      {current && Icon && (
        <Animated.View key={current.id} entering={FadeInDown.springify().damping(16).stiffness(190)} exiting={FadeOutDown.duration(220)}>
          <View className="max-w-full flex-row items-center gap-3 rounded-full border border-white/15 bg-panel py-2 pl-2 pr-5" style={styles.shadow}>
            <View className="h-9 w-9 items-center justify-center rounded-full bg-red-400/20">
              <Icon size={18} color="#f87171" />
            </View>
            <Text className="shrink text-[15px] font-bold text-white" numberOfLines={1}>{current.text}</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  shadow: { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.55)' },
});
