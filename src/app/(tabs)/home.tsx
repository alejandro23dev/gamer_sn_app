// Inicio: como Facebook. Arriba, la campana de las notificaciones, tu estado (a qué juegas) y los próximos eventos como
// «historias»; debajo, las publicaciones de los jugadores.
import { router, useIsFocused } from 'expo-router';
import { ArrowUp, Bell, Newspaper } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useSharedValue } from 'react-native-reanimated';

import { Divider, Stories } from '@/components/Feed';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { PostCard } from '@/components/PostCard';
import { PostsSkeleton } from '@/components/PostsSkeleton';
import { PullToRefresh } from '@/components/PullToRefresh';
import { StatusSheet } from '@/components/StatusSheet';
import { Text } from '@/components/Text';
import { Background, Empty, ErrorNote, Header, Pressy } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useEvents } from '@/hooks/useEvents';
import { useFeed } from '@/hooks/useFeed';
import { useOnlinePlayers } from '@/hooks/useOnlinePlayers';
import { checkVideos } from '@/lib/autoplay';
import { EVENTS_ON, hasStarted } from '@/lib/events';
import { tr } from '@/lib/i18n';
import { postPeople } from '@/lib/posts';
import { tourRef } from '@/lib/tour';
import { setUpcoming } from '@/lib/videoPool';

/** Cuántas historias de eventos caben en la fila */
const MAX_EVENTS = 12;
/** Hasta aquí se está viendo el principio del muro */
const TOP = 200;

export default function Home() {
  const { profile } = useAuth();
  const { gameById, syncError, refresh, unseen } = useAppData();
  const tabSpace = useTabSpace();
  const [statusOpen, setStatusOpen] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const offset = useRef(0); // por dónde va la lista
  const wall = useFeed(useCallback(() => offset.current < TOP, []));
  const viewport = useRef(0); // el alto de lo que se ve
  const scrollY = useSharedValue(0);
  // el primer video empieza a cargar en cuanto se sabe cuál es, sin esperar a que se dibuje
  const focused = useIsFocused();
  const firstVideo = wall.posts.find((p) => p.video_url)?.video_url;
  useEffect(() => {
    if (focused && firstVideo) setUpcoming([firstVideo]);
  }, [focused, firstVideo]);
  const events = useEvents(undefined, EVENTS_ON);
  const myGame = profile?.current_game_id ? gameById.get(profile.current_game_id) : null;

  // Los próximos, con las invitaciones sin contestar primero. Los de otros jugadores (solo PRO) van al final
  const stories = useMemo(() => {
    if (!EVENTS_ON) return [];
    const mine = events.data?.events ?? [];
    const others = events.data?.others ?? [];
    return [...mine, ...others]
      .filter((e) => !hasStarted(e) && e.status !== 'declined')
      .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending')
        || Number(a.status === 'open') - Number(b.status === 'open')
        || Date.parse(a.starts_at) - Date.parse(b.starts_at))
      .slice(0, MAX_EVENTS);
  }, [events.data]);

  const isOnline = useOnlinePlayers('home', [...wall.posts.flatMap(postPeople), ...stories.map((e) => e.owner.id)]);

  const postActions = { like: wall.like, remove: wall.remove, removeBy: wall.removeBy };

  return (
    <TabScene name="home">
      <Background tint="#1b1f4b">
        <Header title={tr('Inicio')} subtitle={tr(EVENTS_ON ? 'Publicaciones y próximos eventos' : 'Lo que publican los jugadores')} right={(
          <View ref={tourRef('tab-bell')} collapsable={false}>
            <Pressy label={unseen ? `${tr('Notificaciones')} (${unseen})` : tr('Notificaciones')} onPress={() => router.push('/notifications')}
              className="h-11 w-11 items-center justify-center rounded-full bg-white/10">
              <Bell color="#fff" size={22} />
            </Pressy>
            {unseen > 0 && (
              <View pointerEvents="none" className="absolute -right-1 -top-1 h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-500 px-1">
                <Text className="text-[11px] font-black text-white">{unseen > 99 ? '99+' : unseen}</Text>
              </View>
            )}
          </View>
        )} />
        <ErrorNote message={wall.error ?? events.error ?? syncError} />
        <PullToRefresh scrollY={scrollY} onRefresh={() => Promise.all([events.reload(), wall.reload(), refresh()])} over={
          /* aviso de lo que han publicado mientras tanto: al tocarlo se traen y se sube al principio */
          wall.fresh > 0 && (
            <Animated.View entering={FadeInUp.duration(250)} exiting={FadeOutUp.duration(200)}
              className="absolute left-0 right-0 items-center" style={{ top: 8 }} pointerEvents="box-none">
              <Pressy label={tr('Nuevas publicaciones')}
                onPress={() => { scroller.current?.scrollTo({ y: 0, animated: true }); wall.showFresh(); }}
                className="flex-row items-center gap-2 rounded-full bg-indigo-500 px-4 py-2.5">
                <ArrowUp size={16} color="#fff" strokeWidth={3} />
                <Text className="text-sm font-black text-white" style={{ color: '#fff' }}>{tr('Nuevas publicaciones')}</Text>
              </Pressy>
            </Animated.View>
          )
        }>
          <ScrollView ref={scroller} showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: tabSpace }}
            // al acercarse al final se piden las publicaciones siguientes
            scrollEventThrottle={16}
            onScroll={({ nativeEvent: { layoutMeasurement, contentOffset, contentSize } }) => {
              scrollY.set(contentOffset.y);
              offset.current = contentOffset.y;
              checkVideos();
              if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 700) wall.loadMore();
            }}
            // si las primeras no llenan la pantalla no se podría bajar: se piden más hasta que la llenen
            onLayout={({ nativeEvent }) => { viewport.current = nativeEvent.layout.height; }}
            onContentSizeChange={(_, height) => {
              checkVideos();
              if (height < viewport.current + 100 && !wall.error) wall.loadMore();
            }}>
            <Stories me={profile} game={myGame} events={stories} isOnline={isOnline} onStatus={() => setStatusOpen(true)} />
            <Divider label={tr('Publicaciones')} />

            {wall.loading ? (
              <PostsSkeleton />
            ) : wall.posts.length ? (
              wall.posts.map((post, i) => (
                <PostCard key={post.id} post={post} index={i} online={isOnline(post.author.id)}
                  friendOnline={!!post.friend && isOnline(post.friend.id)} onLike={postActions.like}
                  onDeleted={postActions.remove} onBlocked={postActions.removeBy} />
              ))
            ) : !wall.error && (
              <Empty icon={Newspaper} text={tr('Todavía no hay publicaciones. Sé el primero en publicar algo.')} />
            )}
            {wall.loadingMore && <View className="py-4"><ActivityIndicator color="#fff" /></View>}
            {wall.done && wall.posts.length > 0 && (
              <Text className="px-8 pb-6 text-center text-sm text-slate-500">{tr('Estás al día: no quedan más publicaciones.')}</Text>
            )}
          </ScrollView>
        </PullToRefresh>
      </Background>
      {statusOpen && <StatusSheet onClose={() => setStatusOpen(false)} />}
    </TabScene>
  );
}
