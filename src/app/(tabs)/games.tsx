import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { router } from 'expo-router';
import { Gamepad2, Search } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FavoriteButton } from '@/components/FavoriteButton';
import { GameArt } from '@/components/GameArt';
import { GridSkeleton } from '@/components/Skeleton';
import { Background, Empty, ErrorNote, Field, Header, Pressy } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useFavorites } from '@/hooks/useFavorites';
import { unwrap } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { COVER_RATIO, coverShadow } from '@/lib/theme';
import { useCached } from '@/hooks/useCached';
import { tr, trKnown } from '@/lib/i18n';

export default function Games() {
  const { games, syncError } = useAppData();
  const { byFavorite } = useFavorites();
  const tabSpace = useTabSpace();
  const { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const columns = width > 600 ? 5 : 3;
  const cell = (width - 40 - (columns - 1) * 10) / columns;

  const { data, error } = useCached(
    'game-counts',
    async () => unwrap(await supabase.rpc('game_player_counts')) as { game_id: string; players: number }[],
  );
  const counts = new Map(data?.map((r) => [r.game_id, r.players]));

  const term = query.trim().toLowerCase();
  const list = games
    .filter((g) => `${g.title} ${trKnown(g.genre)}`.toLowerCase().includes(term))
    // Primero tus favoritos y después los que tienen gente jugando
    .sort((a, b) => byFavorite(a, b) || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));

  return (
    <TabScene name="games">
    <Background>
      <Header title={tr('Juegos')} subtitle={tr('Elige uno y mira quién está jugando')} />
      <View className="px-5 pb-3">
        <Field icon={Search} placeholder={tr('Buscar juego o género')} value={query} onChangeText={setQuery} />
      </View>
      <ErrorNote message={error ?? syncError} />
      <FlatList showsVerticalScrollIndicator={false}
        key={columns}
        data={list}
        numColumns={columns}
        initialNumToRender={12}
        windowSize={7}
        keyExtractor={(g) => g.id}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: tabSpace, gap: 14 }}
        ListEmptyComponent={
          !games.length && !syncError
            ? <View style={{ marginHorizontal: -20 }}><GridSkeleton columns={columns} cell={cell} /></View>
            : <Empty icon={Gamepad2} text={tr('No hay juegos que coincidan.')} />
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 11) * 40)} style={{ width: cell }}>
            <Pressy label={item.title} onPress={() => router.push(`/game/${item.id}`)}>
              <View style={{
                width: cell, height: cell * COVER_RATIO, borderRadius: 14, backgroundColor: '#0d1030',
                boxShadow: coverShadow(item.accent_color),
              }}>
                <GameArt game={item} radius={14} />
                {!!counts.get(item.id) && (
                  <View className="absolute left-1.5 top-1.5 flex-row items-center gap-1 rounded-full bg-black/75 px-2 py-0.5">
                    <View className="h-2 w-2 rounded-full bg-emerald-400" />
                    <Text className="text-[11px] font-bold text-white">{counts.get(item.id)}</Text>
                  </View>
                )}
              </View>
              <Text className="mt-1.5 text-xs font-semibold text-slate-200" numberOfLines={1}>{item.title}</Text>
            </Pressy>
            <View className="absolute right-1.5 top-1.5">
              <FavoriteButton game={item} />
            </View>
          </Animated.View>
        )}
      />
    </Background>
    </TabScene>
  );
}
