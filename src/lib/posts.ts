// Publicaciones del muro: texto y, si se quiere, UNA foto o UN video. El texto, los Me gusta y los comentarios viven en Supabase
// (db.sql, sección PUBLICACIONES); la foto o el video viven en tu hosting (carpeta hosting/ del proyecto) y en la base de datos
// solo está su dirección. Subir una foto: reducirla en el teléfono, mandarla a upload.php con la sesión del jugador, y publicar
// con la dirección que devuelve. Un video son dos archivos: su portada, que se sube como cualquier foto, y el video, que va detrás a
// trozos (upload-video.php). Prepararlo en el teléfono es cosa de video.ts.
import { File, FileMode } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { unwrap } from './api';
import { UploadError } from './errors';
import { queueLike, withPendingLike } from './likes';
import { checkSessionError } from './session';
import { supabase } from './supabase';
import type { Game, Player } from './types';
import type { Mention } from './userMentions';
import { readyVideo, type PickedImage, type PickedMedia } from './video';

/** Dónde está upload.php, con la barra final (EXPO_PUBLIC_UPLOAD_URL en .env). Vacío: no se pueden subir fotos */
const UPLOAD_URL = (process.env.EXPO_PUBLIC_UPLOAD_URL ?? '').trim().replace(/\/*$/, '/').replace(/^\/$/, '');
export const photosEnabled = UPLOAD_URL !== '';

export const MAX_POST = 500;
export const MAX_COMMENT = 300;
/** Cuántas publicaciones de un jugador llegan de una vez */
export const PAGE = 15;
/** Lado más largo de la foto que se sube, en píxeles. El hosting la vuelve a reducir si hiciera falta */
const MAX_SIDE = 1600;
const UPLOAD_TIMEOUT = 45000;
/** Quitar una foto es una petición pequeña: si el hosting no contesta, no se hace esperar a quien elimina */
const REMOVE_TIMEOUT = 10000;
/** Los videos se suben a trozos de este tamaño (upload-video.php admite hasta 4 MB) */
const CHUNK = 2 * 1024 * 1024;
/** Lo mismo que `max_video_bytes` en hosting/config.php */
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
/** Veces seguidas que se insiste con un trozo si falla la conexión, y lo que se espera entre una y otra */
const CHUNK_TRIES = 4;
const CHUNK_WAIT = 2000;

export type PostAuthor = Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'platform' | 'pro_until'>;

export type PostGame = Pick<Game, 'id' | 'title'>;

export type Post = {
  id: string;
  content: string;
  /** la foto o, si hay video, su portada */
  image_url: string | null;
  /** no viene en lo guardado por versiones anteriores ni si falta actualizar db.sql */
  video_url?: string | null;
  created_at: string;
  author: PostAuthor;
  likes: number;
  comments: number;
  /** cuántos jugadores han visto el video. No viene en lo guardado por versiones anteriores ni si falta actualizar db.sql */
  views?: number;
  liked: boolean;
  mine: boolean;
  /** el amigo etiquetado. No viene en lo guardado por versiones anteriores ni si falta actualizar db.sql */
  friend?: PostAuthor | null;
  /** el juego etiquetado. Tampoco viene en lo guardado por versiones anteriores ni si falta actualizar db.sql */
  game?: PostGame | null;
};

/** Quién sale arriba en una publicación: su autor y el amigo etiquetado */
export const postPeople = (post: Post) => (post.friend ? [post.author.id, post.friend.id] : [post.author.id]);

export type PostComment = {
  id: number;
  post_id: string;
  /** el comentario al que responde. No viene si falta actualizar db.sql */
  parent_id?: number | null;
  content: string;
  created_at: string;
  author: PostAuthor;
  /** los amigos que menciona. No viene si falta actualizar db.sql */
  mentions?: Mention[];
  mine: boolean;
};

async function call<T>(request: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>) {
  try {
    return unwrap(await request) as T;
  } catch (e) {
    checkSessionError(e); // otro dispositivo tomó la cuenta
    throw e;
  }
}

/** Lo máximo que se espera una lista. Una petición puede quedarse sin respuesta ni error (pasa al abrir la app): sin esto, para siempre */
const LIST_TIMEOUT = 15000;

function limited<T>(request: Promise<T>) {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Network request failed')), LIST_TIMEOUT);
  });
  return Promise.race([request, late]).finally(() => clearTimeout(timer));
}

