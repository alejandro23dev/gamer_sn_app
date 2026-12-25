// Una publicación con todos sus comentarios y la caja para comentar
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MessageCircle, Newspaper, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { showDialog } from '@/components/Dialog';
import { MessageInput } from '@/components/MessageInput';
import { PostCard } from '@/components/PostCard';
import { PostsSkeleton } from '@/components/PostsSkeleton';
import { Text } from '@/components/Text';
import { Background, Empty, ErrorNote, Header, Pressy } from '@/components/ui';
import { useOnline } from '@/hooks/useNetwork';
import { useOnlinePlayers } from '@/hooks/useOnlinePlayers';
import { checkVideos } from '@/lib/autoplay';
import { ago } from '@/lib/dates';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import { likeOffset } from '@/lib/likes';
import {
  MAX_COMMENT, addComment, deleteComment, getPost, listComments, toggleLike, type Post, type PostComment, postPeople,
} from '@/lib/posts';
import { listenLikes, listenPosts } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  // undefined: cargando; null: ya no existe
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOnline = useOnlinePlayers('post', [...(post ? postPeople(post) : []), ...comments.map((c) => c.author.id)]);

  const load = useCallback(async () => {
    try {
      const found = await getPost(id);
      setPost(found);
      if (found) setComments(await listComments(id));
      setError(null);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
      setPost((current) => (current === undefined ? null : current));
    }
  }, [id]);

  // En vivo: Me gusta y comentarios al momento. Si llega un comentario que no tenemos, se pide la lista (respeta los bloqueos)
  const shown = useRef({ comments: 0, listed: 0 });
  useEffect(() => {
    shown.current = { comments: post?.comments ?? 0, listed: comments.length };
  });
  useEffect(() => {
    return listenPosts((event) => {
      if (event.type === 'deleted' && event.id === id) return setPost(null);
      if (event.type !== 'counts' || event.id !== id) return;
      setPost((p) => p && { ...p, likes: event.likes + likeOffset(id), comments: event.comments });
      if (event.comments !== shown.current.comments) listComments(id).then(setComments).catch(() => {});
    });
  }, [id]);

  useEffect(() => listenLikes((liked, result) => {
    if (liked === id) setPost((p) => p && { ...p, ...result });
  }), [id]);

  // al abrirla y al volver a ella
  useFocusEffect(useCallback(() => void load(), [load]));

  const like = (current: Post) => toggleLike(current, (e) => setError(friendlyError(e)));

  async function send() {
    const content = text.trim();
    if (!content || sending) return;
    if (!online) return setError(OFFLINE_ERROR);
    setSending(true);
    setError(null);
    try {
      const comment = await addComment(id, content);
      setComments((list) => [...list, comment]);
      setPost((p) => p && { ...p, comments: p.comments + 1 });
      setText('');
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setSending(false);
  }

  async function remove(comment: PostComment) {
    const accepted = await showDialog({
      title: tr('¿Eliminar el comentario?'), message: comment.content,
      confirmText: tr('Eliminar'), cancelText: tr('Cancelar'), danger: true, icon: Trash2,
    });
    if (!accepted) return;
    try {
      await deleteComment(comment.id);
      setComments((list) => list.filter((c) => c.id !== comment.id));
      setPost((p) => p && { ...p, comments: Math.max(0, p.comments - 1) });
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
  }

  return (
    <Background tint="#1b1f4b">
      <Header title={tr('Publicación')} back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ErrorNote message={error} />
        {post === undefined ? (
          <PostsSkeleton count={1} />
        ) : post === null ? (
          <Empty icon={Newspaper} text={tr('Esta publicación ya no está disponible.')} />
        ) : (
          <>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}
              scrollEventThrottle={200} onScroll={checkVideos} onContentSizeChange={checkVideos}>
              <PostCard post={post} detail online={isOnline(post.author.id)} friendOnline={!!post.friend && isOnline(post.friend.id)}
                onLike={like} onDeleted={() => router.back()} onBlocked={() => router.back()} />
              {comments.length === 0 && (
                <Empty icon={MessageCircle} text={tr('Aún no hay comentarios. Sé el primero.')} />
              )}
              {comments.map((c) => (
                <View key={c.id} className="mx-4 mb-2 flex-row gap-2.5">
                  <Pressy label={c.author.alias} onPress={() => router.push(c.mine ? '/profile' : `/player/${c.author.id}`)}>
                    <Avatar icon={c.author.avatar_icon} color={c.author.avatar_color} size={34} online={isOnline(c.author.id)} player={c.author} />
                  </Pressy>
                  <Pressy style={{ flex: 1 }} label={`${c.author.alias}. ${c.content}`} disabled={!(c.mine || post.mine)}
                    onLongPress={() => remove(c)}>
                    <View className="rounded-2xl bg-white/5 px-3 py-2">
                      <View className="flex-row items-center gap-2">
                        <Text className="shrink text-sm font-bold text-white" numberOfLines={1}>{c.author.alias}</Text>
                        <Text className="text-xs text-slate-500">{ago(c.created_at)}</Text>
                      </View>
                      <Text className="text-sm leading-5 text-slate-200">{c.content}</Text>
                    </View>
                  </Pressy>
                  {(c.mine || post.mine) && (
                    <Pressy label={tr('Eliminar el comentario')} onPress={() => remove(c)} className="h-9 w-9 items-center justify-center">
                      <Trash2 size={16} color="#64748b" />
                    </Pressy>
                  )}
                </View>
              ))}
            </ScrollView>
            <View className="flex-row items-end gap-2 border-t border-white/10 px-3 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
              <MessageInput value={text} onChangeText={(t) => setText(t.slice(0, MAX_COMMENT))} onSend={send} editing={false}
                placeholder={tr('Escribe un comentario')} />
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </Background>
  );
}
