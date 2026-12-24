// El aro que rodea a todos los avatares y dice si el jugador está en línea: verde y parpadeando despacio si lo está,
// gris y quieto si no. Es igual para todos (PRO o no).
import { memo, useEffect } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';

const RING = 2;
const OFFLINE_RING = '#9ca3af';
/** Lo que tarda en apagarse (y otro tanto en encenderse) y hasta dónde se apaga: nunca desaparece del todo */
const BLINK_MS = 1600;
const DIM = 0.35;

const ring = (size: number, color: string): ViewStyle => ({
  position: 'absolute', left: -RING, top: -RING, width: size + RING * 2, height: size + RING * 2,
  borderRadius: (size + RING * 2) / 2, borderWidth: RING, borderColor: color, pointerEvents: 'none',
  boxShadow: `0 0 ${Math.max(6, size * 0.12)}px 1px ${color}`,
});

function OnlineRing({ size }: { size: number }) {
  const light = useSharedValue(1);
  useEffect(() => {
    // va y vuelve con la misma curva suave: no hay saltos al cambiar de sentido
    light.set(withRepeat(withTiming(DIM, { duration: BLINK_MS, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [light]);
  const blink = useAnimatedStyle(() => ({ opacity: light.get() }));
  return <Animated.View accessibilityLabel={tr('En línea')} style={[ring(size, colors.online), blink]} />;
}

/** Va por DELANTE del avatar */
export const AvatarRing = memo(function AvatarRing({ size, online }: { size: number; online: boolean }) {
  return online ? <OnlineRing size={size} /> : <View style={ring(size, OFFLINE_RING)} />;
});