/**
 * El muro: `limit` publicaciones al azar, con más papeletas para lo que te puede interesar (algortimo_publicaciones.txt).
 * `exclude`: las que ya están en pantalla; `seen`: las que viste otras veces. Si llegan menos de `limit`, no quedan más
 */
export const randomPosts = async (exclude: string[], seen: string[], limit: number) =>
  (await limited(call<Post[]>(supabase.rpc('random_posts', { p_exclude: exclude, p_seen: seen, p_limit: limit })))).map(withPendingLike);

/** Lo mismo, solo con las que tienen video: la pestaña Clips */
export const randomClips = async (exclude: string[], seen: string[], limit: number) =>
  (await limited(call<Post[]>(supabase.rpc('random_posts', { p_exclude: exclude, p_seen: seen, p_limit: limit, p_clips: true })))).map(withPendingLike);

/** Cómo están ahora estas publicaciones (hasta 200). Las que no vuelven ya no se pueden ver */
export const refreshPosts = async (ids: string[]) =>
  (await limited(call<Post[]>(supabase.rpc('refresh_posts', { p_ids: ids })))).map(withPendingLike);

/** Una página de las de un jugador, de la más nueva a la más antigua. Para la siguiente, la última que ya se tiene. El servidor da 30 como mucho */
export const playerPosts = async (user: string, after?: Post, limit = PAGE) =>
  (await limited(call<Post[]>(supabase.rpc('player_posts', {
    p_user: user, p_before: after?.created_at ?? null, p_before_id: after?.id ?? null, p_limit: limit,
  })))).map(withPendingLike);

/** null: ya no existe o no puedes verla */
export const getPost = async (id: string) => withPendingLike(await call<Post | null>(supabase.rpc('get_post', { p_id: id })));

/** Se la manda a un amigo por el chat de la app. El servidor comprueba que sois amigos y los límites de envío */
export const sharePost = (friend: string, id: string) =>
  call<void>(supabase.rpc('share_post', { p_friend: friend, p_post: id }));

const sendLike = (id: string, like: boolean) =>
  call<{ liked: boolean; likes: number }>(supabase.rpc('toggle_like', { p_post: id, p_like: like }));

/** Da o quita el Me gusta. Se ve al momento en todas las pantallas (postsLive); la petición espera unos segundos (likes.ts) */
export const toggleLike = (post: Post, onError: (error: unknown) => void) => queueLike(post, sendLike, onError);

export type ViewCount = { id: string; views: number };

/** Apunta que ha visto estos videos, hasta 100 (views.ts). Devuelve cuántas visualizaciones llevan */
export const sendViews = (ids: string[]) => limited(call<ViewCount[]>(supabase.rpc('add_views', { p_posts: ids })));

/** Quién ha dado Me gusta y cuándo */
export type Liker = PostAuthor & { is_online: boolean; liked_at: string };
export const LIKERS_PAGE = 30;

/** Del más reciente al más antiguo. Para los siguientes, el último que ya se tiene */
export const listLikers = (id: string, after?: Liker) =>
  call<Liker[]>(supabase.rpc('post_likers', {
    p_post: id, p_before: after?.liked_at ?? null, p_before_id: after?.id ?? null, p_limit: LIKERS_PAGE,
  }));

export const listComments = (id: string) => call<PostComment[]>(supabase.rpc('list_post_comments', { p_post: id }));

export const addComment = (id: string, content: string, parent?: number) =>
  call<PostComment>(supabase.rpc('add_comment', { p_post: id, p_content: content, ...(parent && { p_parent: parent }) }));

export const deleteComment = (id: number) => call<void>(supabase.rpc('delete_comment', { p_id: id }));

