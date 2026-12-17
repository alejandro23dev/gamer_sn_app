// El aro de luz que rodea a todos los avatares: del color de fondo del avatar en línea, gris desconectado.
import { memo } from 'react';
import { View } from 'react-native';

const RING = 2;
export const OFFLINE_RING = '#9ca3af';

/** Aro redondo con resplandor. Va por DELANTE del avatar. `color`: el del fondo del avatar, para cuando está en línea */
export const GlowRing = memo(function GlowRing({ size, online, color: avatarColor }: { size: number; online: boolean; color: string }) {
  const color = online ? avatarColor : OFFLINE_RING;
  return (
    <View style={{
      position: 'absolute', left: -RING, top: -RING, width: size + RING * 2, height: size + RING * 2,
      borderRadius: (size + RING * 2) / 2, borderWidth: RING, borderColor: color, pointerEvents: 'none',
      boxShadow: `0 0 ${Math.max(6, size * 0.12)}px 1px ${color}`,
    }} />
  );
});
