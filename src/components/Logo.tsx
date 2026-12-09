// Logo de Nexo: una N de cuatro nodos conectados dentro de un hexágono.
// Los iconos de assets/ salen de este mismo dibujo (lienzo 200x200).
import { useId } from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

export const HEX = 'M100 12 L176.2 56 L176.2 144 L100 188 L23.8 144 L23.8 56 Z';
export const LETTER = 'M66 136 L66 66 L134 134 L134 64';
export const DIAGONAL = 'M66 66 L134 134';
/** Longitud del trazo de la N, para dibujarla poco a poco */
export const LETTER_LENGTH = 237;
export const NODES = [[66, 136], [66, 66], [134, 134], [134, 64]] as const;
export const LETTER_STROKE = { strokeWidth: 22, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

/**
 * Cada dibujo necesita sus propios ids: en web, si se repiten, apuntan a los de
 * otra pantalla oculta y el logo se ve a medias.
 */
export function useLogoId() {
  return useId().replace(/W/g, '');
}

export function LogoGradients({ uid }: { uid: string }) {
  return (
    <Defs>
      <LinearGradient id={`edge${uid}`} gradientUnits="userSpaceOnUse" x1="40" y1="170" x2="160" y2="30">
        <Stop offset="0" stopColor="#22d3ee" />
        <Stop offset="0.55" stopColor="#6366f1" />
        <Stop offset="1" stopColor="#c084fc" />
      </LinearGradient>
      <LinearGradient id={`letter${uid}`} gradientUnits="userSpaceOnUse" x1="60" y1="142" x2="140" y2="58">
        <Stop offset="0" stopColor="#22d3ee" />
        <Stop offset="0.5" stopColor="#6366f1" />
        <Stop offset="1" stopColor="#e879f9" />
      </LinearGradient>
      <LinearGradient id={`fill${uid}`} gradientUnits="userSpaceOnUse" x1="100" y1="12" x2="100" y2="188">
        <Stop offset="0" stopColor="#1b2050" />
        <Stop offset="1" stopColor="#0b0d24" />
      </LinearGradient>
      <RadialGradient id={`glow${uid}`} cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor="#6366f1" stopOpacity="0.55" />
        <Stop offset="1" stopColor="#6366f1" stopOpacity="0" />
      </RadialGradient>
    </Defs>
  );
}

export function LogoFrame({ uid }: { uid: string }) {
  return <Path d={HEX} fill={`url(#fill${uid})`} stroke={`url(#edge${uid})`} strokeWidth={7} strokeLinejoin="round" />;
}

export function Logo({ size }: { size: number }) {
  const uid = useLogoId();
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel="Logo de Nexo Gamer">
      <LogoGradients uid={uid} />
      <LogoFrame uid={uid} />
      <Circle cx={100} cy={100} r={74} fill={`url(#glow${uid})`} />
      <Path d={LETTER} stroke={`url(#letter${uid})`} {...LETTER_STROKE} />
      <Path d={DIAGONAL} stroke="#fff" strokeOpacity={0.22} {...LETTER_STROKE} />
      {NODES.map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={5.5} fill="#fff" />)}
    </Svg>
  );
}
