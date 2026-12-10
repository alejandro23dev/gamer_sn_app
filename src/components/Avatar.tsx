import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { AvatarArt, avatarKey } from './avatars';
import { colors } from '@/lib/theme';

export const avatarColors = [
  '#6366f1', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea',
];

const WAVE_MS = 1800;
const RING = 2; // separación y grosor del borde verde

/** Una onda: nace en el borde del avatar, crece y se desvanece */
function Wave({ side, radius, grow, delay }: { side: number; radius: number; grow: number; delay: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(delay,
      withRepeat(withTiming(1, { duration: WAVE_MS, easing: Easing.out(Easing.quad) }), -1));
  }, [delay, progress]);
  const wave = useAnimatedStyle(() => ({
    opacity: 0.8 * (1 - progress.value),
    transform: [{ scale: 1 + grow * progress.value }],
  }));
  return (
    <Animated.View
      style={[{
        position: 'absolute', left: -RING, top: -RING, width: side, height: side,
        borderRadius: radius, borderWidth: RING, borderColor: colors.online,
      }, wave]}
    />
  );
}

/** En línea: borde verde del que salen ondas (solo el borde si el teléfono tiene reducido el movimiento) */
function OnlineWaves({ size }: { size: number }) {
  const still = useReducedMotion();
  const side = size + RING * 2;
  const radius = size * 0.3 + RING;
  const spread = Math.min(12, Math.max(6, size * 0.14)); // cuánto se alejan del borde
  const grow = (spread * 2) / side;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
      <View
        style={{
          position: 'absolute', left: -RING, top: -RING, width: side, height: side,
          borderRadius: radius, borderWidth: RING, borderColor: colors.online,
        }}
      />
      {!still && [0, WAVE_MS / 2].map((delay) => (
        <Wave key={delay} side={side} radius={radius} grow={grow} delay={delay} />
      ))}
    </View>
  );
}

// No se suben fotos: cada jugador elige personaje y color de fondo
export const Avatar = memo(function Avatar({ icon, color, size = 48, online }: {
  icon: string;
  color: string;
  size?: number;
  online?: boolean;
}) {
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: color, overflow: 'hidden' }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {/* luz de fondo */}
          <Circle cx={50} cy={46} r={42} fill="#fff" opacity={0.16} />
          <AvatarArt name={avatarKey(icon)} />
        </Svg>
      </View>
      {online && <OnlineWaves size={size} />}
    </View>
  );
});