/** Borra la publicación y, si tenía foto o video, los quita en el acto del hosting */
export async function deletePost(id: string) {
  const url = await call<string | null>(supabase.rpc('delete_post', { p_id: id }));
  if (url) await removeImage(url);
}

// ---------- fotos y videos ----------

/** La foto reducida y en JPEG: de varios MB a unos cientos de KB, para que suba pronto y ocupe poco */
async function shrink({ uri, width, height }: PickedImage) {
  const context = ImageManipulator.manipulate(uri);
  // sin las medidas no se sabe si hace falta reducir: el hosting la reduce
  if (Math.max(width, height) > MAX_SIDE) context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const rendered = await context.renderAsync();
  return (await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG })).uri;
}

type HostingAnswer = { ok?: boolean; error?: string; url?: string; received?: number };

/** `signal`: para cancelarla desde fuera */
async function hostingCall(file: string, body: FormData | Uint8Array<ArrayBuffer>, timeout = UPLOAD_TIMEOUT, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new UploadError('unauthorized');
  const abort = new AbortController();
  const stop = () => abort.abort();
  const timer = setTimeout(stop, timeout);
  signal?.addEventListener('abort', stop);
  try {
    // con un formulario, sin Content-Type: fetch pone el suyo, con el límite entre campos
    const type = body instanceof FormData ? undefined : { 'Content-Type': 'application/octet-stream' };
    const response = await fetch(UPLOAD_URL + file, {
      method: 'POST', headers: { 'X-Access-Token': token, ...type }, body, signal: abort.signal,
    });
    const answer = (await response.json().catch(() => null)) as HostingAnswer | null;
    if (!response.ok || !answer?.ok) {
      if (__DEV__) console.warn('[hosting]', file.split('?')[0], response.status, answer?.error ?? 'sin respuesta válida');
      throw new UploadError(answer?.error ?? 'failed');
    }
    return answer;
  } catch (e) {
    // si se corta por el tiempo, es un fallo de conexión
    if (abort.signal.aborted && !signal?.aborted) throw new Error('Network request failed');
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Sube la foto al hosting y devuelve su dirección */
async function uploadImage(image: PickedImage, signal?: AbortSignal) {
  if (!photosEnabled) throw new UploadError('not_configured');
  const form = new FormData();
  // el fetch de Expo solo acepta archivos (File) en el formulario: el formato { uri, name, type } de React Native no vale
  form.append('image', new File(await shrink(image)));
  const { url } = await hostingCall('upload.php', form, UPLOAD_TIMEOUT, signal);
  if (!url) throw new UploadError('failed');
  return url;
}

/** Sube el video junto a su portada, ya subida (`cover`). Si se corta la conexión, sigue por donde iba */
async function uploadVideo(uri: string, cover: string, onProgress: (done: number, next: number) => void, signal?: AbortSignal) {
  const name = /([a-f0-9]{32})\.jpg$/.exec(cover)?.[1];
  const file = new File(uri);
  const total = file.size;
  if (!name || !total) throw new UploadError('invalid_video');
  if (total > MAX_VIDEO_BYTES) throw new UploadError('video_too_large');
  // solo está en memoria el trozo que se sube
  const reader = file.open(FileMode.ReadOnly);
  const report = (sent: number) => onProgress(sent / total, Math.min(1, (sent + CHUNK) / total));
  report(0);
  try {
    let sent = 0;
    let tries = 0;
    for (;;) {
      signal?.throwIfAborted();
      reader.offset = sent;
      const chunk = await reader.readBytes(Math.min(CHUNK, total - sent));
      try {
        const { url, received } = await hostingCall(`upload-video.php?name=${name}&offset=${sent}&total=${total}`, chunk, UPLOAD_TIMEOUT, signal);
        if (url) {
          report(total);
          return url;
        }
        // el hosting dice cuánto tiene. Si no avanza, algo va mal: no se repite para siempre
        if (typeof received !== 'number' || received >= total) throw new UploadError('failed');
        tries = received > sent ? 0 : tries + 1;
        sent = received;
        report(sent);
      } catch (e) {
        if (signal?.aborted || e instanceof UploadError) throw e;
        tries++;
        if (tries < CHUNK_TRIES) await new Promise((resolve) => setTimeout(resolve, CHUNK_WAIT));
        else throw e;
      }
      if (tries >= CHUNK_TRIES) throw new UploadError('failed');
    }
  } finally {
    reader.close();
  }
}

/** Quita del hosting una foto o, con su portada, un video. Si no puede, no falla: la limpieza nocturna (hosting/cleanup.php) lo borrará */
export async function removeImage(url: string) {
  if (!photosEnabled) return;
  const form = new FormData();
  form.append('url', url);
  try {
    await hostingCall('delete.php', form, REMOVE_TIMEOUT);
  } catch (e) {
    if (__DEV__) console.warn('[foto] no se pudo borrar del hosting:', e instanceof UploadError ? e.code : e, url);
  }
}

/** Por dónde va la publicación de un video, de 0 a 1. `done`: lo que ya está subido; `next`: lo que lo estará al acabar el trozo que está en camino */
export type PublishStep = { step: 'shrink' } | { step: 'upload'; done: number; next: number };

/** Lo que ya está hecho de una publicación: al reintentarla se sigue desde aquí (publishing.ts) */
export type PostProgress = {
  /** el suyo desde el principio: si se perdió la respuesta, repetirla con el mismo no la duplica */
  id: string;
  /** el video, ya preparado en el teléfono */
  file?: string;
  /** la foto (o la portada) y el video, ya en el hosting */
  image?: string;
  video?: string;
  /** cuándo se subió `image` */
  at?: number;
  /** se mandó y no se sabe si llegó: puede que ya esté publicada */
  sent?: boolean;
};

/** Hasta cuándo se puede contar con lo que se subió. El hosting borra lo que lleva un día sin publicarse (cleanup.php) */
const UPLOADED_FOR = 12 * 3600_000;

/**
 * Publica, con un amigo y un juego etiquetados si se quiere (`friend` y `game`, sus id). Con foto o video, primero los sube. `save` recibe
 * cada paso que se completa. Si falla no quita nada del hosting: es para el siguiente intento
 */
export async function publishPost(content: string, media: PickedMedia | null, { friend, game }: { friend?: string; game?: string }, progress: PostProgress,
  save: (change: Partial<PostProgress>) => void, onStep: (step: PublishStep) => void, signal: AbortSignal) {
  let { file, image, video } = progress;
  if (Date.now() - (progress.at ?? 0) > UPLOADED_FOR) image = video = undefined;
  if (media?.video && !video) {
    if (!file || !new File(file).exists) {
      onStep({ step: 'shrink' });
      file = await readyVideo(media, signal);
      image = undefined; // lo que hubiera subido era de otro archivo: no se pueden mezclar
      save({ file, image });
    }
    onStep({ step: 'upload', done: 0, next: 0 });
    if (!image) {
      image = await uploadImage(media, signal);
      save({ image, at: Date.now() });
    }
    try {
      video = await uploadVideo(file, image, (done, next) => onStep({ step: 'upload', done, next }), signal);
    } catch (e) {
      // el hosting no lo ha admitido: la próxima vez, desde el principio
      if (e instanceof UploadError) {
        save({ image: undefined });
        removeImage(image);
      }
      throw e;
    }
    save({ video });
  } else if (media && !image) {
    image = await uploadImage(media, signal);
    save({ image, at: Date.now() });
  }
  signal.throwIfAborted(); // se paró con todo ya subido
  save({ sent: true });
  try {
    // p_video, p_friend y p_game solo si hay: sin ellos, vale también con un db.sql anterior
    return await call<Post>(supabase.rpc('create_post', {
      p_id: progress.id, p_content: content.trim(), p_image: image ?? null, ...(video ? { p_video: video } : null), ...(friend ? { p_friend: friend } : null),
      ...(game ? { p_game: game } : null),
    }));
  } catch (e) {
    // sin `code` es un fallo de conexión: puede que sí se publicara
    if ((e as { code?: string }).code) save({ sent: false });
    throw e;
  }
}
