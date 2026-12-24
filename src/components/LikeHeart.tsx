// El corazón de Me gusta ya dado: por dentro corren los colores de la app, como si brillara
import { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useLogoId } from './Logo';
import { colors } from '@/lib/theme';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** El mismo dibujo que el corazón de lucide, que es el que se ve sin el Me gusta (lienzo de 24) */
const HEART = 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5';
const FUCHSIA = '#e879f9';
const SHINE = '#eef2ff';

/** Los colores se repiten cada LAP: al avanzar una vuelta entera, el dibujo es el mismo y no se nota el salto */
const LAP = 48;
const BAND = LAP + 24;
const TURN: [at: number, color: string][] = [
  [0, colors.accent], [10, colors.cyan], [17, colors.accent], [22, SHINE], [27, colors.violet], [36, FUCHSIA], [43, colors.violet],
];
const STOPS = [...TURN, ...TURN.map(([at, color]): [number, string] => [at + LAP, color])].filter(([at]) => at <= BAND);

export function LikeHeart({ size }: { size: number }) {
  const uid = useLogoId();
  const x = useSharedValue(-LAP);
  useEffect(() => {
    x.set(withRepeat(withTiming(0, { duration: 2800, easing: Easing.linear }), -1));
  }, [x]);
  const band = useAnimatedProps(() => ({ x: x.get() }));
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <ClipPath id={`heart${uid}`}><Path d={HEART} /></ClipPath>
        <LinearGradient id={`band${uid}`} x1="0" y1="0" x2="1" y2="0">
          {STOPS.map(([at, color]) => <Stop key={at} offset={at / BAND} stopColor={color} />)}
        </LinearGradient>
      </Defs>
      <G clipPath={`url(#heart${uid})`}>
        <AnimatedRect animatedProps={band} y={0} width={BAND} height={24} fill={`url(#band${uid})`} />
      </G>
      <Path d={HEART} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
