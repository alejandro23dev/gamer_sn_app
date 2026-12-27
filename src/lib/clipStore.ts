// Los clips que se guardan en el teléfono, para que al abrir la app el primero esté ya y al deslizar no haya que esperar.
//  - La información de los siguientes se guarda siempre: al volver a abrir la app se empieza por ellos, sin preguntar antes al servidor.
//  - Los videos de los siguientes se descargan enteros, de uno en uno y sin quitarle conexión al que se ve (poolBusy). Con datos móviles, solo el primero:
//    es el que se va a ver al deslizar o al volver a abrir la app.
//  - Mientras se está en el resto de la app se sigue, con una parte pequeña de la conexión (BURST y REST), y se dejan listas también unas publicaciones
//    para Inicio.
//  - Los ya vistos se quedan mientras quepan, para volver a verlos sin gastar conexión, y también sin ella.
// En SQLite van la información y el índice; los videos son archivos, que es lo único que sabe leer el reproductor. Están en la caché: si al teléfono le falta
// sitio, el sistema la vacía.
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { NetworkStateType, getNetworkStateAsync } from 'expo-network';
import { AppState, Platform } from 'react-native';

import { forgetFolder, forgetLocal, isLocal, nameOf, setLocal } from './localFiles';
import { readCache, writeCache } from './local';
import { randomClips, randomPosts, type Post } from './posts';
import { publishingNow } from './publishing';
import { CLIPS_SEEN, POSTS_SEEN, readSeen } from './seen';
import { checkSessionError } from './session';
import type { BlockedUser } from './types';
import { poolBusy, switchToLocal } from './videoPool';

/** De cuántos se guarda la información para la próxima vez */
const NEXT = 6;
/** Cuántos se descargan enteros por delante del que se ve */
const AHEAD = 3;
/** Y sin wifi */
const AHEAD_MOBILE = 1;
/** Lo que pueden ocupar. Al pasarse se borran los que hace más que no se ven */
const MAX_BYTES = 200 * 1024 * 1024;
/** Pasado este tiempo, para empezar se piden otros */
const LIFE = 7 * 24 * 3600_000;
/** Cada cuánto se mira si hay que parar o seguir, y lo que se espera si no hay nada que bajar con esta conexión o tras un fallo */
const LOOK = 500;
const IDLE = 3000;
/** Fuera de Clips se descarga a ratos: esto, y luego esto otro sin descargar. Así lo que se esté haciendo tiene la conexión casi siempre libre */
const BURST = 2000;
const REST = 4000;
/** Lo que se espera al abrir la app en otra pantalla: lo primero es lo que se ve. En Clips se empieza en cuanto llegan */
const START = 8000;
/** Las publicaciones que se dejan listas para Inicio, de cuántas se descarga el video, y cuándo se quedan viejas */
const WALL = 5;
const WALL_VIDEOS = 2;
const WALL_LIFE = 8 * 3600_000;
/** Si no llegan bastantes (no hay más sin ver), cada cuánto se vuelven a pedir */
const REFILL = 10 * 60_000;
const FAILED = 60_000;

type Item = { post: Post; name: string; bytes: number; at: number };
/** `next`: los siguientes, sin ver. `files`: los que están enteros en el teléfono. `wall`: las publicaciones para Inicio */
type Saved = { next: Post[]; at: number; files: Item[]; wall?: Post[]; wallAt?: number };

const KEY = 'clips-store';
const FOLDER = 'clips-ready';
const folder = () => new Directory(Paths.cache, FOLDER);

let loaded: { owner: string; saved: Saved } | null = null;
let watching: Post | undefined;
let ahead: Post[] = [];
/** Hay sesión y conexión */
let signedIn = false;
/** Y ya ha pasado lo más urgente: se puede descargar */
let on = false;
/** Se están viendo los clips: la conexión es para ellos */
let full = false;
/** Ya se han abierto: los siguientes los pide su pantalla */
let visited = false;
/** Cuándo se pidieron por última vez los que se dejan listos */
let filled = 0;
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
  const { next, files, wall = [] } = current(owner);
  return [...next, ...wall, ...files.map(({ post }) => post)].map((p) => p.id);
};

