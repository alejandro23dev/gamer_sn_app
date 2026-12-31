// Clips, donde se abre la app: los videos de todos los jugadores, uno por pantalla. Se pasa de uno a otro deslizando y nunca se repiten. Solo se reproduce el que se ve; los
// dos siguientes esperan con su principio ya cargado (lib/videoPool.ts) y se van descargando enteros (lib/clipStore.ts). Detrás del último, cuando no quedan
// más, hay una página que lo dice (ClipsEnd.tsx).
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { Clapperboard, RotateCcw, Volume2, VolumeX } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Clip } from '@/components/Clip';
import { ClipsEnd } from '@/components/ClipsEnd';
import { EdgeLoader } from '@/components/EdgeLoader';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { PullToRefresh } from '@/components/PullToRefresh';
import { Text } from '@/components/Text';
import { Button, Empty, ErrorNote, Pressy } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useAway, useClips } from '@/hooks/useFeed';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { forgetVideo } from '@/hooks/usePostVideo';
import { keepNext, leaveClips } from '@/lib/clipStore';
import { OFFLINE_ERROR } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import type { Post } from '@/lib/posts';
import { readTour } from '@/lib/tour';
import { setUpcoming } from '@/lib/videoPool';

/** Cuando quedan estos por ver, se piden más */
const LEFT = 3;
/** De cuántos se trae ya la portada: aunque se deslice deprisa, nunca se ve un hueco */
const COVERS = 4;

export default function Clips() {
  const insets = useSafeAreaInsets();
  const bottom = useTabSpace();
  const online = useOnline();
  const me = useAuth().session?.user.id ?? '';
  // durante el recorrido de bienvenida no se pone nada: sonaría por debajo
  const touring = useLocal(() => readTour(me), me) !== 'done';
  const focused = useIsFocused() && !touring;
  const [index, setIndex] = useState(0);
  const { posts, error, loaded, done, like, remove, removeBy, reload, loadMore, watched } = useClips(index);
  const list = useRef<FlatList<Post>>(null);
  const [height, setHeight] = useState(0);
  const [muted, setMuted] = useState(false);
  const scrollY = useSharedValue(0);

  /** Hasta dónde se puede deslizar: si no quedan más, una página después del último clip. Ahí no hay ninguno puesto */
  const last = Math.max(0, done ? posts.length : posts.length - 1);
  // si se borra el último, el anterior
  const current = Math.min(index, last);
  const id = posts[current]?.id;
  const url = posts[current]?.video_url;
  const next = posts[current + 1]?.video_url;
  const after = posts[current + 2]?.video_url;

  function top() {
    list.current?.scrollToOffset({ offset: 0, animated: false });
    setIndex(0);
  }

  useEffect(() => {
    if (!focused) return;
    setUpcoming([next, after].filter((u) => !!u) as string[]);
    return () => setUpcoming([]);
  }, [focused, next, after]);

  // lo que viene detrás se guarda para la próxima vez que se abra la app y se va descargando
  useEffect(() => {
    if (!focused || !me || !posts.length) return;
    keepNext(me, posts[current], posts.slice(current + 1));
    return leaveClips;
  }, [focused, me, posts, current]);

  const covers = posts.slice(current + 1, current + 1 + COVERS).flatMap((p) => p.image_url ?? []).join('\n');
  useEffect(() => {
    if (focused && online && covers) Image.prefetch(covers.split('\n'), 'disk').catch(() => {});
  }, [focused, online, covers]);

  useEffect(() => {
    if (focused && id) watched(id);
  }, [focused, id, watched]);

  // al volver a un clip empieza desde el principio; al volver a la pestaña, sigue por donde iba
  useEffect(() => () => {
    if (url) forgetVideo(url);
  }, [url]);

  // quedan pocos. También al volver la conexión, si se han acabado los que había en el teléfono
  useEffect(() => {
    if (focused && online && posts.length - current <= LEFT) loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `loadMore` cambia cada vez que se dibuja
  }, [focused, online, current, posts.length]);

  async function refresh(kept = false) {
    await reload(kept);
    top();
  }

  // al volver a la app tras un rato, otros: los que se quedaron descargados sin ver
  useAway((long) => {
    if (long && online) refresh(true);
  });

  const problem = error ?? (!online && !posts.length ? OFFLINE_ERROR : null);
  return (
    <TabScene name="index">
      <View style={styles.screen} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {posts.length > 0 && height > 0 ? (
          <PullToRefresh scrollY={scrollY} onRefresh={() => refresh()}>
            <FlatList ref={list} data={posts} keyExtractor={(p) => p.id} pagingEnabled showsVerticalScrollIndicator={false}
              overScrollMode="never" bounces={false}
              getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
              initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3}
              scrollEventThrottle={16}
              onScroll={({ nativeEvent: { contentOffset: { y } } }) => {
                scrollY.set(y);
                setIndex(Math.max(0, Math.min(last, Math.round(y / height))));
              }}
              renderItem={({ item, index: i }) => (
                <Clip post={item} height={height} bottom={bottom} active={focused && i === current} muted={muted}
                  onLike={like} onDeleted={remove} onBlocked={removeBy} />
              )}
              ListFooterComponent={done ? <ClipsEnd height={height} bottom={bottom} onAgain={() => refresh()} /> : undefined} />
          </PullToRefresh>
        ) : (
          <View className="flex-1 items-center justify-center" style={{ paddingBottom: bottom }}>
            {problem ? (
              online && <Button title={tr('Reintentar')} icon={RotateCcw} onPress={() => reload()} />
            ) : loaded ? <Empty icon={Clapperboard} text={tr('Todavía no hay clips. Publica un video y será el primero.')} /> : <EdgeLoader />}
          </View>
        )}
        <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
          <View className="flex-row items-center justify-between px-4" pointerEvents="box-none">
            <Text className="text-2xl font-black text-white" style={styles.title} pointerEvents="none">Clips</Text>
            {posts.length > 0 && (
              <Pressy label={muted ? tr('Activar el sonido') : tr('Quitar el sonido')} onPress={() => setMuted(!muted)}
                className="h-10 w-10 items-center justify-center rounded-full bg-black/50">
                {muted ? <VolumeX size={19} color="#fff" /> : <Volume2 size={19} color="#fff" />}
              </Pressy>
            )}
          </View>
          <ErrorNote message={problem} />
        </View>
      </View>
    </TabScene>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', left: 0, right: 0 },
  title: { textShadowColor: '#000000b3', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
});
