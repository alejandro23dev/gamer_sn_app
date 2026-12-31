// Un triángulo de "play" con una luz que recorre su borde: lo que se ve en el aviso de que se está publicando. Lo demás que carga lleva la
// misma luz por el borde de la pantalla (EdgeLoader.tsx)
import { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useLogoId } from './Logo';
import { colors } from '@/lib/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const PLAY = 'M85 65 Q85 59 90.5 62 L120 78.5 Q125 82 120 85.5 L90.5 102 Q85 105 85 99 Z';
/** Lo que mide su borde */
const EDGE = 127.6;
/** Lo que ocupa la luz, y la punta blanca que va delante */
const LIGHT = 52;
const TIP = 5;

export function PlayLoader({ size }: { size: number }) {
  const uid = useLogoId();
  // de EDGE a 0 es una vuelta entera: al repetirse no se nota el salto
  const offset = useSharedValue(EDGE);
  useEffect(() => {
    offset.set(withRepeat(withTiming(0, { duration: 1500, easing: Easing.linear }), -1));
  }, [offset]);
  const light = useAnimatedProps(() => ({ strokeDashoffset: offset.get() }));
  const tip = useAnimatedProps(() => ({ strokeDashoffset: offset.get() + EDGE - (LIGHT - TIP) }));
  const line = { d: PLAY, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const dash = [LIGHT, EDGE - LIGHT];

  return (
    <Svg width={size} height={size} viewBox="72 50 64 64">
      <Defs>
        <LinearGradient id={`edge${uid}`} gradientUnits="userSpaceOnUse" x1="85" y1="105" x2="123" y2="61">
          <Stop offset="0" stopColor={colors.cyan} />
          <Stop offset="0.5" stopColor={colors.accent} />
          <Stop offset="1" stopColor="#e879f9" />
        </LinearGradient>
      </Defs>
      <Path d={PLAY} fill={`url(#edge${uid})`} fillOpacity={0.14} />
      <Path {...line} stroke="#fff" strokeOpacity={0.1} strokeWidth={3} />
      {/* el resplandor, la luz y su punta */}
      <AnimatedPath {...line} animatedProps={light} stroke={`url(#edge${uid})`} strokeOpacity={0.28} strokeWidth={9} strokeDasharray={dash} />
      <AnimatedPath {...line} animatedProps={light} stroke={`url(#edge${uid})`} strokeWidth={3.6} strokeDasharray={dash} />
      <AnimatedPath {...line} animatedProps={tip} stroke="#fff" strokeWidth={3} strokeDasharray={[TIP, EDGE - TIP]} />
    </Svg>
  );
}
