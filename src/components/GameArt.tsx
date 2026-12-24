// La tarjeta de un juego: sus colores, su nombre dentro y un resplandor de su color
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { GameColors } from './GameColors';
import { GoldBorder } from './GoldBorder';
import { Text } from './Text';
import { cardShadow } from '@/lib/theme';
import type { Game } from '@/lib/types';

export type GameLook = Pick<Game, 'title' | 'accent_color' | 'is_goty'>;

/** Alto de la tarjeta respecto a su ancho */
export const GAME_RATIO = 1.3;

const ROOM = 0.84; // lo que puede ocupar el nombre, respecto al ancho
const LEADING = 1.06;
const TALLEST = 0.56; // lo más alto que puede ser el nombre entero

/** Ancho aproximado de una línea respecto al tamaño de su letra, en Outfit negra y mayúsculas */
const lineWidth = (line: string) => [...line.toUpperCase()].reduce(
  (sum, c) => sum + (/[I1.,:;'’!| ]/.test(c) ? 0.36 : /[2-9BCEFJLPRSTZ-]/.test(c) ? 0.67 : c === 'W' ? 1.02 : c === 'M' ? 0.87 : 0.78), 0);

/** Todas las formas de repartir las palabras en líneas */
function splits(words: string[], max = 4): string[][] {
  const all = [[words.join(' ')]];
  if (max > 1) {
    for (let i = 1; i < words.length; i++) {
      for (const rest of splits(words.slice(i), max - 1)) all.push([words.slice(0, i).join(' '), ...rest]);
    }
  }
  return all;
}

/**
 * El nombre como un rótulo de póster. Elige el reparto que deja la letra más grande (otra línea más solo compensa si
 * crece de verdad, y más aún si deja sola una palabra como «of» o «5») y luego ensancha las líneas cortas, para que todas llenen la carátula
 */
function fitTitle(title: string) {
  let best = { lines: [title], size: 0 };
  for (const lines of splits(title.trim().split(/\s+/)).sort((a, b) => a.length - b.length)) {
    const size = Math.min(0.17, ROOM / Math.max(...lines.map(lineWidth)));
    const gain = lines.length <= best.lines.length ? 1 : lines.some((line) => line.length < 3) ? 1.35 : 1.12;
    if (size > best.size * gain) best = { lines, size };
  }
  const sizes = best.lines.map((line) => Math.min(0.2, best.size * 1.45, ROOM / lineWidth(line)));
  const shrink = Math.min(1, TALLEST / sizes.reduce((sum, size) => sum + size * LEADING, 0));
  return best.lines.map((line, i) => ({ line, size: sizes[i] * shrink }));
}

/** El color del juego oscurecido: con cualquier color de juego el nombre en blanco se lee igual */
function solid(accent: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt((/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#6366f1').slice(i, i + 2), 16));
  const mix = (c: number, dark: number) => Math.round(c * 0.5 + dark * 0.5).toString(16).padStart(2, '0');
  return `#${mix(r, 5)}${mix(g, 6)}${mix(b, 15)}`;
}

/** `flat`: un solo color liso, sin degradados ni resplandor (la lista de Juegos) */
export function GameCard({ game, width, flat }: { game: GameLook; width: number; flat?: boolean }) {
  const height = width * GAME_RATIO;
  const radius = width * 0.1;
  const title = fitTitle(game.title);
  const card = (
    <View style={[StyleSheet.absoluteFill, { borderRadius: game.is_goty ? 0 : radius, overflow: 'hidden' }]}>
      {flat ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: solid(game.accent_color) }]} />
      ) : (
        <>
          <GameColors title={game.title} accent={game.accent_color} />
          {/* oscurece la parte de abajo, para que el nombre se lea con cualquier color */}
          <LinearGradient colors={['#05060f00', '#05060f80', '#05060fcc']} locations={[0.35, 0.75, 1]} style={StyleSheet.absoluteFill} />
        </>
      )}
      <View className="flex-1 items-center justify-end" style={{ paddingBottom: width * 0.08 }}>
        {title.map(({ line, size }, i) => (
          <Text key={i} className="text-center font-black uppercase text-white" allowFontScaling={false} numberOfLines={1}
            style={{
              fontSize: size * width, lineHeight: size * width * LEADING,
              textShadowColor: '#000000d9', textShadowRadius: 5, textShadowOffset: { width: 0, height: 2 },
            }}>
            {line}
          </Text>
        ))}
        <View style={{ width: width * 0.2, height: width * 0.018, marginTop: width * 0.035, borderRadius: 9, backgroundColor: game.accent_color }} />
      </View>
      <View style={[StyleSheet.absoluteFill, { borderRadius: game.is_goty ? 0 : radius, borderWidth: 1, borderColor: '#ffffff40' }]} />
    </View>
  );
  return (
    <View style={{ width, height, borderRadius: radius, boxShadow: flat ? undefined : cardShadow(game.accent_color) }}>
      {game.is_goty ? <GoldBorder radius={radius}>{card}</GoldBorder> : card}
    </View>
  );
}

/** Fondo apaisado con los colores del juego. Ocupa todo su contenedor; con `box` lleva su tarjeta en el centro, de ese ancho */
export function GameBanner({ game, box, radius = 16 }: { game: GameLook; box?: number; radius?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }]}>
      <GameColors title={game.title} accent={game.accent_color} />
      {!!box && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#05060f80' }]} />}
      {!!box && <GameCard game={game} width={box} />}
    </View>
  );
}
