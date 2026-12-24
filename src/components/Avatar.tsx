import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { AvatarArt, avatarKey, isPremiumAvatar } from './avatars';
import { AvatarRing } from './AvatarRing';
import { ProCrown } from './ProCrown';
import { isPro } from '@/lib/pro';

export const avatarColors = [
  '#6366f1', '#0891b2', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea',
];

/** La corona, en proporción al avatar pero sin quedar ilegible ni enorme */
const crownSize = (size: number) => Math.min(32, Math.max(14, Math.round(size * 0.45)));

// No se suben fotos: cada jugador elige personaje y color de fondo
export const Avatar = memo(function Avatar({ icon, color, size = 48, online, player, crown = 'right' }: {
  icon: string;
  color: string;
  size?: number;
  online?: boolean;
  /** de quién es: con PRO lleva la corona dorada; sin él, pierde el avatar premium */
  player?: { pro_until?: string | null } | null;
  /** dónde va la corona: a la izquierda si la esquina derecha ya tiene un botón; 'none', sin ella */
  crown?: 'left' | 'right' | 'none';
}) {
  const pro = isPro(player);
  const shown = player && !pro && isPremiumAvatar(icon) ? 'robot' : icon;
  const badge = crownSize(size);
  // centrada en el borde del círculo, abajo
  const corner = size * 0.146 - badge / 2;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, overflow: 'hidden' }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {/* luz de fondo */}
          <Circle cx={50} cy={46} r={42} fill="#fff" opacity={0.16} />
          <AvatarArt name={avatarKey(shown)} />
        </Svg>
      </View>
      <AvatarRing size={size} online={!!online} />
      {pro && crown !== 'none' && (
        <View style={{ position: 'absolute', bottom: corner, [crown]: corner, pointerEvents: 'none' }}>
          <ProCrown size={badge} border={badge < 18 ? 1.5 : 2} />
        </View>
      )}
    </View>
  );
});
