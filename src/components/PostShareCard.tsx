// Una publicación enviada por el chat: su autor, el principio del texto, su foto y un botón que la abre
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ImageOff, Newspaper } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from './Text';
import { Pressy } from './ui';
import { PlayBadge } from './VideoViewer';
import { useCached } from '@/hooks/useCached';
import { tr } from '@/lib/i18n';
import { getPost } from '@/lib/posts';

export function PostShareCard({ postId, author, mine }: { postId: string; author: string; mine: boolean }) {
  // undefined: aún no se sabe; null: se borró o ya no puedes verla
  const { data } = useCached(`post:${postId}`, async () => ({ post: await getPost(postId) }), { every: 60000 });
  const post = data?.post;
  const gone = data !== undefined && !post;

  return (
    <View style={{ width: 232 }} className="gap-2.5">
      {post?.image_url ? (
        <View>
          <Image source={{ uri: post.image_url }} contentFit="cover" transition={200}
            style={{ width: 232, height: 130, borderRadius: 18, backgroundColor: '#ffffff0d' }} />
          {!!post.video_url && <PlayBadge size={44} />}
        </View>
      ) : gone ? (
        <View style={{ width: 232, height: 70 }} className="items-center justify-center gap-1 rounded-2xl bg-black/20">
          <ImageOff size={22} color="#94a3b8" />
        </View>
      ) : null}
      <Text className="text-base font-bold text-white">{tr('Te comparto una publicación de «{name}»', { name: author })}</Text>
      {gone ? (
        <Text className="text-sm italic text-slate-300">{tr('Esta publicación ya no está disponible.')}</Text>
      ) : post?.content ? (
        <Text className="text-sm text-slate-200" numberOfLines={4}>{post.content}</Text>
      ) : null}
      {!gone && (
        <Pressy label={tr('Ver la publicación')} onPress={() => router.push(`/post/${postId}`)}
          className={`h-10 flex-row items-center justify-center gap-2 rounded-full ${mine ? 'bg-white/20' : 'bg-indigo-500'}`}>
          <Newspaper size={16} color="#fff" />
          <View>
            <Text className="text-sm font-bold text-white">{tr('Ver la publicación')}</Text>
          </View>
        </Pressy>
      )}
    </View>
  );
}
