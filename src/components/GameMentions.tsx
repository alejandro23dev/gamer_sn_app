// Los juegos mencionados con «#» en una publicación (lib/mentions.ts): el texto que los enseña y la lista para elegirlos al escribir
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Text } from './Text';
import { Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { tap } from '@/lib/haptics';
import { tr, trKnown } from '@/lib/i18n';
import { findGames, splitMentions } from '@/lib/mentions';
import type { Game } from '@/lib/types';

/** El texto de una publicación. Los juegos van en negrita y al tocarlos se abre su información */
export function PostText({ content, className, numberOfLines }: { content: string; className: string; numberOfLines?: number }) {
  const { gameById } = useAppData();
  const parts = useMemo(() => splitMentions(content, gameById.values()), [content, gameById]);
  return (
    <Text className={className} numberOfLines={numberOfLines}>
      {parts.map((part, i) => (part.game ? (
        <Text key={i} className="font-black text-white" accessibilityRole="link" suppressHighlighting
          onPress={() => { tap(); router.push(`/game/${part.game}`); }}>
          {part.text}
        </Text>
      ) : part.text))}
    </Text>
  );
}

/** La lista que sale encima del teclado al escribir «#». `first`: los juegos del jugador, que sin nada escrito van delante */
export function GameSuggestions({ query, first, onPick }: { query: string; first: string[]; onPick: (game: Game) => void }) {
  const { gameById } = useAppData();
  const games = useMemo(() => {
    const found = findGames(query, gameById.values());
    return query ? found : [...found.filter((g) => first.includes(g.id)), ...found.filter((g) => !first.includes(g.id))];
  }, [query, first, gameById]);
  if (!games.length) return null;
  return (
    <Animated.View entering={FadeInDown.duration(160)}>
      <View className="mx-3 mb-2 overflow-hidden rounded-3xl border border-white/10 bg-panel">
        <ScrollView style={{ maxHeight: 208 }} keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 6 }}>
          {games.map((game) => (
            <Pressy key={game.id} label={tr('Mencionar {game}', { game: game.title })} onPress={() => onPick(game)}>
              <View className="flex-row items-center gap-3 px-3 py-2">
                <View className="h-8 w-8 items-center justify-center rounded-xl" style={{ backgroundColor: `${game.accent_color}40` }}>
                  <Text className="text-base font-black text-white">#</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-[15px] font-bold text-white" numberOfLines={1}>{game.title}</Text>
                  {!!game.genre && <Text className="text-xs text-slate-400" numberOfLines={1}>{trKnown(game.genre)}</Text>}
                </View>
              </View>
            </Pressy>
          ))}
        </ScrollView>
      </View>
    </Animated.View>
  );
}
