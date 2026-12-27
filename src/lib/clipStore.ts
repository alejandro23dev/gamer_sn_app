// Los clips que se guardan en el teléfono, para que al abrir la app el primero esté ya y al deslizar no haya que esperar.
//  - La información de los siguientes se guarda siempre: al volver a abrir la app se empieza por ellos, sin preguntar antes al servidor.
//  - Con wifi, los videos de los siguientes se descargan enteros, de uno en uno y sin quitarle conexión al que se ve (poolBusy). Con datos móviles no: ahí solo
//    se prepara su principio (videoPool.ts).
//  - Los ya vistos se quedan mientras quepan, para volver a verlos sin gastar conexión, y también sin ella.
// En SQLite van la información y el índice; los videos son archivos, que es lo único que sabe leer el reproductor. Están en la caché: si al teléfono le falta
// sitio, el sistema la vacía.
import { Directory, File, Paths } from 'expo-file-system';
import { NetworkStateType, getNetworkStateAsync } from 'expo-network';
import { AppState, Platform } from 'react-native';

import { forgetFolder, forgetLocal, isLocal, nameOf, setLocal } from './localFiles';
import { readCache, writeCache } from './local';
import type { Post } from './posts';
import type { BlockedUser } from './types';
import { CLIPS_SEEN, readSeen } from './seen';
import { poolBusy, switchToLocal } from './videoPool';

/** De cuántos se guarda la información para la próxima vez */
const NEXT = 6;
/** Cuántos se descargan enteros por delante del que se ve */
const AHEAD = 3;
/** Lo que pueden ocupar. Al pasarse se borran los que hace más que no se ven */
const MAX_BYTES = 200 * 1024 * 1024;
/** Pasado este tiempo, para empezar se piden otros */
const LIFE = 7 * 24 * 3600_000;
/** Cada cuánto se mira si hay que parar o seguir, y lo que se espera sin wifi o tras un fallo */
const LOOK = 500;
const NO_WIFI = 10_000;
const FAILED = 60_000;

type Item = { post: Post; name: string; bytes: number; at: number };
/** `next`: los siguientes, sin ver. `files`: los que están enteros en el teléfono */
type Saved = { next: Post[]; at: number; files: Item[] };

const KEY = 'clips-store';
const FOLDER = 'clips-ready';
const folder = () => new Directory(Paths.cache, FOLDER);

let loaded: { owner: string; saved: Saved } | null = null;
let watching: Post | undefined;
let ahead: Post[] = [];
/** Se están viendo los clips */
let on = false;
let running = false;
/** Hasta cuándo no se vuelve a intentar con cada uno */
const failed = new Map<string, number>();

const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

function current(owner: string): Saved {
  if (loaded?.owner === owner) return loaded.saved;
  const saved = readCache<Saved>(owner, KEY) ?? { next: [], at: 0, files: [] };
  loaded = { owner, saved };
  if (Platform.OS === 'web') return saved;
  forgetFolder(FOLDER);
  try {
    const dir = folder();
    const there = new Map(dir.exists ? dir.list().map((file) => [file.name, file]) : []);
    saved.files = saved.files.filter(({ name, post }) => {
      const file = there.get(name); // el sistema puede vaciar la caché
      if (!file) return false;
      there.delete(name);
      setLocal(post.video_url!, file.uri);
      return true;
    });
    there.forEach((file) => file.delete()); // descargas que se quedaron a medias
  } catch (e) {
    if (__DEV__) console.warn('[clips] no se pudo leer lo guardado:', e);
  }
  return saved;
}

/** Con los que se abre la app: los siguientes a los que se vieron la última vez, primero los que están enteros. Sin conexión, solo estos y, detrás, los ya vistos */
export function openingClips(owner: string, online: boolean): Post[] {
  const { next, at, files } = current(owner);
  const seen = readSeen(owner, CLIPS_SEEN);
  const blocked = (readCache<BlockedUser[]>(owner, 'blocked') ?? []).map((user) => user.id);
  const fresh = Date.now() - at > LIFE ? [] : next.filter((p) => !seen.includes(p.id) && !blocked.includes(p.author.id));
  const whole = fresh.filter((p) => isLocal(p.video_url));
  if (online) return [...whole, ...fresh.filter((p) => !whole.includes(p))];
  const rest = files.filter(({ post }) => isLocal(post.video_url) && !blocked.includes(post.author.id) && !whole.some((p) => p.id === post.id)).sort((a, b) => b.at - a.at);
  return [...whole, ...rest.map(({ post }) => post)];
}

/** Todos los que hay guardados, para preguntar si siguen existiendo */
export const storedClips = (owner: string) => {
  const { next, files } = current(owner);
  return [...next, ...files.map(({ post }) => post)].map((p) => p.id);
};

/** Se han borrado, o ya no los puedes ver */
export function dropClips(owner: string, ids: string[]) {
  const saved = current(owner);
  if (!storedClips(owner).some((id) => ids.includes(id))) return;
  saved.next = saved.next.filter((p) => !ids.includes(p.id));
  saved.files.filter(({ post }) => ids.includes(post.id)).forEach((item) => erase(saved, item));
  writeCache(owner, KEY, saved);
}

