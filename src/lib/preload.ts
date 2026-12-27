// Contenido por adelantado: cada 8 horas, una tarea en segundo plano (preloadTask.ts) descarga unos cuantos clips y publicaciones, para que al
// abrir la app ya estén, también sin conexión. Solo ocupa el sitio de una descarga: se borra al hacer la siguiente o, si se abre la app antes, al
// cumplir las 8 horas. Con datos móviles se traen las publicaciones y sus fotos, pero no los videos.
import { Directory, Paths } from 'expo-file-system';
import { NetworkStateType, getNetworkStateAsync } from 'expo-network';
import { Platform } from 'react-native';

import { readStep } from './authStep';
import { download } from './download';
import { readCache, writeCache } from './local';
import { forgetFolder, isLocal, nameOf, setLocal } from './localFiles';
import { randomClips, randomPosts, type Post } from './posts';
import { CLIPS_SEEN, POSTS_SEEN, readSeen } from './seen';
import { supabase } from './supabase';

export const PRELOAD_HOURS = 8;
const LIFE = PRELOAD_HOURS * 3600_000;
/** Si la última es más reciente que esto, no se repite */
const FRESH = LIFE - 3600_000;
const CLIPS = 5;
const POSTS = 10;
/** Al pasar de aquí no se descargan más videos */
const MAX_BYTES = 80 * 1024 * 1024;

/** `files`: el nombre en el teléfono de cada dirección descargada. La carpeta puede cambiar de sitio al actualizar la app */
type Saved = { at: number; clips: Post[]; posts: Post[]; files: Record<string, string> };
type Kind = 'clips' | 'posts';

const KEY = 'preload';
const FOLDER = 'preload';
const folder = () => new Directory(Paths.cache, FOLDER);

let loaded: { owner: string; saved: Saved | null } | null = null;
/** La descarga que ya se ha enseñado, para no repetirla */
const taken: Partial<Record<Kind, number>> = {};

/** Borra lo descargado */
export function clearPreload() {
  forgetFolder(FOLDER);
  loaded = null;
  if (Platform.OS === 'web') return;
  try {
    const old = folder();
    if (old.exists) old.delete();
  } catch (e) {
    if (__DEV__) console.warn('[adelanto] no se pudo borrar:', e);
  }
}

function drop(owner: string) {
  clearPreload();
  writeCache(owner, KEY, null);
  loaded = { owner, saved: null };
}

/** Lo que hay descargado, si aún vale. Si ha caducado, lo borra */
function current(owner: string): Saved | null {
  if (Platform.OS === 'web') return null;
  if (loaded?.owner !== owner) {
    const saved = readCache<Saved>(owner, KEY);
    loaded = { owner, saved };
    try {
      const old = folder();
      const there = new Map(old.exists ? old.list().map((file) => [file.name, file.uri]) : []);
      forgetFolder(FOLDER);
      for (const [url, name] of Object.entries(saved?.files ?? {})) {
        const uri = there.get(name); // el sistema puede vaciar la caché
        if (uri) setLocal(url, uri);
      }
    } catch (e) {
      if (__DEV__) console.warn('[adelanto] no se pudo leer:', e);
    }
  }
  if (loaded.saved && Date.now() - loaded.saved.at > LIFE) drop(owner);
  return loaded.saved;
}

/** Las que hay por adelantado y no has visto, una sola vez. Sin conexión, siempre: las que se pueden ver enteras */
export function takePreloaded(owner: string, kind: Kind, online: boolean): Post[] {
  const saved = current(owner);
  if (!saved) return [];
  const seen = readSeen(owner, kind === 'clips' ? CLIPS_SEEN : POSTS_SEEN);
  if (!online) {
    return saved[kind].filter((p) => [p.image_url, p.video_url].every((url) => !url || isLocal(url)))
      .sort((a, b) => Number(seen.includes(a.id)) - Number(seen.includes(b.id)));
  }
  if (taken[kind] === saved.at) return [];
  taken[kind] = saved.at;
  return saved[kind].filter((p) => !seen.includes(p.id));
}

/** Lo que hace la tarea */
export async function preloadContent() {
  if (readStep()?.kind === 'two_factor') return; // aún no ha entrado
  const owner = (await supabase.auth.getSession()).data.session?.user.id;
  if (!owner) return;
  const before = current(owner);
  if (before && Date.now() - before.at < FRESH) return;

  const { type } = await getNetworkStateAsync();
  const [clips, posts] = await Promise.all([
    randomClips([], readSeen(owner, CLIPS_SEEN), CLIPS), randomPosts([], readSeen(owner, POSTS_SEEN), POSTS),
  ]);
  drop(owner);
  const saved: Saved = { at: Date.now(), clips, posts, files: {} };
  loaded = { owner, saved };

  let bytes = 0;
  const bring = async (url: string) => {
    if (saved.files[url]) return;
    try {
      const file = await download(url, folder(), nameOf(url));
      if (loaded?.saved !== saved) return; // se ha cerrado la sesión
      bytes += file.size;
      saved.files[url] = file.name;
      setLocal(url, file.uri);
      // con cada uno: el sistema puede cortar la tarea en cualquier momento
      writeCache(owner, KEY, saved);
    } catch (e) {
      if (__DEV__) console.warn('[adelanto] no se pudo descargar:', url, e);
    }
  };
  writeCache(owner, KEY, saved);
  const all = [...clips, ...posts];
  await Promise.all([...new Set(all.map((p) => p.image_url))].map((url) => url && bring(url)));
  if (type === NetworkStateType.CELLULAR) return;
  // los clips primero, que es donde se abre la app
  for (const { video_url: url } of all) {
    if (bytes >= MAX_BYTES || loaded?.saved !== saved) return;
    if (url) await bring(url);
  }
}
