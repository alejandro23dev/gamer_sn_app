// Los comentarios de una publicación, para su pantalla y para la ventana que sale en Clips: la lista en hilos, escribir uno, responder y borrar.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useOnline } from './useNetwork';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { addComment, deleteComment, listComments, type PostComment } from '@/lib/posts';
import { listenPosts } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';
import { threadRows, withReplies } from '@/lib/threads';

/** `count`: los que dice la publicación que tiene. `onChange`: se han añadido (o quitado, si es negativo) tantos en este teléfono */
export function useComments(id: string, count: number, onChange?: (by: number) => void) {
  const online = useOnline();
  /** null: aún no han llegado */
  const [comments, setComments] = useState<PostComment[] | null>(null);
  const [text, setText] = useState('');
  const [chosen, setReplying] = useState<PostComment | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setComments(await listComments(id));
  }, [id]);

  // En vivo: si llega un comentario que no tenemos, se pide la lista (respeta los bloqueos)
  const known = useRef(count);
  useEffect(() => {
    known.current = count;
  });
  useEffect(() => listenPosts((event) => {
    if (event.type === 'counts' && event.id === id && event.comments !== known.current) load().catch(() => {});
  }), [id, load]);

  const rows = useMemo(() => comments && threadRows(comments), [comments]);
  // si lo borran mientras se le responde, se deja de responder
  const replying = comments?.find((c) => c.id === chosen?.id) ?? null;

  /** El aviso en vivo trae la cuenta ya hecha: si ha llegado antes que la respuesta, no se cuenta dos veces */
  const counted = (before: number, by: number) => {
    if (known.current === before) onChange?.(by);
  };

  async function send() {
    const content = text.trim();
    if (!content || sending) return;
    if (!online) return setError(OFFLINE_ERROR);
    setSending(true);
    setError(null);
    const before = known.current;
    try {
      const comment = await addComment(id, content, replying?.id);
      // el aviso en vivo puede haberlo traído ya
      setComments((list) => [...(list ?? []).filter((c) => c.id !== comment.id), comment]);
      counted(before, 1);
      setText('');
      setReplying(null);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setSending(false);
  }

  /** Con sus respuestas */
  async function remove(comment: PostComment) {
    const before = known.current;
    const gone = withReplies(comments ?? [], comment.id);
    try {
      await deleteComment(comment.id);
      setComments((list) => {
        const all = withReplies(list ?? [], comment.id); // ha podido llegar alguna más
        return (list ?? []).filter((c) => !all.has(c.id));
      });
      counted(before, -gone.size);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
  }

  return { rows, load, text, setText, replying, setReplying, send, remove, error, setError };
}
