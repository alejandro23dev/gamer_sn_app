// Una publicación con todos sus comentarios y la caja para comentar
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MessageCircle, Newspaper, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CommentBox } from '@/components/CommentBox';
import { CommentRow } from '@/components/CommentRow';
import { showDialog } from '@/components/Dialog';
import { PostCard } from '@/components/PostCard';
import { PostsSkeleton } from '@/components/PostsSkeleton';
import { Background, Empty, ErrorNote, Header } from '@/components/ui';
import { useComments } from '@/hooks/useComments';
import { useOnlinePlayers } from '@/hooks/useOnlinePlayers';
import { checkVideos } from '@/lib/autoplay';
import { friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import { likeOffset } from '@/lib/likes';
import { getPost, postPeople, toggleLike, type Post } from '@/lib/posts';
import { listenLikes, listenPosts, listenViews } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';
import type { ThreadRow } from '@/lib/threads';

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  // undefined: cargando; null: ya no existe
  const [post, setPost] = useState<Post | null | undefined>(undefined);
  const thread = useComments(id, post?.comments ?? 0, (by) => setPost((p) => p && { ...p, comments: Math.max(0, p.comments + by) }));
  const { load: loadComments, remove: removeComment } = thread;
  const rows = thread.rows ?? [];
  const [error, setError] = useState<string | null>(null);
  const isOnline = useOnlinePlayers('post', [...(post ? postPeople(post) : []), ...rows.map((r) => r.comment.author.id)]);

  const load = useCallback(async () => {
    try {
      const found = await getPost(id);
      setPost(found);
      if (found) await loadComments();
      setError(null);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
      setPost((current) => (current === undefined ? null : current));
    }
  }, [id, loadComments]);

  // En vivo: las cuentas, al momento (la lista de comentarios la lleva useComments)
  useEffect(() => {
    return listenPosts((event) => {
      if (event.type === 'deleted' && event.id === id) return setPost(null);
      if (event.type !== 'counts' || event.id !== id) return;
      setPost((p) => p && { ...p, likes: event.likes + likeOffset(id), comments: event.comments, views: event.views ?? p.views });
    });
  }, [id]);

  useEffect(() => listenLikes((liked, result) => {
    if (liked === id) setPost((p) => p && { ...p, ...result });
  }), [id]);

  useEffect(() => listenViews((seen, views) => {
    if (seen === id) setPost((p) => p && { ...p, views });
  }), [id]);

  // al abrirla y al volver a ella
  useFocusEffect(useCallback(() => void load(), [load]));

  const like = (current: Post) => toggleLike(current, (e) => setError(friendlyError(e)));

  async function remove({ comment, answered }: ThreadRow) {
    const accepted = await showDialog({
      title: tr('¿Eliminar el comentario?'),
      message: answered ? `${comment.content}\n\n${tr('También se eliminarán sus respuestas.')}` : comment.content,
      confirmText: tr('Eliminar'), cancelText: tr('Cancelar'), danger: true, icon: Trash2,
    });
    if (accepted) await removeComment(comment);
  }

  return (
    <Background tint="#1b1f4b">
      <Header title={tr('Publicación')} back />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ErrorNote message={error ?? thread.error} />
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
              {rows.length === 0 && (
                <Empty icon={MessageCircle} text={tr('Aún no hay comentarios. Sé el primero.')} />
              )}
              {rows.map((row) => ({ row, c: row.comment })).map(({ row, c }) => (
                <CommentRow key={c.id} row={row} online={isOnline(c.author.id)} removable={c.mine || post.mine} onReply={() => thread.setReplying(c)}
                  onAuthor={() => router.push(c.mine ? '/profile' : `/player/${c.author.id}`)} onRemove={() => remove(row)} />
              ))}
            </ScrollView>
            <CommentBox thread={thread} bottom={insets.bottom + 8} />
          </>
        )}
      </KeyboardAvoidingView>
    </Background>
  );
}
