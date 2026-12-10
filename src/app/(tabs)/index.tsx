import { GpChip } from '@/components/Gp';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Gamepad2, Users } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn,
  FadeInRight,
  LinearTransition,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { DailyReward } from '@/components/DailyReward';
import { FavoriteButton } from '@/components/FavoriteButton';
import { GameArt } from '@/components/GameArt';
import { PlatformBadge } from '@/components/platforms';
import { PlayerRow } from '@/components/PlayerRow';
import { Ranking } from '@/components/Ranking';
import { FriendsSkeleton, RowsSkeleton, ShelfSkeleton } from '@/components/Skeleton';
import { Button, Empty, ErrorNote, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { byPresence, unwrap } from '@/lib/api';
import { coverSource } from '@/lib/covers';
import { supabase } from '@/lib/supabase';
import { tourRef, tourScroll } from '@/lib/tour';
import { COVER_RATIO, colors } from '@/lib/theme';
import type { Game, Player } from '@/lib/types';
import { useCached } from '@/hooks/useCached';
import { useFavorites } from '@/hooks/useFavorites';
import { useOnline } from '@/hooks/useNetwork';

const GAP = 14;

/** Tarjeta del carrusel: la que está enfocada crece, como en una consola */
function Tile({ game, index, size, scrollX, players }: {
  game: Game;
  index: number;
  size: number;
  scrollX: SharedValue<number>;
  players: number;
}) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.value / (size + GAP) - index);
    return {
      transform: [{ scale: interpolate(distance, [0, 1], [1, 0.84], 'clamp') }],
      opacity: interpolate(distance, [0, 1], [1, 0.55], 'clamp'),
    };
  });
  return (
    <Animated.View style={[{ width: size, height: size * COVER_RATIO }, style]}>
      <Pressy style={{ flex: 1 }} label={game.title} onPress={() => router.push(`/game/${game.id}`)}>
        <View style={{ width: size, height: size * COVER_RATIO, borderRadius: 20, borderWidth: 2, borderColor: '#ffffff30' }}>
          <GameArt game={game} radius={18} />
          {players > 0 && (
            <View className="absolute left-2 top-2 flex-row items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1">
              <View className="h-2 w-2 rounded-full bg-emerald-400" />
              <Text className="text-xs font-bold text-white">{players}</Text>
            </View>
          )}
        </View>
      </Pressy>
      <View className="absolute right-2 top-2">
        <FavoriteButton game={game} />
      </View>
    </Animated.View>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { profile, session } = useAuth();
  const { games, friendships, people, ready, syncError, refresh } = useAppData();
  const tabSpace = useTabSpace();
  const { byFavorite, count } = useFavorites();
  // null = el usuario está en el primero de la lista
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const carousel = useRef<Animated.ScrollView>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scrollX = useSharedValue(0);
  const me = session?.user.id;
  const online = useOnline();

  const size = Math.min(width * 0.46, 220);

  // Los amigos salen de la copia local
  const friends = friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? [])
    .filter((p) => p.is_online)
    .sort(byPresence);

  const { data, error, reload } = useCached('home', async () => {
    const [playing, counts] = await Promise.all([
      supabase.from('player_status').select('*').not('current_game_id', 'is', null).neq('id', me!).limit(15),
      supabase.rpc('game_player_counts'),
    ]);
    return {
      playing: unwrap(playing) as Player[],
      counts: unwrap(counts) as { game_id: string; players: number }[],
    };
  });

  // Primero tus favoritos; luego los de más jugadores ahora y, en empate, los destacados
  const players = new Map(data?.counts.map((c) => [c.game_id, c.players]));
  const shelf = [...games]
    .sort((a, b) =>
      byFavorite(a, b) ||
      (players.get(b.id) ?? 0) - (players.get(a.id) ?? 0) ||
      Number(b.is_featured) - Number(a.is_featured) ||
      a.title.localeCompare(b.title))
    .slice(0, Math.max(10, count)); // todos los favoritos caben
  const focused = Math.max(0, shelf.findIndex((g) => g.id === focusedId));
  const game = shelf[focused];
  const order = shelf.map((g) => g.id).join();

  // Si cambia el orden en vivo, se mantiene a la vista el juego que se estaba mirando
  useEffect(() => {
    carousel.current?.scrollTo({ x: focused * (size + GAP), animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  return (
    <TabScene name="index">
      {game && (
        <View style={[StyleSheet.absoluteFill, { height: 520 }]}>
          <Image source={coverSource(game.banner_url)} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={8}
            transition={500} cachePolicy="memory-disk" />
          <LinearGradient colors={[`${game.accent_color}55`, '#05060fcc', colors.night]}
            locations={[0, 0.65, 1]} style={StyleSheet.absoluteFill} />
        </View>
      )}
      <ScrollView
        ref={tourScroll('/')}
        contentContainerStyle={{ paddingBottom: tabSpace }}
        refreshControl={
          <RefreshControl tintColor="#fff" refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([reload(), refresh()]);
              setRefreshing(false);
            }} />
        }>
        <View className="flex-row items-center gap-3 px-5 pb-4" style={{ paddingTop: insets.top + 12 }}>
          {profile && (
            <Pressy label="Mi perfil" onPress={() => router.push('/profile')}>
              <Avatar icon={profile.avatar_icon} color={profile.avatar_color} online player={profile} />
            </Pressy>
          )}
          <View className="flex-1">
            <Text className="text-xs text-slate-300">Bienvenido</Text>
            <View className="flex-row items-center gap-2">
              <Text className="shrink text-xl font-black text-white" numberOfLines={1}>{profile?.alias}</Text>
              <PlatformBadge platform={profile?.platform} size={20} />
            </View>
          </View>
          <View ref={tourRef('home-gp')} collapsable={false}>
            <GpChip points={profile?.gp ?? 0} />
          </View>
        </View>

        <ErrorNote message={error ?? syncError} />
        <DailyReward />

        <View ref={tourRef('home-games')} collapsable={false}>
          {!game ? (
            syncError ? null : <ShelfSkeleton size={size} />
          ) : (
            <>
              <Animated.ScrollView
                ref={carousel}
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToInterval={size + GAP}
                decelerationRate="fast"
                onScroll={onScroll}
                scrollEventThrottle={16}
                onMomentumScrollEnd={(e) => {
                  const i = Math.round(e.nativeEvent.contentOffset.x / (size + GAP));
                  setFocusedId(i > 0 ? (shelf[i]?.id ?? null) : null);
                }}
                contentContainerStyle={{ gap: GAP, paddingLeft: 20, paddingRight: width - size - 20, paddingVertical: 4 }}>
                {shelf.map((g, i) => (
                  <Animated.View key={g.id} layout={LinearTransition.duration(300)}>
                    <Tile game={g} index={i} size={size} scrollX={scrollX} players={players.get(g.id) ?? 0} />
                  </Animated.View>
                ))}
              </Animated.ScrollView>

              <Animated.View key={game.id} entering={FadeIn.duration(350)} style={{ paddingHorizontal: 20, paddingTop: 16 }}>
                <Text className="text-3xl font-black text-white">{game.title}</Text>
                <Text className="mb-3 mt-1 text-sm text-slate-300">
                  {game.genre} · {players.get(game.id) ?? 0} jugando ahora
                </Text>
                <Button title="Ver quién juega" icon={Users} onPress={() => router.push(`/game/${game.id}`)} />
              </Animated.View>
            </>
          )}
        </View>

        <View ref={tourRef('home-friends')} collapsable={false}>
          <Section title="Amigos en línea" />
          {!ready && !syncError ? (
            <FriendsSkeleton />
          ) : friends.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingVertical: 12 }}>
              {friends.map((p, i) => (
                <Animated.View key={p.id} entering={FadeInRight.delay(i * 60)}>
                  <Pressy label={p.alias} className="w-16 items-center gap-2" onPress={() => router.push(`/player/${p.id}`)}>
                    <Avatar icon={p.avatar_icon} color={p.avatar_color} size={56} online player={p} />
                    <View className="w-full flex-row items-center justify-center gap-1">
                      <Text className="shrink text-xs text-slate-200" numberOfLines={1}>{p.alias}</Text>
                      <PlatformBadge platform={p.platform} size={13} />
                    </View>
                  </Pressy>
                </Animated.View>
              ))}
            </ScrollView>
          ) : (
            <Empty icon={Users} text={online
              ? 'Ningún amigo conectado. Busca jugadores en Social.'
              : 'Sin conexión no se puede saber quién está en línea.'} />
          )}
        </View>

        <Ranking />

        <Section title="Jugando ahora" />
        {!data && !error ? (
          <RowsSkeleton count={3} />
        ) : data?.playing.length ? (
          data.playing.map((p, i) => <PlayerRow key={p.id} player={p} index={i} />)
        ) : (
          <Empty icon={Gamepad2} text="Nadie está jugando ahora mismo. ¡Sé el primero!" />
        )}
      </ScrollView>
    </TabScene>
  );
}