/** Se han borrado, o ya no los puedes ver */
export function dropClips(owner: string, ids: string[]) {
  const saved = current(owner);
  if (!storedClips(owner).some((id) => ids.includes(id))) return;
  saved.next = saved.next.filter((p) => !ids.includes(p.id));
  saved.wall = saved.wall?.filter((p) => !ids.includes(p.id));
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
  full = true;
  visited = true;
  on = signedIn;
  kick();
}

/** Ya no se están viendo los clips: se sigue, pero despacio */
export function leaveClips() {
  full = false;
  kick();
}

/** Con sesión y conexión, se va descargando lo siguiente en cualquier pantalla. Devuelve cómo dejarlo */
export function startAhead(owner: string) {
  if (Platform.OS === 'web') return () => {};
  const timer = setTimeout(() => {
    const { next } = current(owner);
    if (!visited) ahead = next.filter((p) => !readSeen(owner, CLIPS_SEEN).includes(p.id)).slice(0, AHEAD);
    on = true;
    kick();
  }, visited ? 0 : START);
  signedIn = true;
  return () => {
    clearTimeout(timer);
    on = false;
    signedIn = false;
  };
}

/** Las publicaciones que se dejaron listas para Inicio, una sola vez. Enseguida se preparan otras */
export function takeWall(owner: string): Post[] {
  const saved = current(owner);
  const { wall = [], wallAt = 0 } = saved;
  if (!wall.length) return [];
  const seen = readSeen(owner, POSTS_SEEN);
  saved.wall = [];
  writeCache(owner, KEY, saved);
  filled = 0;
  setTimeout(kick, LOOK);
  return Date.now() - wallAt > WALL_LIFE ? [] : wall.filter((p) => !seen.includes(p.id));
}

function kick() {
  if (!on || running) return;
  running = true;
  work().finally(() => { running = false; });
}

