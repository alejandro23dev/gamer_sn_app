import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useOnline } from './useNetwork';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { readCache, writeCache } from '@/lib/local';
import { PAGE, feedPosts, likePost, type FeedScope, type Post } from '@/lib/posts';
import { listenPosts } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';

/**
 * Las publicaciones del muro. Al abrir se ve al instante lo último guardado en el teléfono y se actualiza desde el servidor
 * al enfocar la pantalla; las páginas siguientes se piden con loadMore. Sin conexión se ve lo guardado.
 * Si está `enabled` en false no pide nada (la lista del otro alcance, mientras no se mira).
 */
export function useFeed(scope: FeedScope, enabled = true) {
  const { session } = useAuth();
  const owner = session?.user.id ?? '';
  const online = useOnline();
  const key = `posts-${scope}`;
  const [posts, setPosts] = useState<Post[]>(() => readCache<Post[]>(owner, key) ?? []);
  const [done, setDone] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  // publicaciones nuevas de otros que aún no se han traído (sale el aviso «Nuevas publicaciones»)
  const [fresh, setFresh] = useState(0);
  const latest = useRef(0);

  // al cambiar de cuenta o de alcance, lo guardado de ese (se ajusta al dibujar, sin esperar a un efecto)
  const [shown, setShown] = useState(`${owner}|${key}`);
  if (shown !== `${owner}|${key}`) {
    setShown(`${owner}|${key}`);
    setPosts(readCache<Post[]>(owner, key) ?? []);
    setDone(false);
    setError(null);
    setLoaded(false);
    setFresh(0);
  }

  const reload = useCallback(async () => {
    if (!online || !owner || !enabled) return;
    const ticket = ++latest.current;
    try {
      const page = await feedPosts(scope);
      if (ticket !== latest.current) return; // llegó una petición más nueva
      setPosts((current) => {
        if (page.length < PAGE) return page;
        // se conservan las páginas siguientes que ya se habían pedido (más antiguas que lo recién descargado)
        const oldest = Date.parse(page[page.length - 1].created_at);
        return [...page, ...current.filter((p) => Date.parse(p.created_at) < oldest && !page.some((q) => q.id === p.id))];
      });
      if (page.length < PAGE) setDone(true);
      writeCache(owner, key, page);
      setError(null);
      setLoaded(true);
      setFresh(0);
    } catch (e) {
      checkSessionError(e);
      if (ticket === latest.current) {
        setError(friendlyError(e));
        setLoaded(true);
      }
    }
  }, [online, owner, enabled, scope, key]);

  useFocusEffect(useCallback(() => void reload(), [reload]));

  // Al volver a la app tras un rato, puede haberse perdido algún aviso en vivo
  useEffect(() => {
    if (!enabled) return;
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') reload();
    });
    return () => state.remove();
  }, [enabled, reload]);

  // En vivo: las cuentas de Me gusta y comentarios cambian al momento, y se avisa de lo nuevo y de lo borrado
  useEffect(() => {
    if (!enabled || !online || !owner) return;
    return listenPosts((event) => {
      if (event.type === 'counts') {
        setPosts((current) => current.map((p) => (p.id === event.id ? { ...p, likes: event.likes, comments: event.comments } : p)));
      } else if (event.type === 'deleted') {
        setPosts((current) => current.filter((p) => p.id !== event.id));
      } else if (event.type === 'published') {
        setPosts((current) => [event.post, ...current.filter((p) => p.id !== event.id)]);
      } else if (event.author !== owner && scope === 'all') {
        setFresh((n) => n + 1);
      }
    });
  }, [enabled, online, owner, scope]);

  const loadMore = useCallback(async () => {
    const last = posts[posts.length - 1];
    if (!online || !enabled || !last || done || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await feedPosts(scope, last);
      setPosts((current) => [...current, ...page.filter((p) => !current.some((q) => q.id === p.id))]);
      setDone(page.length < PAGE);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setLoadingMore(false);
  }, [posts, online, enabled, scope, done, loadingMore]);

  const change = useCallback((id: string, edit: (post: Post) => Post) =>
    setPosts((current) => current.map((p) => (p.id === id ? edit(p) : p))), []);

  /** Me gusta al momento; si el servidor lo rechaza, vuelve a como estaba */
  const like = useCallback(async (post: Post) => {
    const want = !post.liked;
    change(post.id, (p) => ({ ...p, liked: want, likes: p.likes + (want ? 1 : -1) }));
    try {
      const result = await likePost(post.id, want);
      change(post.id, (p) => ({ ...p, liked: result.liked, likes: result.likes }));
    } catch (e) {
      checkSessionError(e);
      change(post.id, (p) => ({ ...p, liked: post.liked, likes: post.likes }));
      setError(friendlyError(e));
    }
  }, [change]);

  return {
    posts,
    /** la primera descarga está en marcha y aún no hay nada que enseñar */
    loading: online && !loaded && posts.length === 0,
    done,
    loadingMore,
    fresh,
    error,
    reload,
    loadMore,
    like,
    remove: useCallback((id: string) => setPosts((current) => current.filter((p) => p.id !== id)), []),
    /** se ha bloqueado a este jugador: sus publicaciones desaparecen */
    removeBy: useCallback((user: string) => setPosts((current) => current.filter((p) => p.author.id !== user)), []),
  };
}
