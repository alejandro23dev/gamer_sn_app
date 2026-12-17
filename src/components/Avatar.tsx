import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AvatarArt, avatarKey, isPremiumAvatar } from './avatars';
import { GlowRing } from './AvatarRing';
import { Headset } from './Headset';
import { isPro } from '@/lib/pro';

export const avatarColors = [
  '#6366f1', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea',
];

// No se suben fotos: cada jugador elige personaje y color de fondo
export const Avatar = memo(function Avatar({ icon, color, size = 48, online, player }: {
  icon: string;
  color: string;
  size?: number;
  online?: boolean;
  /** de quién es: le quita el avatar premium si ya no es PRO */
  player?: { pro_until?: string | null } | null;
}) {
  const pro = isPro(player);
  const shown = player && !pro && isPremiumAvatar(icon) ? 'robot' : icon;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, overflow: 'hidden' }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {/* luz de fondo */}
          <Circle cx={50} cy={46} r={42} fill="#fff" opacity={0.16} />
          <AvatarArt name={avatarKey(shown)} />
        </Svg>
      </View>
      {/* todos llevan el aro de luz (del color del avatar en línea, gris desconectado). En línea = auriculares
          puestos, del color del fondo del avatar, para todos (PRO o no); desconectado, sin auriculares */}
      <GlowRing size={size} online={!!online} color={color} />
      {online && <Headset size={size} color={color} />}
    </View>
  );
});
