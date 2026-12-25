// Las publicaciones de un jugador dentro de un perfil, con la misma forma que en el muro. La lista la lleva la pantalla
// (usePlayerPosts), que es quien se desplaza y pide las páginas siguientes.
import { router } from 'expo-router';
import { Newspaper, Plus } from 'lucide-react-native';
import { ActivityIndicator, View } from 'react-native';

import { PostCard } from './PostCard';
import { PostsSkeleton } from './PostsSkeleton';
import { Button, Empty, ErrorNote } from './ui';
import type { usePlayerPosts } from '@/hooks/useFeed';
import { useOnline } from '@/hooks/useNetwork';
import { useOnlinePlayers } from '@/hooks/useOnlinePlayers';
import { OFFLINE_ERROR } from '@/lib/errors';
import { tr } from '@/lib/i18n';

export function PostList({ wall, mine, online, onBlocked }: {
  wall: ReturnType<typeof usePlayerPosts>;
  /** es tu propio perfil */
  mine?: boolean;
  /** ese jugador está en línea */
  online?: boolean;
  onBlocked?: () => void;
}) {
  const connected = useOnline();
  const isOnline = useOnlinePlayers('player-posts', wall.posts.flatMap((p) => p.friend?.id ?? []));
  // sin conexión y sin nada guardado no se sabe si hay publicaciones: no se dice que no las haya
  const error = wall.error ?? (!connected && !wall.posts.length ? OFFLINE_ERROR : null);
  return (
    <View className="pt-5">
      <ErrorNote message={error} />
      {wall.loading ? (
        <PostsSkeleton />
      ) : wall.posts.length ? (
        wall.posts.map((post, i) => (
          <PostCard key={post.id} post={post} index={i} online={online} inProfile
            friendOnline={!!post.friend && isOnline(post.friend.id)} onLike={wall.like} onDeleted={wall.remove}
            onBlocked={onBlocked ?? wall.removeBy} />
        ))
      ) : !error && (
        <>
          <Empty icon={Newspaper} text={mine ? tr('Aún no has publicado nada.') : tr('Aún no ha publicado nada.')} />
          {mine && (
            <View className="px-10">
              <Button title={tr('Crear una publicación')} icon={Plus} onPress={() => router.navigate('/publish')} />
            </View>
          )}
        </>
      )}
      {wall.loadingMore && <View className="py-4"><ActivityIndicator color="#fff" /></View>}
    </View>
  );
}
