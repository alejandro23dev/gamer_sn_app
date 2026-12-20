// La portada de un juego: la ilustración de su género con su color y, en las tarjetas verticales, su nombre
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { GoldBorder } from './GoldBorder';
import { coverOf } from '@/lib/games';
import type { Game } from '@/lib/types';

export type GameLook = Pick<Game, 'title' | 'genre' | 'accent_color' | 'is_goty'>;

/** Que la palabra más larga quepa en una línea: partida por la mitad no se lee */
function titleSize(title: string, width: number) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  return Math.min(width * 0.14, (width - 16) / (longest * 0.84));
}

/** Ocupa todo su contenedor. Sin `width` es apaisado: solo la ilustración, sin el nombre */
export function GameArt({ game, width, radius = 16 }: { game: GameLook; width?: number; radius?: number }) {
  // el Juego del año lleva el marco dorado en sus tarjetas verticales
  const gold = !!game.is_goty && !!width;
  const art = (
    <View style={[StyleSheet.absoluteFill, { borderRadius: gold ? 0 : radius, overflow: 'hidden' }]}>
      <Image source={coverOf(game.genre)} style={StyleSheet.absoluteFill} contentFit="cover"
        contentPosition={{ left: '50%', top: '40%' }} accessible={false} />
      {/* el color distingue a los juegos que comparten ilustración, y oscurece el fondo del nombre */}
      <LinearGradient colors={[`${game.accent_color}00`, `${game.accent_color}66`, '#05060fe6']}
        locations={[0.35, 0.65, 1]} style={StyleSheet.absoluteFill} />
      {!!width && (
        <View className="flex-1 items-center justify-end p-2">
          <Text className="text-center font-black uppercase text-white" allowFontScaling={false} numberOfLines={4}
            style={{
              fontSize: titleSize(game.title, width), lineHeight: titleSize(game.title, width) * 1.2,
              textShadowColor: '#000000cc', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 },
            }}>
            {game.title}
          </Text>
        </View>
      )}
    </View>
  );
  return gold ? <GoldBorder radius={radius}>{art}</GoldBorder> : art;
}
