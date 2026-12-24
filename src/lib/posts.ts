// Publicaciones del muro: texto y, si se quiere, UNA imagen. El texto, los Me gusta y los comentarios viven en Supabase
// (db.sql, sección PUBLICACIONES); la imagen vive en tu hosting (carpeta hosting/ del proyecto) y en la base de datos solo
// está su dirección. Subir una foto: reducirla en el teléfono, mandarla a upload.php con la sesión del jugador, y publicar
// con la dirección que devuelve.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { unwrap } from './api';
import { UploadError } from './errors';
import { newId } from './id';
import { announceLiked } from './postsLive';
import { checkSessionError } from './session';
import { supabase } from './supabase';
import type { Player } from './types';
import { openWindow } from './windows';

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

export type PostAuthor = Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'platform' | 'pro_until'>;

export type Post = {
  id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  author: PostAuthor;
  likes: number;
  comments: number;
  liked: boolean;
  mine: boolean;
};

export type PostComment = {
  id: number;
  post_id: string;
  content: string;
  created_at: string;
  author: PostAuthor;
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
export const randomPosts = (exclude: string[], seen: string[], limit: number) =>
  limited(call<Post[]>(supabase.rpc('random_posts', { p_exclude: exclude, p_seen: seen, p_limit: limit })));

/** Cómo están ahora estas publicaciones (hasta 200). Las que no vuelven ya no se pueden ver */
export const refreshPosts = (ids: string[]) => limited(call<Post[]>(supabase.rpc('refresh_posts', { p_ids: ids })));

/** Una página de las de un jugador, de la más nueva a la más antigua. Para la siguiente, la última que ya se tiene */
export const playerPosts = (user: string, after?: Post) =>
  limited(call<Post[]>(supabase.rpc('player_posts', {
    p_user: user, p_before: after?.created_at ?? null, p_before_id: after?.id ?? null, p_limit: PAGE,
  })));

/** null: ya no existe o no puedes verla */
export const getPost = (id: string) => call<Post | null>(supabase.rpc('get_post', { p_id: id }));

/** Se la manda a un amigo por el chat de la app. El servidor comprueba que sois amigos y los límites de envío */
export const sharePost = (friend: string, id: string) =>
  call<void>(supabase.rpc('share_post', { p_friend: friend, p_post: id }));

export async function likePost(id: string, like: boolean) {
  const result = await call<{ liked: boolean; likes: number }>(supabase.rpc('toggle_like', { p_post: id, p_like: like }));
  announceLiked(id, result); // las demás pantallas donde sale también lo enseñan
  return result;
}

/** Quién ha dado Me gusta y cuándo */
export type Liker = PostAuthor & { is_online: boolean; liked_at: string };
export const LIKERS_PAGE = 30;

/** Del más reciente al más antiguo. Para los siguientes, el último que ya se tiene */
export const listLikers = (id: string, after?: Liker) =>
  call<Liker[]>(supabase.rpc('post_likers', {
    p_post: id, p_before: after?.liked_at ?? null, p_before_id: after?.id ?? null, p_limit: LIKERS_PAGE,
  }));

export const listComments = (id: string) => call<PostComment[]>(supabase.rpc('list_post_comments', { p_post: id }));

export const addComment = (id: string, content: string) =>
  call<PostComment>(supabase.rpc('add_comment', { p_post: id, p_content: content }));

export const deleteComment = (id: number) => call<void>(supabase.rpc('delete_comment', { p_id: id }));

/** Borra la publicación y, si tenía foto, la quita en el acto del hosting */
export async function deletePost(id: string) {
  const url = await call<string | null>(supabase.rpc('delete_post', { p_id: id }));
  if (url) await removeImage(url);
}

// ---------- fotos ----------

export type PickedImage = { uri: string; width: number; height: number };

/** Abre la galería. null si el jugador la cierra sin elegir */
export async function pickImage(): Promise<PickedImage | null> {
  const closed = openWindow(); // en iOS el selector va dentro de la app
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false, exif: false })
    .finally(closed);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

/** La foto reducida y en JPEG: de varios MB a unos cientos de KB, para que suba pronto y ocupe poco */
async function shrink({ uri, width, height }: PickedImage) {
  const context = ImageManipulator.manipulate(uri);
  // sin las medidas no se sabe si hace falta reducir: el hosting la reduce
  if (Math.max(width, height) > MAX_SIDE) context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const rendered = await context.renderAsync();
  return (await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG })).uri;
}

async function hostingCall(file: string, body: FormData, timeout = UPLOAD_TIMEOUT) {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new UploadError('unauthorized');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    // sin Content-Type: fetch pone el suyo, con el límite entre campos
    const response = await fetch(UPLOAD_URL + file, { method: 'POST', headers: { 'X-Access-Token': token }, body, signal: abort.signal });
    const answer = (await response.json().catch(() => null)) as { ok?: boolean; error?: string; url?: string } | null;
    if (!response.ok || !answer?.ok) throw new UploadError(answer?.error ?? 'failed');
    return answer;
  } catch (e) {
    // si se corta por el tiempo, es un fallo de conexión
    if (abort.signal.aborted) throw new Error('Network request failed');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Sube la foto al hosting y devuelve su dirección */
async function uploadImage(image: PickedImage) {
  if (!photosEnabled) throw new UploadError('not_configured');
  const form = new FormData();
  // el fetch de Expo solo acepta archivos (File) en el formulario: el formato { uri, name, type } de React Native no vale
  form.append('image', new File(await shrink(image)));
  const { url } = await hostingCall('upload.php', form);
  if (!url) throw new UploadError('failed');
  return url;
}

/** Quita una foto del hosting. Si no puede, no falla: la limpieza nocturna (hosting/cleanup.php) la borrará */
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

/** Publica. Con foto, primero la sube; si la publicación falla de verdad, la quita del hosting */
export async function publishPost(content: string, image: PickedImage | null) {
  const url = image ? await uploadImage(image) : null;
  try {
    return await call<Post>(supabase.rpc('create_post', { p_id: newId(), p_content: content.trim(), p_image: url }));
  } catch (e) {
    // sin `code` es un fallo de conexión: puede que sí se publicara, y entonces la foto no se toca
    if (url && (e as { code?: string }).code) await removeImage(url);
    throw e;
  }
}
