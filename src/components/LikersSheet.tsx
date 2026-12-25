// Quién ha dado Me gusta a una publicación. Se abre dejando pulsado el corazón
import { router } from 'expo-router';
import { ChevronRight, Heart } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { Avatar } from './Avatar';
import { PlatformBadge } from './platforms';
import { Sheet } from './Sheet';
import { RowsSkeleton } from './Skeleton';
import { Text } from './Text';
import { Empty, ErrorNote, Pressy } from './ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { ago } from '@/lib/dates';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import { flush } from '@/lib/likes';
import { LIKERS_PAGE, listLikers, type Liker } from '@/lib/posts';

export function LikersSheet({ post, onClose }: { post: string; onClose: () => void }) {
  const me = useAuth().session!.user.id;
  const online = useOnline();
  const [likers, setLikers] = useState<Liker[] | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asking = useRef(false);

  const load = useCallback((after?: Liker) => {
    if (asking.current) return;
    asking.current = true;
    // si acabas de darle, primero se manda el tuyo: así sales en la lista
    flush(post).then(() => listLikers(post, after)).then((page) => {
      setLikers((current) => [...(after ? current ?? [] : []), ...page]);
      setDone(page.length < LIKERS_PAGE);
      setError(null);
    }).catch((e) => setError(friendlyError(e))).finally(() => { asking.current = false; });
  }, [post]);

  useEffect(() => {
    if (online) load();
  }, [online, load]);

  function open(liker: Liker) {
    onClose();
    router.push(liker.id === me ? '/profile' : `/player/${liker.id}`);
  }

  const problem = error ?? (!online && !likers ? OFFLINE_ERROR : null);
  return (
    <Sheet visible title={tr('Me gusta')} onClose={onClose}>
      <ErrorNote message={problem} />
      {!likers ? (
        !problem && <RowsSkeleton count={3} />
      ) : (
        <FlatList data={likers} keyExtractor={(liker) => liker.id} showsVerticalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 8 }}
          onEndReachedThreshold={0.5}
          onEndReached={() => { if (!done && !error && likers.length) load(likers[likers.length - 1]); }}
          ListEmptyComponent={<Empty icon={Heart} text={tr('Aún no hay ningún Me gusta.')} />}
          ListFooterComponent={!done && likers.length > 0 && !error ? <View className="py-3"><ActivityIndicator color="#fff" /></View> : undefined}
          renderItem={({ item }) => (
            <Pressy label={item.alias} onPress={() => open(item)}>
              <View className="mx-5 mb-2 flex-row items-center gap-3 rounded-2xl bg-white/5 p-3">
                <Avatar icon={item.avatar_icon} color={item.avatar_color} size={44} online={online && item.is_online} player={item} />
                <View className="flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <Text className="shrink text-base font-bold text-white" numberOfLines={1}>{item.alias}</Text>
                    <PlatformBadge platform={item.platform} size={14} />
                  </View>
                  <Text className="text-xs text-slate-400">{ago(item.liked_at)}</Text>
                </View>
                <ChevronRight size={18} color="#64748b" />
              </View>
            </Pressy>
          )} />
      )}
    </Sheet>
  );
}
