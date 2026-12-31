import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useOnline } from './useNetwork';
import { useAuth } from '@/context/Auth';
import { dropClips, openingClips, storedClips, takeWall } from '@/lib/clipStore';
import { friendlyError } from '@/lib/errors';
import { announceFirstPosts } from '@/lib/firstPosts';
import { readCache, writeCache } from '@/lib/local';
import { likeOffset } from '@/lib/likes';
import { takePreloaded } from '@/lib/preload';
import { PAGE, playerPosts, randomClips, randomPosts, refreshPosts, toggleLike, type Post } from '@/lib/posts';
import { listenLikes, listenPosts, listenViews, withPublished } from '@/lib/postsLive';
import { CLIPS_SEEN, POSTS_SEEN, markSeen, readSeen } from '@/lib/seen';
import { checkSessionError } from '@/lib/session';

/** Lo común a todas las listas de publicaciones: el Me gusta, quitar una y los cambios en vivo de las que se ven */
function usePostList(listening: boolean, initial: () => Post[]) {
  const [posts, setPosts] = useState<Post[]>(initial);
  const [error, setError] = useState<string | null>(null);

  const change = useCallback((id: string, edit: (post: Post) => Post) =>
    setPosts((current) => current.map((p) => (p.id === id ? edit(p) : p))), []);
  const remove = useCallback((id: string) => setPosts((current) => current.filter((p) => p.id !== id)), []);

  // los Me gusta de este teléfono, también sin conexión
  useEffect(() => listenLikes((id, result) => change(id, (p) => ({ ...p, ...result }))), [change]);

  // y las visualizaciones de lo que se ha visto en él
  useEffect(() => listenViews((id, views) => change(id, (p) => ({ ...p, views }))), [change]);

  useEffect(() => {
    if (!listening) return;
    return listenPosts((event) => {
      if (event.type === 'counts') {
        change(event.id, (p) => ({ ...p, likes: event.likes + likeOffset(event.id), comments: event.comments, views: event.views ?? p.views }));
      } else if (event.type === 'deleted') remove(event.id);
    });
  }, [listening, change, remove]);

  /** Me gusta al momento; si el servidor lo rechaza, vuelve a como estaba */
  const like = useCallback((post: Post) => toggleLike(post, (e) => setError(friendlyError(e))), []);

  return {
    posts, setPosts, error, setError, like, remove,
    /** se ha bloqueado a este jugador: sus publicaciones desaparecen */
    removeBy: useCallback((user: string) => setPosts((current) => current.filter((p) => p.author.id !== user)), []),
  };
}

/** Con la app este rato en segundo plano, al volver salen otras */
const STALE_MS = 30 * 60_000;
/** Si las primeras no llegan, cada cuánto se vuelven a pedir (después, siempre como la última) */
const RETRY_MS = [3000, 5000, 10000, 20000];

/** Al abrir la app la primera petición puede perderse sin dar error: mientras `waiting`, se insiste */
function useInsist(waiting: boolean, ask: () => void) {
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });
  useEffect(() => {
    if (!waiting) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        latest.current();
        wait();
      }, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
    };
    wait();
    return () => clearTimeout(timer);
  }, [waiting]);
}

/** Se ha vuelto a la app. `long`: tras tanto rato que toca enseñar otras publicaciones */
export function useAway(onReturn: (long: boolean) => void) {
  const latest = useRef(onReturn);
  useEffect(() => {
    latest.current = onReturn;
  });
  useEffect(() => {
    let left = 0;
    const state = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        left ||= Date.now();
        return;
      }
      const away = left ? Date.now() - left : 0;
      left = 0;
      latest.current(away > STALE_MS);
    });
    return () => state.remove();
  }, []);
}

// ---------- el muro de Inicio ----------
// Sale al azar: el sorteo lo hace el servidor (random_posts en db.sql) y se explica en algortimo_publicaciones.txt.

/** Las que salen de golpe al abrir la app y las que llegan cada vez al bajar */
const FIRST = 3;
const NEXT = 5;
/** Las primeras del muro, para verlas sin conexión */
const SAVED = 'posts-all';
const MAX_SAVED = 15;
/** Avisos de publicaciones nuevas que se recuerdan */
const MAX_FRESH = 20;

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
 * solo las pone al día. Salen otras al tirar hacia abajo (`reload`) o al volver a la app tras un rato. Las que se descargaron por adelantado
 * (preload.ts) o mientras se usaba la app (clipStore.ts) salen antes que nada. `atTop`: se está viendo el principio, y lo que acabas de publicar puede salir ahí sin mover lo que se lee
 */
