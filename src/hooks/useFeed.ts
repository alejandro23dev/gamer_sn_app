import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useOnline } from './useNetwork';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { announceFirstPosts } from '@/lib/firstPosts';
import { readCache, writeCache } from '@/lib/local';
import { PAGE, likePost, playerPosts, randomPosts, refreshPosts, type Post } from '@/lib/posts';
import { listenPosts } from '@/lib/postsLive';
import { checkSessionError } from '@/lib/session';

/** Lo común a todas las listas de publicaciones: el Me gusta, quitar una y los cambios en vivo de las que se ven */
function usePostList(listening: boolean, initial: () => Post[]) {
  const [posts, setPosts] = useState<Post[]>(initial);
  const [error, setError] = useState<string | null>(null);

  const change = useCallback((id: string, edit: (post: Post) => Post) =>
    setPosts((current) => current.map((p) => (p.id === id ? edit(p) : p))), []);
  const remove = useCallback((id: string) => setPosts((current) => current.filter((p) => p.id !== id)), []);

  useEffect(() => {
    if (!listening) return;
    return listenPosts((event) => {
      if (event.type === 'counts') change(event.id, (p) => ({ ...p, likes: event.likes, comments: event.comments }));
      else if (event.type === 'liked') change(event.id, (p) => ({ ...p, liked: event.liked, likes: event.likes }));
      else if (event.type === 'deleted') remove(event.id);
    });
  }, [listening, change, remove]);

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
    posts, setPosts, error, setError, like, remove,
    /** se ha bloqueado a este jugador: sus publicaciones desaparecen */
    removeBy: useCallback((user: string) => setPosts((current) => current.filter((p) => p.author.id !== user)), []),
  };
}

// ---------- el muro de Inicio ----------
// Sale al azar: el sorteo lo hace el servidor (random_posts en db.sql) y se explica en algortimo_publicaciones.txt.

/** Las que salen de golpe al abrir la app y las que llegan cada vez al bajar */
const FIRST = 3;
const NEXT = 5;
/** Las últimas que ya has visto, que salen mucho menos. Solo se apuntan en el teléfono */
const MAX_SEEN = 200;
const SEEN = 'posts-seen';
/** Las primeras del muro, para verlas sin conexión */
const SAVED = 'posts-all';
const MAX_SAVED = 15;
/** Con la app este rato en segundo plano, al volver salen otras */
const STALE_MS = 30 * 60_000;
/** Si las primeras no llegan, cada cuánto se vuelven a pedir (después, siempre como la última) */
const RETRY_MS = [3000, 5000, 10000, 20000];
/** Avisos de publicaciones nuevas que se recuerdan */
const MAX_FRESH = 20;

const readSeen = (owner: string) => readCache<string[]>(owner, SEEN) ?? [];

function markSeen(owner: string, batch: Post[]) {
  const ids = batch.map((p) => p.id);
  if (ids.length) writeCache(owner, SEEN, [...ids, ...readSeen(owner).filter((id) => !ids.includes(id))].slice(0, MAX_SEEN));
}

/** Que no salgan dos seguidas del mismo autor, si hay otra que poner en medio. `last`: el autor de la última que ya se ve */
function apart(batch: Post[], last?: string) {
  const rest = [...batch];
  const result: Post[] = [];
  while (rest.length) {
    const other = rest.findIndex((p) => p.author.id !== last);
    const [next] = rest.splice(Math.max(other, 0), 1);
    result.push(next);
    last = next.author.id;
  }
  return result;
}

/**
 * El muro. Al abrir la app salen 3 al azar y, al bajar, más (loadMore), sin repetir ninguna. Volver a la pantalla no las cambia:
 * solo las pone al día. Salen otras al tirar hacia abajo (`reload`) o al volver a la app tras un rato.
 */
