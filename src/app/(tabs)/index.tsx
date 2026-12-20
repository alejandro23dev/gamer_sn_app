import { GpChip } from '@/components/Gp';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { DoorOpen, Users } from 'lucide-react-native';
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
import { GameCard } from '@/components/GameArt';
import { PlatformBadge } from '@/components/platforms';
import { PlayerRow } from '@/components/PlayerRow';
import { RoomCard } from '@/components/RoomCard';
import { FriendsSkeleton } from '@/components/Skeleton';
import { Button, Empty, ErrorNote, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { genreNames, promotedRooms } from '@/lib/rooms';
import { CARD_RATIO, colors } from '@/lib/theme';
import type { Room } from '@/lib/types';
import { useCached } from '@/hooks/useCached';
import { useFavorites } from '@/hooks/useFavorites';
import { useFriendsPlaying } from '@/hooks/useFriendsPlaying';
import { useOnline } from '@/hooks/useNetwork';
import { usePinnedFriends } from '@/hooks/usePinnedFriends';
import { tr } from '@/lib/i18n';

const GAP = 14;
const GAME = 116; // ancho de las tarjetas de los juegos favoritos

/** Tarjeta del carrusel: la que está enfocada crece, como en una consola */
function Tile({ room, index, size, scrollX }: {
  room: Room;
  index: number;
  size: number;
  scrollX: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.value / (size + GAP) - index);
    return {
      transform: [{ scale: interpolate(distance, [0, 1], [1, 0.84], 'clamp') }],
      opacity: interpolate(distance, [0, 1], [1, 0.55], 'clamp'),
    };
  });
  return (
    <Animated.View style={[{ width: size, height: size * CARD_RATIO }, style]}>
      <Pressy style={{ flex: 1 }} label={room.title} onPress={() => router.push(`/room/${room.id}`)}>
        <RoomCard room={room} width={size} radius={20} />
      </Pressy>
      <View className="absolute right-2 top-2">
        <FavoriteButton item={room} />
      </View>
    </Animated.View>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { profile, session } = useAuth();
  const { friendships, gameById, people, ready, syncError, refresh } = useAppData();
  const tabSpace = useTabSpace();
  // null = el usuario está en el primero de la lista
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const carousel = useRef<Animated.ScrollView>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scrollX = useSharedValue(0);
  const me = session?.user.id;
  const online = useOnline();

  const size = Math.min(width * 0.46, 220);

  // Los amigos salen de la copia local
  const { sortFriends } = usePinnedFriends();
  const friends = sortFriends(friendships
    .filter((f) => f.status === 'accepted')
    .flatMap((f) => people.get(f.requester_id === me ? f.addressee_id : f.requester_id) ?? [])
    .filter((p) => p.is_online));

  const playing = useFriendsPlaying();

  // Los que se hayan retirado del catálogo no salen
  const favorites = useFavorites('games').ids.flatMap((id) => gameById.get(id) ?? []);

  // Arriba, las salas promocionadas, ya en orden: primero la que más GP ha puesto. Si no hay ninguna, el
  // apartado no se enseña
  const promoted = useCached('promoted', promotedRooms);
  const shelf = promoted.data ?? [];
  const focused = Math.max(0, shelf.findIndex((r) => r.id === focusedId));
  const room = shelf[focused];
  const order = shelf.map((r) => r.id).join();

  // Si cambia el orden en vivo, se mantiene a la vista la sala que se estaba mirando
  useEffect(() => {
    carousel.current?.scrollTo({ x: focused * (size + GAP), animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  return (
    <TabScene name="index">
      {room && (
        <View style={[StyleSheet.absoluteFill, { height: 520 }]}>
          <LinearGradient colors={[`${room.color}aa`, `${room.color_end}66`, colors.night]}
            locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
        </View>
      )}
      <ScrollView showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabSpace }}
        refreshControl={
          <RefreshControl tintColor="#fff" refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([promoted.reload(), refresh()]);
              setRefreshing(false);
            }} />
        }>
        <View className="flex-row items-center gap-3 px-5 pb-4" style={{ paddingTop: insets.top + 12 }}>
          {profile && (
            <Pressy label={tr('Mi perfil')} onPress={() => router.push('/profile')}>
              <Avatar icon={profile.avatar_icon} color={profile.avatar_color} online player={profile} />
            </Pressy>
          )}
          <View className="flex-1">
            <Text className="text-xs text-slate-300">{tr('Bienvenido')}</Text>
            <View className="flex-row items-center gap-2">
              <Text className="shrink text-xl font-black text-white" numberOfLines={1}>{profile?.alias}</Text>
              <PlatformBadge platform={profile?.platform} size={20} />
            </View>
          </View>
          <GpChip points={profile?.gp ?? 0} />
        </View>

        <ErrorNote message={promoted.error ?? syncError} />
        <DailyReward />

        {room && (
          <>
            <Section title={tr('Salas')} />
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
              contentContainerStyle={{ gap: GAP, paddingLeft: 20, paddingRight: width - size - 20, paddingBottom: 8 }}>
              {shelf.map((r, i) => (
                <Animated.View key={r.id} layout={LinearTransition.duration(300)}>
                  <Tile room={r} index={i} size={size} scrollX={scrollX} />
                </Animated.View>
              ))}
            </Animated.ScrollView>

            <Animated.View key={room.id} entering={FadeIn.duration(350)} style={{ paddingHorizontal: 20, paddingTop: 8 }}>
              <Text className="text-3xl font-black text-white" numberOfLines={2}>{room.title}</Text>
              <Text className="mb-3 mt-1 text-sm text-slate-300">
                {[...genreNames(room.genres).slice(0, 2), tr('{n} en línea', { n: room.online })].join(' · ')}
              </Text>
              <Button title={tr('Entrar en la sala')} icon={DoorOpen} onPress={() => router.push(`/room/${room.id}`)} />
            </Animated.View>
          </>
        )}

        {favorites.length > 0 && (
          <>
            <Section title={tr('Mis juegos favoritos')} />
            {/* el margen interior deja sitio al resplandor de las tarjetas, que la lista recortaría */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: -10 }}
              contentContainerStyle={{ gap: GAP, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 }}>
              {favorites.map((g, i) => (
                <Animated.View key={g.id} entering={FadeInRight.delay(Math.min(i, 5) * 60)} layout={LinearTransition.duration(300)}>
                  <Pressy label={g.title} onPress={() => router.push(`/game/${g.id}`)}>
                    <GameCard game={g} width={GAME} />
                  </Pressy>
                  <View className="absolute" style={{ top: GAME * 0.06, right: GAME * 0.06 }}>
                    <FavoriteButton item={g} kind="games" />
                  </View>
                </Animated.View>
              ))}
            </ScrollView>
          </>
        )}

        {playing.length > 0 && (
          <>
            <Section title={tr('Amigos jugando')} />
            {playing.map((p, i) => (
              <PlayerRow key={p.id} player={p} index={i} onPress={() => router.push(`/game/${p.current_game_id}`)} />
            ))}
          </>
        )}

        <Section title={tr('Amigos en línea')} />
        {!ready && !syncError ? (
          <FriendsSkeleton />
        ) : friends.length ? (
          // los auriculares sobresalen del avatar: con menos hueco se tocarían
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 30, paddingHorizontal: 20, paddingVertical: 12 }}>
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
            ? tr('Ningún amigo conectado. Busca jugadores en Social.')
            : tr('Sin conexión no se puede saber quién está en línea.')} />
        )}
      </ScrollView>
    </TabScene>
  );
}
