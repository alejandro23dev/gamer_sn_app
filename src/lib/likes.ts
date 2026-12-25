// Los Me gusta esperan un poco antes de ir al servidor: en pantalla cambian al momento, pero la petición sale entre 3 y 5 segundos
// después del último toque. Si en ese rato se deja como estaba, no se pide nada. La espera es al azar para que los de muchos
// jugadores no lleguen a la vez. Si la app se va a segundo plano o se cierra la sesión, salen en el acto.
import { AppState } from 'react-native';

import type { Post } from './posts';
import { announceLiked } from './postsLive';

const MIN_WAIT = 3000;
const MAX_WAIT = 5000;

type Result = { liked: boolean; likes: number };
type Send = (id: string, like: boolean) => Promise<Result>;

type Pending = {
  /** lo que tiene el servidor, que se sepa */
  saved: boolean;
  /** lo que se ve en pantalla */
  want: boolean;
  /** la última cuenta que se ha enseñado */
  likes: number;
  /** lo que se está mandando ahora */
  sending: boolean | null;
  job: Promise<void> | null;
  timer?: ReturnType<typeof setTimeout>;
  send: Send;
  onError: (error: unknown) => void;
};

const pending = new Map<string, Pending>();

/** Da o quita el Me gusta: se ve ya en todas las pantallas y se manda después */
export function queueLike(post: Post, send: Send, onError: (error: unknown) => void) {
  const want = !post.liked;
  const likes = Math.max(0, post.likes + (want ? 1 : -1));
  const entry = pending.get(post.id) ?? { saved: post.liked, want, likes, sending: null, job: null, send, onError };
  clearTimeout(entry.timer);
  entry.timer = undefined;
  Object.assign(entry, { want, likes, send, onError });
  pending.set(post.id, entry);
  // vuelve a estar como en el servidor: no hay nada que pedir
  if (want === entry.saved && entry.sending === null) pending.delete(post.id);
  else entry.timer = setTimeout(() => { flush(post.id); }, MIN_WAIT + Math.random() * (MAX_WAIT - MIN_WAIT));
  announceLiked(post.id, { liked: want, likes });
}

async function run(id: string, entry: Pending) {
  const like = entry.want;
  entry.sending = like;
  let result: Result | null = null;
  let error: unknown;
  try {
    result = await entry.send(id, like);
    entry.saved = result.liked;
  } catch (e) {
    error = e;
  }
  entry.sending = null;
  entry.job = null;
  if (pending.get(id) !== entry) return; // se cerró la sesión mientras tanto
  if (entry.want !== like) {
    // se ha vuelto a tocar mientras se mandaba: su propia espera lo mandará, si todavía hace falta
    if (entry.want === entry.saved) {
      clearTimeout(entry.timer);
      pending.delete(id);
    }
    return;
  }
  clearTimeout(entry.timer);
  pending.delete(id);
  if (result) announceLiked(id, result);
  else {
    // no se pudo: vuelve a como estaba
    if (entry.want !== entry.saved) announceLiked(id, { liked: entry.saved, likes: Math.max(0, entry.likes + (entry.saved ? 1 : -1)) });
    entry.onError(error);
  }
}

/** Manda ya el de esta publicación, si está esperando. Nunca hay dos peticiones de la misma a la vez */
export async function flush(id: string) {
  const entry = pending.get(id);
  if (!entry) return;
  clearTimeout(entry.timer);
  entry.timer = undefined;
  if (entry.job) await entry.job;
  if (pending.get(id) !== entry || entry.want === entry.saved) return;
  entry.job ??= run(id, entry);
  await entry.job;
}

/** Manda ya todos los que esperan */
export const flushLikes = async () => {
  await Promise.all([...pending.keys()].map(flush));
};

/** Al salir de la cuenta: lo que quede no se puede mandar con la de otro jugador */
export function clearLikes() {
  pending.forEach((entry) => clearTimeout(entry.timer));
  pending.clear();
}

/** Lo que hay que sumar a una cuenta que llega en vivo: el Me gusta de aquí que el servidor aún no sabe */
export function likeOffset(id: string) {
  const entry = pending.get(id);
  return entry ? Number(entry.want) - Number(entry.sending ?? entry.saved) : 0;
}

/** Una publicación recién descargada, con el Me gusta que aún no se ha mandado */
export function withPendingLike<T extends Post | null>(post: T): T {
  const entry = post && pending.get(post.id);
  if (!post || !entry || entry.want === post.liked) return post;
  return { ...post, liked: entry.want, likes: Math.max(0, post.likes + (entry.want ? 1 : -1)) };
}

// en segundo plano el teléfono puede parar los relojes o cerrar la app
AppState.addEventListener('change', (state) => {
  if (state === 'background') flushLikes();
});
