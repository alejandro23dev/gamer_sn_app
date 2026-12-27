// Logo de Players: una P que es a la vez un bocadillo de chat y la cabeza de un jugador, con casco. En la visera, los ojos son una cruceta y un "play".
// Los iconos de assets/ salen de este mismo dibujo (lienzo 200x200). El anterior está en assets/old/.
import { useId } from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { tr } from '@/lib/i18n';

const LETTER = 'M77.3 38.7 H109.3 C135.3 38.7 154.6 58 154.6 84.1 C154.6 110.1 135.3 129.4 109.3 129.4 H84.1 L53.8 154.6 C47.1 159.7 40.4 156.3 40.4 147.9 V75.7 C40.4 55.5 57.2 38.7 77.3 38.7 Z';
const VISOR = 'M82.4 58 H114.3 C129.4 58 140.3 68.9 140.3 84.1 C140.3 99.2 129.4 110.1 114.3 110.1 H82.4 C67.3 110.1 56.3 99.2 56.3 84.1 C56.3 68.9 67.3 58 82.4 58 Z';
/** El reflejo de la visera y la cruceta: son trazos */
const SHINE = 'M89.1 64.3 H105.9';
const DPAD = 'M79 73.6 V96.2 M67.7 84.9 H90.4';
export const PLAY = 'M108.8 75.2 Q108.8 69.8 113.9 72.5 L129.4 81.4 Q134.5 84.9 129.4 88.4 L113.9 97.3 Q108.8 100 108.8 94.6 Z';
/** Centro del triángulo, para animarlo sobre sí mismo */
export const PLAY_CENTER = { x: 117, y: 84.9 };

/**
 * Cada dibujo necesita sus propios ids: en web, si se repiten, apuntan a los de
 * otra pantalla oculta y el logo se ve a medias.
 */
export function useLogoId() {
  return useId().replace(/\W/g, '');
}

/** Todo menos el "play", que en el arranque se anima aparte */
export function LogoLetter({ uid }: { uid: string }) {
  return (
    <>
      <Defs>
        <LinearGradient id={`letter${uid}`} gradientUnits="userSpaceOnUse" x1="40" y1="156" x2="155" y2="39">
          <Stop offset="0" stopColor="#22d3ee" />
          <Stop offset="0.5" stopColor="#6366f1" />
          <Stop offset="1" stopColor="#e879f9" />
        </LinearGradient>
      </Defs>
      <Path d={LETTER} fill="#2e1a6e" translateX={5} translateY={6} />
      <Path d={LETTER} fill={`url(#letter${uid})`} />
      <Path d={VISOR} fill="#0b0a28" />
      <Path d={SHINE} stroke="#fff" strokeOpacity={0.35} strokeWidth={3.5} strokeLinecap="round" />
      <Path d={DPAD} stroke="#67e8f9" strokeWidth={9.5} strokeLinecap="round" />
    </>
  );
}

export function Logo({ size }: { size: number }) {
  const uid = useLogoId();
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" accessibilityLabel={tr('Logo de Players')}>
      <LogoLetter uid={uid} />
      <Path d={PLAY} fill="#fff" />
    </Svg>
  );
}
