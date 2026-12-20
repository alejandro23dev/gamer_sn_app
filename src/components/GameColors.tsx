// El fondo de las tarjetas de los juegos: solo colores, sin dibujos. Salen del color del juego y de su nombre, así que
// cada uno tiene siempre el suyo y dos juegos del mismo color no quedan iguales
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet } from 'react-native';

import { colors } from '@/lib/theme';

type Palette = { glow: string; fade: string; light: string; mid: string; dark: string; deep: string };

/** Números que parecen al azar, pero siempre los mismos para el mismo texto */
function seeded(text: string) {
  let state = [...text].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619), 2166136261) >>> 0;
  return (min: number, max: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return min + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min);
  };
}

/** Del color del juego salen cinco tonos; las luces giran hacia otro color, para que no quede todo del mismo */
function palette(accent: string, angle: number): Palette {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt((/^#[0-9a-f]{6}$/i.test(accent) ? accent : colors.accent).slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const hue = !d ? 220 : 60 * (max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d);
  const s = d < 0.25 ? 40 : 85; // los grises, con algo de color
  // los dorados y naranjas van siempre hacia el rojo: hacia el verde se ensucian
  const warm = hue >= 12 && hue <= 75;
  const turn = warm ? -Math.abs(angle) * 0.6 : angle;
  const shade = warm ? turn : -turn;
  const tone = (shift: number, sat: number, light: number, alpha = 1) =>
    `hsla(${Math.round(hue + shift + 720) % 360}, ${sat}%, ${light}%, ${alpha})`;
  return {
    glow: tone(warm ? 0 : turn, s + 10, 84), fade: tone(warm ? 0 : turn, s + 10, 84, 0), light: tone(turn * 0.8, s, 62), mid: tone(0, s, 46),
    dark: tone(shade * 0.6, s - 15, 24), deep: tone(shade, s - 20, 8),
  };
}

/** Ocupa todo su contenedor */
export const GameColors = memo(function GameColors({ title, accent }: { title: string; accent: string }) {
  const random = seeded(title);
  const c = palette(accent, random(0, 1) > 0.5 ? random(28, 50) : -random(28, 50));
  const [x, y] = [random(0, 1), random(0, 0.3)];
  return (
    <>
      <LinearGradient colors={[c.light, c.mid, c.dark]} locations={[0, 0.5, 1]}
        start={{ x, y }} end={{ x: 1 - x, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* una luz suave en una esquina de arriba */}
      <LinearGradient colors={[c.glow, c.fade]} locations={[0, 0.55]}
        start={{ x, y: 0 }} end={{ x: 1 - x, y: 0.75 }} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} />
    </>
  );
});
