// Siluetas que se muestran mientras llega el contenido (conexión lenta o primera vez)
import { WifiOff } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { GAME_RATIO } from './GameArt';
import { Empty } from './ui';
import { useOnline } from '@/hooks/useNetwork';
import { CARD_RATIO } from '@/lib/theme';
import { tr } from '@/lib/i18n';

/** Bloque que "respira" */
export function Bone({ w = '100%', h, r = 10, style }: {
  w?: DimensionValue;
  h: DimensionValue;
  r?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useSharedValue(0.45);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 750 }), -1, true);
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: '#ffffff17' }, style, pulse]} />;
}

/** Sin conexión no tiene sentido fingir que se está cargando */
function Loader({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const online = useOnline();
  if (!online) return <Empty icon={WifiOff} text={tr('Sin conexión y todavía no hay datos guardados.')} />;
  return <View accessible accessibilityLabel={tr('Cargando')} style={style}>{children}</View>;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Listas de jugadores y conversaciones */
export function RowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <Loader>
      {range(count).map((i) => (
        <View key={i} className="mx-5 mb-2 flex-row items-center gap-3 rounded-2xl bg-white/5 p-3">
          <Bone w={48} h={48} r={24} />
          <View className="flex-1 gap-2">
            <Bone w={`${55 - (i % 3) * 8}%`} h={14} />
            <Bone w={`${75 - (i % 2) * 20}%`} h={10} />
          </View>
        </View>
      ))}
    </Loader>
  );
}

export function FriendsSkeleton() {
  return (
    <Loader style={{ flexDirection: 'row', gap: 30, paddingHorizontal: 20, overflow: 'hidden' }}>
      {range(5).map((i) => (
        <View key={i} className="w-16 items-center gap-2">
          <Bone w={56} h={56} r={28} />
          <Bone w={44} h={9} />
        </View>
      ))}
    </Loader>
  );
}

export function GridSkeleton({ columns, cell }: { columns: number; cell: number }) {
  return (
    <Loader style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20 }}>
      {range(columns * 4).map((i) => (
        <View key={i} style={{ width: cell, marginBottom: 4 }}>
          <Bone w={cell} h={cell * CARD_RATIO} r={14} />
          <Bone w="80%" h={10} style={{ marginTop: 8 }} />
        </View>
      ))}
    </Loader>
  );
}

/** Filas de juegos por categoría */
export function ShelvesSkeleton({ cell }: { cell: number }) {
  return (
    <Loader style={{ gap: 20, paddingTop: 20, paddingHorizontal: 20 }}>
      {range(3).map((row) => (
        <View key={row} style={{ gap: 12 }}>
          <Bone w={120} h={12} />
          <View style={{ flexDirection: 'row', gap: 10, overflow: 'hidden' }}>
            {range(6).map((i) => <Bone key={i} w={cell} h={cell * GAME_RATIO} r={8} style={{ flexShrink: 0 }} />)}
          </View>
        </View>
      ))}
    </Loader>
  );
}

export function RoomSkeleton() {
  return (
    <Loader>
      <Bone h={270} r={0} />
      <View className="-mt-16 flex-row items-end gap-4 px-5">
        <Bone w={100} h={100 * CARD_RATIO} r={16} />
        <View className="flex-1 gap-2 pb-1">
          <Bone w="80%" h={22} />
          <Bone w="50%" h={11} />
        </View>
      </View>
      <View className="gap-3 px-5 pt-4">
        <Bone h={12} />
        <Bone w="85%" h={12} />
        <Bone h={48} r={24} />
      </View>
    </Loader>
  );
}

export function PlayerSkeleton() {
  return (
    <Loader style={{ alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
      <Bone w={110} h={110} r={55} />
      <Bone w={160} h={28} />
      <Bone w={90} h={12} />
      <Bone w={110} h={30} r={15} />
      <Bone w="70%" h={12} />
      <Bone h={48} r={24} style={{ marginTop: 16 }} />
      <Bone h={48} r={24} />
    </Loader>
  );
}

export function ProfileSkeleton() {
  return (
    <Loader style={{ alignItems: 'center', gap: 12, paddingHorizontal: 20 }}>
      <Bone w={112} h={112} r={56} />
      <Bone w={140} h={24} />
      <Bone w={180} h={10} />
      <Bone h={44} r={22} style={{ marginTop: 10 }} />
      {range(4).map((i) => <Bone key={i} h={56} r={16} />)}
    </Loader>
  );
}

export function ChatSkeleton() {
  return (
    <Loader style={{ flex: 1, justifyContent: 'flex-end', gap: 8, padding: 16 }}>
      {[55, 40, 70, 35, 60, 45].map((width, i) => (
        <Bone key={i} w={`${width}%`} h={i % 3 === 2 ? 64 : 46} r={22}
          style={{ alignSelf: i % 3 === 1 || i === 5 ? 'flex-end' : 'flex-start' }} />
      ))}
    </Loader>
  );
}
