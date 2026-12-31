// Logo de Players: dos amigos abrazados que juntos forman un mando. Las cabezas son los jugadores; los cuerpos, los agarres. Uno lleva la cruceta y el otro,
// los botones, y encajan como dos piezas.
// Los iconos de assets/ salen de este mismo dibujo (lienzo 200x200). El anterior está en assets/old/.
import { useId } from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { tr } from '@/lib/i18n';

export type Side = 'left' | 'right';

/** El degradado va de `from` a `to`, de arriba abajo */
const FRIENDS = {
  left: {
    body: 'M70.1 83.3 C84.2 83.3 90.3 87.5 97.2 88.4 C116.3 93 117.2 109.7 99.1 112.8 C80.2 116.7 81.5 133.4 85.7 142.2 H81.5 C67.4 146.6 63.9 166.9 49 166.9 C34 166.9 29.6 150.2 34 125.5 C38.4 101.8 47.2 83.3 70.1 83.3 Z',
    head: 68.3,
    colors: ['#38e1f5', '#0ea5e9', '#4f46e5'],
    from: 47.2,
    to: 91.2,
  },
  right: {
    body: 'M129.9 83.3 C115.8 83.3 109.7 87.5 102.8 88.4 C124.2 93.8 123.3 113.2 100.4 117.2 C86.4 120.2 86.8 132.6 90.7 142.2 H118.5 C132.6 146.6 136.1 166.9 151 166.9 C166 166.9 170.4 150.2 166 125.5 C161.6 101.8 152.8 83.3 129.9 83.3 Z',
    head: 131.7,
    colors: ['#f5b0fb', '#d946ef', '#7c3aed'],
    from: 152.8,
    to: 108.8,
  },
} as const;
const HEAD_Y = 54.2;
const HEAD = 21.1;
/** La cruceta es un trazo */
const DPAD = 'M66.6 101.8 V124.6 M55.1 113.2 H78';
const BUTTONS = [[137.8, 102.2], [148.8, 113.2], [137.8, 124.2], [126.8, 113.2]];

/**
 * Cada dibujo necesita sus propios ids: en web, si se repiten, apuntan a los de
 * otra pantalla oculta y el logo se ve a medias.
 */
export function useLogoId() {
  return useId().replace(/\W/g, '');
}

/** Uno de los dos: en el arranque se mueven por separado */
export function LogoFriend({ side, uid }: { side: Side; uid: string }) {
  const { body, head, colors: [top, middle, bottom], from, to } = FRIENDS[side];
  const fill = `url(#${side}${uid})`;
  return (
    <>
      <Defs>
        <LinearGradient id={`${side}${uid}`} gradientUnits="userSpaceOnUse" x1={from} y1="48.1" x2={to} y2="166.9">
          <Stop offset="0" stopColor={top} />
          <Stop offset="0.5" stopColor={middle} />
          <Stop offset="1" stopColor={bottom} />
        </LinearGradient>
      </Defs>
      <Circle cx={head} cy={HEAD_Y} r={HEAD} fill={fill} />
      <Path d={body} fill={fill} />
      {side === 'left'
        ? <Path d={DPAD} stroke="#fff" strokeWidth={9.2} strokeLinecap="round" />
        : BUTTONS.map(([x, y]) => <Circle key={`${x},${y}`} cx={x} cy={y} r={5.5} fill="#fff" />)}
    </>
  );
}

/** El hueco que queda entre los dos cuerpos: el borde de uno, y de vuelta por el del otro */
const SEAM = 'M97.2 88.4 C116.3 93 117.2 109.7 99.1 112.8 C80.2 116.7 81.5 133.4 85.7 142.2 H90.7 C86.8 132.6 86.4 120.2 100.4 117.2 C123.3 113.2 124.2 93.8 102.8 88.4 Z';

/** Lo que los funde en una sola pieza: llena el hueco pasando del color de uno al del otro. Va detrás de los dos. Con `color`, de ese color */
export function LogoSeam({ uid, color }: { uid: string; color?: string }) {
  const fill = color ?? `url(#seam${uid})`;
  return (
    <>
      <Defs>
        <LinearGradient id={`seam${uid}`} gradientUnits="userSpaceOnUse" x1="84" y1="0" x2="118" y2="0">
          <Stop offset="0" stopColor="#3b82f0" />
          <Stop offset="0.5" stopColor="#7c6cf2" />
          <Stop offset="1" stopColor="#c04df0" />
        </LinearGradient>
      </Defs>
      {/* el trazo tapa la raya que dejaría el borde de cada uno */}
      <Path d={SEAM} fill={fill} stroke={fill} strokeWidth={1.8} strokeLinejoin="round" />
    </>
  );
}

export function Logo({ size }: { size: number }) {
  const uid = useLogoId();
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel={tr('Logo de Players')}>
      <LogoFriend side="left" uid={uid} />
      <LogoFriend side="right" uid={uid} />
    </Svg>
  );
}
