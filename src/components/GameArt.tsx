import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GoldBorder } from './GoldBorder';
import { Bone } from './Skeleton';
import { coverSource } from '@/lib/covers';
import type { Game } from '@/lib/types';

/** Portada del juego; si no hay imagen o falla, dibuja una con su color */
export function GameArt({ game, wide, radius = 16 }: { game: Game; wide?: boolean; radius?: number }) {
  const url = wide ? game.banner_url : game.cover_url;
  // se decide una vez por imagen: si se descarga mientras se ve, no parpadea
  const uri = useMemo(() => coverSource(url), [url]);
  const onDevice = !!uri?.startsWith('file:');
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  // el Juego del año lleva el marco dorado en sus portadas verticales (no en las imágenes apaisadas)
  const gold = !!game.is_goty && !wide;
  const art = (
    <View style={[StyleSheet.absoluteFill, { borderRadius: gold ? 0 : radius, overflow: 'hidden' }]}>
      <LinearGradient colors={[game.accent_color, '#0d1030']} style={StyleSheet.absoluteFill} />
      {uri && failed !== uri ? (
        <>
          {/* mientras baja la imagen (conexión lenta) */}
          {!onDevice && loaded !== uri && <Bone h="100%" r={0} />}
          <Image source={uri} style={StyleSheet.absoluteFill} contentFit="cover" transition={onDevice ? 0 : 200} cachePolicy="memory-disk"
            recyclingKey={game.id} onLoad={() => setLoaded(uri)} onError={() => setFailed(uri)} />
        </>
      ) : (
        <View className="flex-1 items-center justify-center p-2">
          <Text className="text-center text-lg font-black uppercase text-white">{game.title}</Text>
        </View>
      )}
    </View>
  );
  return gold ? <GoldBorder radius={radius}>{art}</GoldBorder> : art;
}
