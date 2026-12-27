// Los comentarios de un clip, en una ventana que sube desde abajo: así no se sale de Clips
import { router } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList } from 'react-native';

import { CommentBox } from './CommentBox';
import { CommentRow } from './CommentRow';
import { Sheet } from './Sheet';
import { RowsSkeleton } from './Skeleton';
import { Empty, ErrorNote } from './ui';
import { useComments } from '@/hooks/useComments';
import { friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import type { Post } from '@/lib/posts';

export function CommentsSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const thread = useComments(post.id, post.comments);
  const { rows, load, remove, error, setError } = thread;
  // se confirma aquí mismo: iOS no puede abrir un diálogo encima de esta ventana
  const [confirming, setConfirming] = useState<number | null>(null);

  useEffect(() => {
    load().catch((e) => setError(friendlyError(e)));
  }, [load, setError]);

  return (
    <Sheet visible title={tr('Comentarios')} onClose={onClose}>
      <ErrorNote message={error} />
      {!rows ? !error && <RowsSkeleton count={3} /> : (
        <FlatList data={rows} keyExtractor={(r) => String(r.comment.id)} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          style={{ flexGrow: 0, flexShrink: 1 }} // arriba, el sitio del aro y el brillo del primer avatar: la lista corta lo que se sale
          contentContainerStyle={{ paddingTop: 10, paddingBottom: 8 }}
          ListEmptyComponent={<Empty icon={MessageCircle} text={tr('Aún no hay comentarios. Sé el primero.')} />}
          renderItem={({ item: row, item: { comment: item } }) => (
            <CommentRow row={row} onReply={() => thread.setReplying(item)} removable={item.mine || post.mine} confirming={confirming === item.id}
              onAuthor={() => { onClose(); router.push(item.mine ? '/profile' : `/player/${item.author.id}`); }}
              onLeave={onClose}
              onRemove={() => {
                if (confirming !== item.id) return setConfirming(item.id);
                setConfirming(null);
                remove(item);
              }} />
          )} />
      )}
      <CommentBox thread={thread} />
    </Sheet>
  );
}
