// Logo de Players: una P con un botón de "play" en el hueco y los cuatro botones de un mando.
// Los iconos de assets/ salen de este mismo dibujo (lienzo 200x200).
import { useId } from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export const LETTER = 'M57 36 H105 C134 36 155 56 155 82 C155 108 134 128 105 128 H85 V156 Q85 164 77 164 H53 Q45 164 45 156 V48 Q45 36 57 36 Z';
export const PLAY = 'M85 65 Q85 59 90.5 62 L120 78.5 Q125 82 120 85.5 L90.5 102 Q85 105 85 99 Z';
/** Centro del triángulo, para animarlo sobre sí mismo */
export const PLAY_CENTER = { x: 98, y: 82 };
export const BUTTONS = [
  { x: 134, y: 136, color: '#34d399' },
  { x: 146, y: 148, color: '#e879f9' },
  { x: 134, y: 160, color: '#22d3ee' },
  { x: 122, y: 148, color: '#a855f7' },
];

/**
 * Cada dibujo necesita sus propios ids: en web, si se repiten, apuntan a los de
 * otra pantalla oculta y el logo se ve a medias.
 */
export function useLogoId() {
  return useId().replace(/\W/g, '');
}

/** La P con su sombra */
export function LogoLetter({ uid }: { uid: string }) {
  return (
    <>
      <Defs>
        <LinearGradient id={`letter${uid}`} gradientUnits="userSpaceOnUse" x1="45" y1="164" x2="155" y2="36">
          <Stop offset="0" stopColor="#22d3ee" />
          <Stop offset="0.5" stopColor="#6366f1" />
          <Stop offset="1" stopColor="#e879f9" />
        </LinearGradient>
      </Defs>
      <Path d={LETTER} fill="#2e1a6e" translateX={5} translateY={6} />
      <Path d={LETTER} fill={`url(#letter${uid})`} />
    </>
  );
}

export function Logo({ size }: { size: number }) {
  const uid = useLogoId();
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel="Logo de Players">
      <LogoLetter uid={uid} />
      <Path d={PLAY} fill="#fff" />
      {BUTTONS.map((b) => <Circle key={b.color} cx={b.x} cy={b.y} r={6} fill={b.color} />)}
    </Svg>
  );
}
