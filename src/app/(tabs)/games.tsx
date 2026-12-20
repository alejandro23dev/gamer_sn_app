import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { router } from 'expo-router';
import { Gamepad2, Search, Users } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FavoriteButton } from '@/components/FavoriteButton';
import { GameArt } from '@/components/GameArt';
import { ShelvesSkeleton } from '@/components/Skeleton';
import { Background, Empty, ErrorNote, Field, Header, Pressy, Section } from '@/components/ui';
import { useCached } from '@/hooks/useCached';
import { useFavorites } from '@/hooks/useFavorites';
import { useFriendsPlaying } from '@/hooks/useFriendsPlaying';
import { unwrap } from '@/lib/api';
import { byCategory, CATALOG, categoryOf, listGames } from '@/lib/games';
import { supabase } from '@/lib/supabase';
import { CARD_RATIO, cardShadow } from '@/lib/theme';
import type { Game } from '@/lib/types';
import { tr, trKnown } from '@/lib/i18n';

const GAP = 10;

export default function Games() {
  const { byFavorite } = useFavorites('games');
  const tabSpace = useTabSpace();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  // la última tarjeta asoma cortada: así se ve que la fila se desliza
  const visible = width > 600 ? 5 : 3;
  const cell = (width - 20 - visible * GAP) / (visible + 0.25);

  // el catálogo casi nunca cambia: con mirarlo al entrar basta
  const catalog = useCached(CATALOG, listGames, { every: 600000 });
  const { data, error } = useCached(
    'playing-counts',
    async () => unwrap(await supabase.rpc('game_player_counts')) as { game_id: string; players: number }[],
  );
  const counts = new Map(data?.map((r) => [r.game_id, r.players]));
  const friends = new Map<string, number>();
  for (const { current_game_id: id } of useFriendsPlaying()) friends.set(id!, (friends.get(id!) ?? 0) + 1);

  const term = query.trim().toLowerCase();
  const list = (catalog.data ?? [])
    .filter((g) => `${g.title} ${trKnown(g.genre)} ${categoryOf(g.genre)}`.toLowerCase().includes(term))
    // En cada fila, primero a los que juegan tus amigos, luego tus favoritos y después los que tienen más gente jugando
    .sort((a, b) => (friends.get(b.id) ?? 0) - (friends.get(a.id) ?? 0) || byFavorite(a, b)
      || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.title.localeCompare(b.title));

  const renderGame = ({ item }: { item: Game }) => {
    const players = counts.get(item.id) ?? 0;
    const mates = friends.get(item.id) ?? 0;
    return (
      <View style={{ width: cell }}>
        <Pressy label={item.title} onPress={() => router.push(`/game/${item.id}`)}>
          <View style={{
            width: cell, height: cell * CARD_RATIO, borderRadius: 14, backgroundColor: '#0d1030',
            boxShadow: cardShadow(item.accent_color),
          }}>
            <GameArt game={item} width={cell} radius={14} />
            {players > 0 && (
              <View accessible accessibilityLabel={tr('{n} jugando ahora', { n: players })}
                className="absolute left-1.5 top-1.5 flex-row items-center gap-1 rounded-full bg-black/75 px-2 py-0.5">
                <View className="h-2 w-2 rounded-full bg-emerald-400" />
                <Text className="text-[11px] font-bold text-white">{players}</Text>
              </View>
            )}
            {mates > 0 && (
              <View accessible accessibilityLabel={tr('Amigos jugando: {n}', { n: mates })}
                className="absolute left-1.5 top-8 flex-row items-center gap-1 rounded-full bg-cyan-500 px-2 py-0.5">
                <Users size={10} color="#fff" />
                <Text className="text-[11px] font-bold text-white">{mates}</Text>
              </View>
            )}
          </View>
          <Text className="mt-1.5 text-xs font-semibold text-slate-200" numberOfLines={1}>{item.title}</Text>
        </Pressy>
        <View className="absolute right-1.5 top-1.5">
          <FavoriteButton item={item} kind="games" />
        </View>
      </View>
    );
  };

  return (
    <TabScene name="games">
    <Background>
      <Header title={tr('Juegos')} subtitle={tr('Elige uno y mira quién está jugando')} />
      <View className="px-5 pb-3">
        <Field icon={Search} placeholder={tr('Buscar juego o género')} value={query} onChangeText={setQuery} />
      </View>
      <ErrorNote message={catalog.error ?? error} />
      <FlatList showsVerticalScrollIndicator={false}
        data={byCategory(list)}
        initialNumToRender={4}
        windowSize={7}
        keyExtractor={(c) => c.title}
        contentContainerStyle={{ paddingBottom: tabSpace }}
        ListEmptyComponent={
          !catalog.data && !catalog.error
            ? <ShelvesSkeleton cell={cell} />
            : <Empty icon={Gamepad2} text={tr('No hay juegos que coincidan.')} />
        }
        renderItem={({ item: category, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 4) * 60)}>
            <Section title={category.title} />
            {/* el margen interior deja sitio al resplandor de las tarjetas, que la lista recortaría */}
            <FlatList horizontal showsHorizontalScrollIndicator={false}
              data={category.games}
              initialNumToRender={visible + 1}
              windowSize={5}
              keyExtractor={(g) => g.id}
              style={{ marginTop: -10 }}
              contentContainerStyle={{ gap: GAP, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 4 }}
              renderItem={renderGame}
            />
          </Animated.View>
        )}
      />
    </Background>
    </TabScene>
  );
}
