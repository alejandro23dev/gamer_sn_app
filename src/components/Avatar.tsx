import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AvatarArt, avatarKey } from './avatars';
import { colors } from '@/lib/theme';

export const avatarColors = [
  '#6366f1', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea',
];

// No se suben fotos: cada jugador elige personaje y color de fondo
export const Avatar = memo(function Avatar({ icon, color, size = 48, online }: {
  icon: string;
  color: string;
  size?: number;
  online?: boolean;
}) {
  const dot = Math.max(10, size * 0.26);
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: color, overflow: 'hidden' }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {/* luz de fondo */}
          <Circle cx={50} cy={46} r={42} fill="#fff" opacity={0.16} />
          <AvatarArt name={avatarKey(icon)} />
        </Svg>
      </View>
      {online !== undefined && (
        <View
          style={{
            position: 'absolute', right: -2, bottom: -2, width: dot, height: dot,
            borderRadius: dot / 2, borderWidth: 2, borderColor: colors.night,
            backgroundColor: online ? colors.online : colors.muted,
          }}
        />
      )}
    </View>
  );
});