function erase(saved: Saved, item: Item) {
  forgetLocal(item.post.video_url!);
  saved.files = saved.files.filter((other) => other !== item);
  try {
    const file = new File(folder(), item.name);
    if (file.exists) file.delete();
  } catch (e) {
    if (__DEV__) console.warn('[clips] no se pudo borrar:', e); // se borrará al volver a abrir la app
  }
}

/** Lo que se está viendo y lo que viene detrás: se apunta para la próxima vez y se va descargando */
export function keepNext(owner: string, clip: Post | undefined, following: Post[]) {
  const saved = current(owner);
  const seen = readSeen(owner, CLIPS_SEEN);
  const next = following.filter((p) => p.video_url && !seen.includes(p.id)).slice(0, NEXT);
  const again = saved.files.find(({ post }) => post.id === clip?.id);
  if (again) again.at = Date.now();
  if (next.map((p) => p.id).join() !== saved.next.map((p) => p.id).join()) {
    Object.assign(saved, { next, at: Date.now() });
    writeCache(owner, KEY, saved);
  }
  watching = clip;
  ahead = next.slice(0, AHEAD);
  on = true;
  if (!running && Platform.OS !== 'web') {
    running = true;
    work().finally(() => { running = false; });
  }
}

/** Ya no se están viendo los clips: la conexión es para lo que haya delante */
export function stopAhead() {
  on = false;
}

/** Al salir de la cuenta: borra lo guardado */
export function clearClips() {
  on = false;
  watching = undefined;
  ahead = [];
  loaded = null;
  forgetFolder(FOLDER);
  if (Platform.OS === 'web') return;
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch (e) {
    if (__DEV__) console.warn('[clips] no se pudo borrar:', e);
  }
}

/** Primero los siguientes; después, el que se está viendo, para poder volver a verlo */
const pick = () => (on ? [...ahead, ...(watching ? [watching] : [])].find(({ video_url: url }) => !!url && !isLocal(url) && (failed.get(url) ?? 0) < Date.now()) : undefined);

const wifi = async () => {
  const { type } = await getNetworkStateAsync();
  return type === NetworkStateType.WIFI || type === NetworkStateType.ETHERNET;
};

/** Ahora la conexión hace falta para otra cosa */
const hold = () => poolBusy() || AppState.currentState === 'background';

async function work() {
  for (let post = pick(); post; post = pick()) {
    if (hold()) await sleep(LOOK);
    else if (!(await wifi().catch(() => false))) await sleep(NO_WIFI);
    else await bring(post);
  }
}

/** Lo descarga entero. Se para cuando la conexión hace falta y sigue por donde iba; se deja si ya no se va a ver */
async function bring(post: Post) {
  const url = post.video_url!;
  const account = loaded;
  if (!account) return;
  const useless = () => !on || loaded !== account || ![watching, ...ahead].some((p) => p?.id === post.id);
  const name = nameOf(url);
  try {
    folder().create({ idempotent: true, intermediates: true });
    // a un archivo temporal: un corte a medias no deja uno roto
    const part = new File(folder(), `${name}.part`);
    if (part.exists) part.delete();
    const task = File.createDownloadTask(url, part, { sessionType: 'foreground' });
    type End = { file: File | null } | { error: unknown };
    const end = (job: Promise<File | null>): Promise<End> => job.then((file) => ({ file }), (error: unknown) => ({ error }));
    let job = end(task.downloadAsync());
    let file: File | null = null;
    while (!file) {
      const result = await Promise.race([job, sleep(LOOK)]);
      if (useless()) {
        task.cancel();
        await job;
        if (loaded === account && part.exists) part.delete();
        return;
      }
      if (result && 'error' in result) throw result.error;
      if (result?.file) file = result.file;
      else if (result) {
        // está parada
        if (hold()) await sleep(LOOK);
        else if (!(await wifi())) await sleep(NO_WIFI);
        else job = end(task.resumeAsync());
      } else if (hold() && task.state === 'active') task.pause();
    }
    const whole = new File(folder(), name);
    if (whole.exists) whole.delete();
    await file.move(whole);
    if (loaded !== account) return whole.delete();
    setLocal(url, whole.uri);
    const { saved, owner } = account;
    saved.files = [...saved.files.filter((item) => item.name !== name), { post, name, bytes: whole.size, at: Date.now() }];
    trim(saved);
    writeCache(owner, KEY, saved);
    switchToLocal(url);
  } catch (e) {
    if (__DEV__) console.warn('[clips] no se pudo descargar:', url, e);
    failed.set(url, Date.now() + FAILED);
  }
}

/** Si ocupan de más, fuera los que hace más que no se ven. Nunca el que se ve ni los siguientes */
function trim(saved: Saved) {
  const needed = new Set([watching, ...ahead, ...saved.next].map((p) => p?.id));
  let bytes = saved.files.reduce((sum, item) => sum + item.bytes, 0);
  for (const item of [...saved.files].sort((a, b) => a.at - b.at)) {
    if (bytes <= MAX_BYTES) return;
    if (needed.has(item.post.id)) continue;
    erase(saved, item);
    bytes -= item.bytes;
  }
}