export function useFeed(atTop: () => boolean) {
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

  /** Pone al día estas: las cuentas, y fuera las que ya no se pueden ver */
  const update = useCallback(async (ids: string[]) => {
    if (!online || !ids.length) return;
    try {
      const now = new Map((await refreshPosts(ids)).map((p) => [p.id, p]));
      setPosts((current) => current.flatMap((p) => now.get(p.id) ?? (ids.includes(p.id) ? [] : p)));
    } catch (e) {
      checkSessionError(e); // lo que se ve sigue valiendo
    }
  }, [online, setPosts]);
  /** Las que ya se ven */
  const refresh = useCallback(() => update(shown.current.slice(0, 200).map((p) => p.id)), [update]);

  /** Un sorteo nuevo desde el principio */
  const reload = useCallback(async () => {
    if (!owner) return;
    const saved = () => setPosts((current) => {
      if (current.length) return current;
      const ready = takePreloaded(owner, 'posts', false);
      return ready.length ? ready : readCache<Post[]>(owner, SAVED) ?? [];
    });
    if (!online) return saved();
    const mine = ++turn.current;
    // de las primeras puede haber varias peticiones a la vez: vale la que llegue antes. Después, la última que se pidió
    const first = started.current !== owner;
    const late = () => current.current !== owner || (first ? started.current === owner : mine !== turn.current);
    try {
      const ready = takePreloaded(owner, 'posts', true);
      // las que se han ido dejando listas mientras se usaba la app
      if (ready.length < FIRST) ready.push(...takeWall(owner).filter((p) => !ready.some((q) => q.id === p.id)));
      const early = ready.length >= FIRST;
      const drawn = apart(early ? ready : await randomPosts([], readSeen(owner, POSTS_SEEN), FIRST));
      if (late()) return;
      // se publicó antes de abrir esta pestaña: arriba también
      const batch = first ? withPublished(owner, drawn) : drawn;
      started.current = owner;
      turn.current++; // lo que siga en camino ya no cuenta
      setReady(true);
      announceFirstPosts(owner);
      setPosts(batch);
      setDone(drawn.length < FIRST);
      setFresh([]);
      setError(null);
      markSeen(owner, batch, POSTS_SEEN);
      writeCache(owner, SAVED, batch);
      if (early) update(batch.map((p) => p.id)); // son de hace unas horas
    } catch (e) {
      checkSessionError(e);
      if (late()) return;
      saved();
      setError(friendlyError(e));
    }
    setLoaded(true);
  }, [online, owner, update, setPosts, setError]);

  const enter = useCallback(() => {
    if (started.current === owner) refresh();
    else reload();
  }, [owner, refresh, reload]);
  useFocusEffect(enter);

  useInsist(!ready && online && !!owner, reload);

  // Al volver a la app: tras un rato, otras; si no, puede haberse perdido algún aviso en vivo
  useAway((long) => {
    if (long) reload();
    else enter();
  });

  useEffect(() => {
    if (!online || !owner) return;
    return listenPosts((event) => {
      const waits = () => setFresh((ids) => [event.id, ...ids.filter((id) => id !== event.id)].slice(0, MAX_FRESH));
      if (event.type === 'published') {
        if (atTop()) setPosts((current) => [event.post, ...current.filter((p) => p.id !== event.id)]);
        else waits();
      } else if (event.type === 'created' && event.author !== owner) waits();
      else if (event.type === 'deleted') setFresh((ids) => ids.filter((id) => id !== event.id));
    });
  }, [online, owner, atTop, setPosts]);

  /** Trae las recién publicadas y las pone arriba: por sorteo podrían no salir */
  const showFresh = useCallback(async () => {
    setFresh([]);
    try {
      const found = (await refreshPosts(fresh)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      setPosts((current) => [...found, ...current.filter((p) => !found.some((q) => q.id === p.id))]);
      markSeen(owner, found, POSTS_SEEN);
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
      const batch = await randomPosts(have, readSeen(owner, POSTS_SEEN).filter((id) => !have.includes(id)), NEXT);
      if (mine === turn.current) {
        setPosts((current) =>
          [...current, ...apart(batch.filter((p) => !current.some((q) => q.id === p.id)), current.at(-1)?.author.id)]);
        setDone(batch.length < NEXT);
        setError(null);
        markSeen(owner, batch, POSTS_SEEN);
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

// ---------- Clips ----------

/** Los que llegan cada vez */
const CLIPS = 6;

/** Los videos de todos, al azar como el muro y sin repetir ninguno. Primero, los que se quedaron sin ver la última vez (clipStore.ts) y los que
 *  se descargaron por adelantado (preload.ts), también sin conexión; si no hay, se piden al abrir la app, que se abre aquí. Al bajar, más. `watching`: la posición del que se ve */
export function useClips(watching: number) {
  const { session } = useAuth();
  const owner = session?.user.id ?? '';
  const online = useOnline();
  const { posts, setPosts, error, setError, like, remove, removeBy } = usePostList(online && !!owner, () => []);
  const [loaded, setLoaded] = useState(false);
  const [done, setDone] = useState(false);
  const turn = useRef(0);
  const asking = useRef(false);
  const started = useRef(false); // ya han llegado los primeros

  /** `fresh`: otros, desde el principio. `kept`: antes que nada, los que ya están en el teléfono */
  const load = useCallback(async (fresh: boolean, kept = !started.current) => {
    if (!owner) return;
    const ready = fresh ? takePreloaded(owner, 'clips', online) : [];
    // los que se quedaron sin ver la última vez
    if (fresh && (kept || !online)) {
      ready.unshift(...openingClips(owner, online).filter((p) => !ready.some((q) => q.id === p.id)));
    }
    if (ready.length) {
      const ids = ready.map((p) => p.id);
      const first = !started.current;
      started.current = true;
      asking.current = false;
      turn.current++; // lo que siga en camino ya no cuenta
      setPosts(first ? withPublished(owner, ready).filter((p) => p.video_url) : ready);
      setDone(false);
      setLoaded(true);
      setError(null);
      if (!online) return;
      announceFirstPosts(owner);
      // son de hace unas horas: se ponen al día sin hacer esperar
      try {
        const asked = [...new Set([...ids, ...storedClips(owner)])];
        const now = new Map((await refreshPosts(asked)).map((p) => [p.id, p]));
        dropClips(owner, asked.filter((id) => !now.has(id)));
        setPosts((current) => current.flatMap((p) => now.get(p.id) ?? (ids.includes(p.id) ? [] : p)));
      } catch (e) {
        checkSessionError(e);
      }
      return;
    }
    if (!online || (asking.current && !fresh)) return;
    const mine = ++turn.current;
    // de los primeros puede haber varias peticiones a la vez: vale la que llegue antes. Después, la última que se pidió
    const first = !started.current;
    const late = () => (first ? started.current : mine !== turn.current);
    asking.current = true;
    try {
      const have = fresh ? [] : posts.map((p) => p.id);
      const batch = await randomClips(have, readSeen(owner, CLIPS_SEEN).filter((id) => !have.includes(id)), CLIPS);
      if (late()) return;
      if (first) {
        started.current = true;
        turn.current++; // lo que siga en camino ya no cuenta
      }
      announceFirstPosts(owner);
      asking.current = false;
      setPosts((current) => (fresh ? (first ? withPublished(owner, apart(batch)).filter((p) => p.video_url) : apart(batch))
        : [...current, ...apart(batch.filter((p) => !current.some((q) => q.id === p.id)), current.at(-1)?.author.id)]));
      setDone(batch.length < CLIPS);
      setLoaded(true);
      setError(null);
    } catch (e) {
      checkSessionError(e);
      if (late()) return;
      asking.current = false;
      setError(friendlyError(e));
    }
  }, [online, owner, posts, setPosts, setError]);

  // al entrar por primera vez, y al volver si no habían llegado. Sin useFocusEffect: al abrir la app no avisa hasta que algo más cambia, y los clips
  // no salían hasta el primer reintento, 3 segundos después. Si se ha abierto otra pantalla (desde un aviso), esperan a que se entre
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused || loaded) return;
    const timer = setTimeout(() => load(true), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` cambia con cada clip: solo importa si se puede pedir
  }, [focused, loaded, online, owner]);
  useInsist(focused && !loaded && online && !!owner, () => load(true));

  const place = useRef(watching);
  useEffect(() => {
    place.current = watching;
  }, [watching]);

  // el que acabas de publicar, detrás del que se está viendo: así no lo quita de delante
  useEffect(() => listenPosts((event) => {
    if (event.type === 'deleted') dropClips(owner, [event.id]);
    if (event.type !== 'published' || !event.post.video_url) return;
    const next = place.current + 1;
    setPosts((current) => {
      const rest = current.filter((p) => p.id !== event.id);
      return [...rest.slice(0, next), event.post, ...rest.slice(next)];
    });
  }), [setPosts, owner]);

  return {
    posts, error, like, remove, removeBy,
    /** `kept`: con los que ya están en el teléfono, que salen en el acto */
    reload: (kept?: boolean) => load(true, kept),
    loadMore: () => { if (loaded && !done) load(false); },
    /** ya han llegado los primeros, aunque sean ninguno */
    loaded,
    /** no quedan más: detrás del último ya no viene ninguno */
    done,
    /** lo que el jugador ha mirado de verdad: saldrá menos la próxima vez */
    watched: useCallback((id: string) => markSeen(owner, [{ id }], CLIPS_SEEN), [owner]),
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