export function useFeed() {
  const { session } = useAuth();
  const owner = session?.user.id ?? '';
  const online = useOnline();
  const { posts, setPosts, error, setError, like, remove, removeBy } = usePostList(online && !!owner, () => []);
  const [loaded, setLoaded] = useState(false);
  const [done, setDone] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // publicaciones nuevas de otros que aún no se han traído (sale el aviso «Nuevas publicaciones»)
  const [fresh, setFresh] = useState<string[]>([]);
  const turn = useRef(0);
  const asking = useRef(false);
  const started = useRef(''); // la cuenta para la que ya han llegado las primeras
  const [ready, setReady] = useState(false); // lo mismo, para dibujar
  const shown = useRef<Post[]>([]);
  const current = useRef(owner); // para no enseñar lo que pidió otra cuenta

  // al cambiar de cuenta se empieza de cero (se ajusta al dibujar, sin esperar a un efecto)
  const [account, setAccount] = useState(owner);
  if (account !== owner) {
    setAccount(owner);
    setPosts([]);
    setLoaded(false);
    setReady(false);
    setDone(false);
    setFresh([]);
    setError(null);
  }

  useEffect(() => {
    shown.current = posts;
  }, [posts]);
  useEffect(() => {
    current.current = owner;
  }, [owner]);

  /** Un sorteo nuevo desde el principio */
  const reload = useCallback(async () => {
    if (!owner) return;
    const saved = () => setPosts((current) => (current.length ? current : readCache<Post[]>(owner, SAVED) ?? []));
    if (!online) return saved();
    const mine = ++turn.current;
    // de las primeras puede haber varias peticiones a la vez: vale la que llegue antes. Después, la última que se pidió
    const first = started.current !== owner;
    const late = () => current.current !== owner || (first ? started.current === owner : mine !== turn.current);
    try {
      const batch = apart(await randomPosts([], readSeen(owner), FIRST));
      if (late()) return;
      started.current = owner;
      turn.current++; // lo que siga en camino ya no cuenta
      setReady(true);
      announceFirstPosts(owner);
      setPosts(batch);
      setDone(batch.length < FIRST);
      setFresh([]);
      setError(null);
      markSeen(owner, batch);
      writeCache(owner, SAVED, batch);
    } catch (e) {
      checkSessionError(e);
      if (late()) return;
      saved();
      setError(friendlyError(e));
    }
    setLoaded(true);
  }, [online, owner, setPosts, setError]);

  /** Pone al día las que ya se ven: las cuentas, y fuera las que ya no se pueden ver */
  const refresh = useCallback(async () => {
    const ids = shown.current.slice(0, 200).map((p) => p.id);
    if (!online || !ids.length) return;
    try {
      const now = new Map((await refreshPosts(ids)).map((p) => [p.id, p]));
      setPosts((current) => current.flatMap((p) => now.get(p.id) ?? (ids.includes(p.id) ? [] : p)));
    } catch (e) {
      checkSessionError(e); // lo que se ve sigue valiendo
    }
  }, [online, setPosts]);

  const enter = useCallback(() => {
    if (started.current === owner) refresh();
    else reload();
  }, [owner, refresh, reload]);
  useFocusEffect(enter);

  // Al abrir la app la primera petición puede perderse sin dar error: se insiste hasta que lleguen
  useEffect(() => {
    if (ready || !online || !owner) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        reload();
        wait();
      }, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
    };
    wait();
    return () => clearTimeout(timer);
  }, [ready, online, owner, reload]);

  // Al volver a la app: tras un rato, otras; si no, puede haberse perdido algún aviso en vivo
  const left = useRef(0);
  useEffect(() => {
    const state = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        left.current ||= Date.now();
        return;
      }
      const away = left.current ? Date.now() - left.current : 0;
      left.current = 0;
      if (away > STALE_MS) reload();
      else enter();
    });
    return () => state.remove();
  }, [enter, reload]);

  useEffect(() => {
    if (!online || !owner) return;
    return listenPosts((event) => {
      if (event.type === 'published') setPosts((current) => [event.post, ...current.filter((p) => p.id !== event.id)]);
      else if (event.type === 'created' && event.author !== owner) {
        setFresh((ids) => [event.id, ...ids.filter((id) => id !== event.id)].slice(0, MAX_FRESH));
      } else if (event.type === 'deleted') setFresh((ids) => ids.filter((id) => id !== event.id));
    });
  }, [online, owner, setPosts]);

  /** Trae las recién publicadas y las pone arriba: por sorteo podrían no salir */
  const showFresh = useCallback(async () => {
    setFresh([]);
    try {
      const found = (await refreshPosts(fresh)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      setPosts((current) => [...found, ...current.filter((p) => !found.some((q) => q.id === p.id))]);
      markSeen(owner, found);
    } catch (e) {
      checkSessionError(e);
      setFresh(fresh);
      setError(friendlyError(e));
    }
  }, [fresh, owner, setPosts, setError]);

  const loadMore = useCallback(async () => {
    if (!online || started.current !== owner || done || asking.current) return;
    asking.current = true;
    setLoadingMore(true);
    const mine = turn.current;
    try {
      const have = shown.current.map((p) => p.id);
      const batch = await randomPosts(have, readSeen(owner).filter((id) => !have.includes(id)), NEXT);
      if (mine === turn.current) {
        setPosts((current) =>
          [...current, ...apart(batch.filter((p) => !current.some((q) => q.id === p.id)), current.at(-1)?.author.id)]);
        setDone(batch.length < NEXT);
        setError(null);
        markSeen(owner, batch);
        if (have.length < MAX_SAVED) writeCache(owner, SAVED, [...shown.current, ...batch].slice(0, MAX_SAVED));
      }
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    asking.current = false;
    setLoadingMore(false);
  }, [online, owner, done, setPosts, setError]);

  return {
    posts, error, done, loadingMore, like, remove, removeBy, reload, loadMore, showFresh,
    /** la primera descarga está en marcha y aún no hay nada que enseñar */
    loading: online && !loaded && posts.length === 0,
    fresh: fresh.length,
  };
}

// ---------- las de un jugador ----------

/**
 * Las publicaciones de un jugador (tú u otro), de la más nueva a la más antigua. Las tuyas se guardan en el teléfono para verlas
 * sin conexión. Con `enabled` en false no pide nada (mientras no se mira su pestaña).
 */
export function usePlayerPosts(user: string, enabled = true) {
  const { session } = useAuth();
  const owner = session?.user.id ?? '';
  const online = useOnline();
  const own = user === owner;
  const { posts, setPosts, error, setError, like, remove, removeBy } = usePostList(enabled && online && !!owner,
    () => (own ? readCache<Post[]>(owner, 'posts-mine') : null) ?? []);
  const [loaded, setLoaded] = useState(false);
  const [done, setDone] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!online || !owner || !enabled) return;
    const ticket = ++latest.current;
    try {
      const page = await playerPosts(user);
      if (ticket !== latest.current) return; // llegó una petición más nueva
      setPosts((current) => {
        if (page.length < PAGE) return page;
        // se conservan las páginas siguientes que ya se habían pedido (más antiguas que lo recién descargado)
        const oldest = Date.parse(page[page.length - 1].created_at);
        return [...page, ...current.filter((p) => Date.parse(p.created_at) < oldest && !page.some((q) => q.id === p.id))];
      });
      if (page.length < PAGE) setDone(true);
      if (own) writeCache(owner, 'posts-mine', page);
      setError(null);
    } catch (e) {
      checkSessionError(e);
      if (ticket !== latest.current) return;
      setError(friendlyError(e));
    }
    setLoaded(true);
  }, [online, owner, enabled, user, own, setPosts, setError]);

  useFocusEffect(useCallback(() => void reload(), [reload]));

  useEffect(() => {
    if (!enabled || !online) return;
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') reload();
    });
    const stop = listenPosts((event) => {
      if (event.type === 'published' && own) setPosts((current) => [event.post, ...current.filter((p) => p.id !== event.id)]);
      else if (event.type === 'created' && event.author === user && !own) reload();
    });
    return () => {
      state.remove();
      stop();
    };
  }, [enabled, online, own, user, reload, setPosts]);

  const loadMore = useCallback(async () => {
    const last = posts[posts.length - 1];
    if (!online || !enabled || !last || done || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await playerPosts(user, last);
      setPosts((current) => [...current, ...page.filter((p) => !current.some((q) => q.id === p.id))]);
      setDone(page.length < PAGE);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setLoadingMore(false);
  }, [posts, online, enabled, user, done, loadingMore, setPosts, setError]);

  return { posts, error, loadingMore, like, remove, removeBy, loadMore, loading: online && !loaded && posts.length === 0 };
}