/** Al salir de la cuenta: borra lo guardado */
export function clearClips() {
  on = false;
  full = false;
  visited = false;
  filled = 0;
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

/** Los que se quieren enteros, por orden: los siguientes, el que se está viendo, para poder volver a verlo, y los de Inicio. Fuera de Clips, los de Inicio van
 *  detrás del primero */
function wanted() {
  const clips = watching ? [...ahead, watching] : ahead;
  const wall = (loaded?.saved.wall ?? []).filter((p) => p.video_url).slice(0, WALL_VIDEOS);
  return full ? [...clips, ...wall] : [...clips.slice(0, 1), ...wall, ...clips.slice(1)];
}

/** El próximo. `free`: con wifi */
const pick = (free = true) => (on
  ? (free ? wanted() : ahead.slice(0, AHEAD_MOBILE)).find(({ video_url: url }) => !!url && !isLocal(url) && (failed.get(url) ?? 0) < Date.now())
  : undefined);

/** Ahora la conexión hace falta para otra cosa */
const busy = () => poolBusy() || publishingNow();

/** Falta información de los siguientes: los de Clips, si aún no se ha entrado, y las de Inicio */
function lacking({ next, wall = [], wallAt = 0 }: Saved) {
  return { clips: !visited && next.length < AHEAD, wall: !wall.length || Date.now() - wallAt > WALL_LIFE };
}

async function fill() {
  const account = loaded;
  if (!account || Date.now() - filled < REFILL) return;
  const { owner, saved } = account;
  const need = lacking(saved);
  if (!need.clips && !need.wall) return;
  filled = Date.now();
  try {
    const clipsSeen = readSeen(owner, CLIPS_SEEN);
    const postsSeen = readSeen(owner, POSTS_SEEN);
    const [clips, posts] = await Promise.all([
      need.clips ? randomClips(saved.next.map((p) => p.id), clipsSeen, NEXT) : [],
      // sin repetir las que se acaban de ver
      need.wall ? randomPosts(postsSeen.slice(0, 50), postsSeen, WALL) : [],
    ]);
    if (loaded !== account) return;
    // mientras tanto se puede haber entrado en Clips
    if (need.clips && !visited) {
      saved.next = [...saved.next, ...clips.filter((p) => !clipsSeen.includes(p.id))].slice(0, NEXT);
      saved.at = Date.now();
      ahead = saved.next.slice(0, AHEAD);
    }
    if (need.wall) Object.assign(saved, { wall: posts, wallAt: Date.now() });
    writeCache(owner, KEY, saved);
    const covers = [...clips, ...posts].flatMap((p) => p.image_url ?? []);
    if (covers.length) await Image.prefetch(covers, 'disk');
  } catch (e) {
    checkSessionError(e);
    filled = Date.now() - REFILL + FAILED;
  }
}

/** Se puede gastar: no son datos móviles */
const wifi = async () => {
  const { type } = await getNetworkStateAsync();
  return type === NetworkStateType.WIFI || type === NetworkStateType.ETHERNET;
};

async function work() {
  while (on) {
    // en segundo plano se termina el que esté a medias, pero no se empieza otro
    if (busy() || AppState.currentState === 'background') {
      await sleep(LOOK);
      continue;
    }
    await fill();
    if (!pick()) return; // hasta que cambie algo (kick)
    const post = pick(await wifi().catch(() => false));
    if (post) await bring(post);
    await sleep(!post ? IDLE : full ? 0 : REST);
  }
}

/** Lo descarga entero. Se para cuando la conexión hace falta y sigue por donde iba; se deja si ya no se va a ver */
async function bring(post: Post) {
  const url = post.video_url!;
  const account = loaded;
  if (!account) return;
  const useless = () => !on || loaded !== account || !wanted().some((p) => p.id === post.id);
  const name = nameOf(url);
  let resumed = false;
  try {
    folder().create({ idempotent: true, intermediates: true });
    // a un archivo temporal: un corte a medias no deja uno roto
    const part = new File(folder(), `${name}.part`);
    const create = () => {
      if (part.exists) part.delete();
      return File.createDownloadTask(url, part, { sessionType: 'foreground' });
    };
    let task = create();
    type End = { file: File | null } | { error: unknown };
    const end = (job: Promise<File | null>): Promise<End> => job.then((file) => ({ file }), (error: unknown) => ({ error }));
    let job = end(task.downloadAsync());
    let since = Date.now(); // desde que está en marcha o parada
    let again = false; // ha tenido que empezar de cero: ya solo se para si la conexión hace falta, o no acabaría nunca
    const tired = () => !full && !again && Date.now() - since > BURST;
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
        if (busy() || (!full && Date.now() - since < REST)) await sleep(LOOK);
        else {
          resumed = true;
          since = Date.now();
          // parada antes de que llegara nada, iOS no guarda por dónde seguir
          again ||= !task.savable().resumeData;
          if (task.savable().resumeData) job = end(task.resumeAsync());
          else {
            task = create();
            job = end(task.downloadAsync());
          }
        }
      } else if ((busy() || tired()) && task.state === 'active') {
        task.pause();
        since = Date.now();
      }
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
    // al seguir puede faltar lo que ya había (iOS lo guarda en una carpeta temporal): se empieza otra vez enseguida
    failed.set(url, Date.now() + (resumed ? IDLE : FAILED));
  }
}

/** Si ocupan de más, fuera los que hace más que no se ven. Nunca el que se ve ni los siguientes */
function trim(saved: Saved) {
  const needed = new Set([...wanted(), ...saved.next].map((p) => p.id));
  let bytes = saved.files.reduce((sum, item) => sum + item.bytes, 0);
  for (const item of [...saved.files].sort((a, b) => a.at - b.at)) {
    if (bytes <= MAX_BYTES) return;
    if (needed.has(item.post.id)) continue;
    erase(saved, item);
    bytes -= item.bytes;
  }
}
