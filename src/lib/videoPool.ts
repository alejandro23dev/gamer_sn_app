// Los reproductores de los videos del muro. Además del que se ve, tiene listos los de los videos siguientes: cargan su principio en
// pausa, así que al llegar a ellos arrancan en el acto.
// Ningún video se pide entero: se va trayendo por partes, solo unos segundos por delante de lo que se está viendo (BufferOptions).
// Un reproductor ocupa un decodificador del teléfono, y hay pocos: los que sobran se sueltan enseguida.
import { createVideoPlayer, type BufferOptions, type VideoPlayer, type VideoSource } from 'expo-video';
import { AppState, Platform } from 'react-native';

import { localUri } from './localFiles';

type Entry = {
  player: VideoPlayer;
  /** cuántos componentes lo tienen puesto */
  uses: number;
  /** hasta cuándo se guarda aunque nadie lo use: entre que se pide al dibujar y se pone en la pantalla pasa un momento */
  until: number;
};

/** Cuántos se tienen listos además del que se ve */
export const MAX_READY = 2;
/** Cada cuánto se mira si el que se ve ya va sobrado: hasta entonces, toda la conexión es para él */
const WAIT = 250;
const GRACE = 3000;
/** Con medio segundo de video ya arranca (Android espera dos si no se le dice nada). En segundos, como todo lo que sigue */
const START = 0.5;
/** Si se queda sin datos a medias, lo que junta antes de seguir: con menos se pararía otra vez enseguida */
const RESUME = 2.5;
/** Lo que se trae por delante de lo que se ve. A 720p, 8 segundos son unos 3 MB */
const AHEAD = 20;
/** Con esto por delante, al que se ve ya le sobra conexión para ir preparando el siguiente */
const SAFE = 8;
/** Los que esperan: solo el principio */
const READY: BufferOptions = { preferredForwardBufferDuration: 4, minBufferForPlayback: START };
/** El que se va a ver, hasta que arranca */
export const STARTING: BufferOptions = { preferredForwardBufferDuration: AHEAD, minBufferForPlayback: START };
/** Y desde que arranca */
export const STEADY: BufferOptions = { preferredForwardBufferDuration: AHEAD, minBufferForPlayback: RESUME };

/** Cada cuántos segundos avisa el reproductor de por dónde va */
export const TICK = 0.25;

const entries = new Map<string, Entry>();
let upcoming: string[] = [];
let background = false;
let held = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let due = Infinity;

const isRemote = (url: string) => url.startsWith('http');

/** De dónde lo lee el reproductor: del teléfono, si está descargado (localFiles.ts). En iOS, sin la caché de expo-video: con ella pide el archivo hasta el final y no frena la descarga; sin
 *  ella, el propio iOS lo pide por trozos. En Android la caché también va por trozos y guarda lo ya descargado */
export function sourceOf(url: string): VideoSource {
  const uri = localUri(url);
  return { uri, useCaching: isRemote(uri) && Platform.OS !== 'ios' };
}

/** Le falta video por delante: la conexión es para él */
function hungry({ uses, player }: Entry) {
  if (player.status === 'loading' || (uses && player.status === 'idle')) return true; // idle: recién abierto
  if (!uses || player.status !== 'readyToPlay') return false;
  const left = player.duration - player.currentTime;
  return player.bufferedPosition - player.currentTime < Math.min(SAFE, left - 0.5); // cerca del final no queda tanto por traer
}

function open(url: string, at = 0): Entry {
  const player = createVideoPlayer(sourceOf(url));
  player.loop = false; // al acabar se para, con el botón de volver a verlo
  player.muted = true;
  player.audioMixingMode = 'mixWithOthers';
  player.timeUpdateEventInterval = TICK;
  player.keepScreenOnWhilePlaying = false;
  player.bufferOptions = READY;
  if (at) player.currentTime = at;
  const entry = { player, uses: 0, until: 0 };
  entries.set(url, entry);
  return entry;
}

function schedule(wait: number) {
  const at = Date.now() + wait;
  if (at >= due) return; // ya se va a mirar antes
  clearTimeout(timer);
  due = at;
  timer = setTimeout(settle, wait);
}

/** Suelta los que sobran y prepara los que faltan, de uno en uno y sin quitarle conexión al que se ve */
function settle() {
  due = Infinity;
  const now = Date.now();
  const wanted = background || held ? [] : upcoming;
  for (const [url, entry] of entries) {
    if (entry.uses || wanted.includes(url)) continue;
    if (entry.until > now) {
      schedule(entry.until - now);
      continue;
    }
    entries.delete(url);
    entry.player.release();
  }
  const next = wanted.find((url) => !entries.has(url));
  if (!next) return;
  if (![...entries.values()].some(hungry)) open(next);
  schedule(WAIT);
}

/** Los videos a los que se puede llegar ahora, el más cercano primero. Una lista vacía suelta los que estaban listos */
export function setUpcoming(urls: string[]) {
  // en la web un reproductor no carga nada hasta que se ve
  upcoming = Platform.OS === 'web' ? [] : urls.filter(isRemote).slice(0, MAX_READY);
  schedule(0);
}

/** Mientras `on`, no se prepara ninguno: el teléfono necesita los decodificadores para comprimir un video */
export function holdReady(on: boolean) {
  if (on === held) return;
  held = on;
  schedule(0);
}

/** Al que se ve le falta video, o a los siguientes su principio: no es momento de descargar nada más (clipStore.ts) */
export const poolBusy = () => held || (!background && (upcoming.some((url) => !entries.has(url)) || [...entries.values()].some(hungry)));

/** Ya está entero en el teléfono: si su reproductor estaba esperando, se cambia por uno que lo lee de ahí */
export function switchToLocal(url: string) {
  const entry = entries.get(url);
  if (!entry || entry.uses || entry.until > Date.now()) return;
  entries.delete(url);
  entry.player.release();
  schedule(0);
}

/** El reproductor de ese video: el que estaba listo o, si no, uno nuevo que empieza en `at` */
export function videoPlayer(url: string, at?: number) {
  let entry = entries.get(url);
  if (entry?.player.status === 'error') {
    const { player, uses } = entry; // falló: se prueba con otro. Si aún está puesto, lo suelta quien lo tiene
    entries.delete(url);
    if (!uses) setTimeout(() => player.release(), 0);
    entry = undefined;
  }
  entry ??= open(url, at);
  entry.until = Date.now() + GRACE;
  schedule(GRACE);
  return entry.player;
}

/** Ya está en la pantalla. `awake`: mientras se reproduce no se apaga la pantalla. Devuelve cómo dejarlo: queda en pausa y, si no va a hacer falta, se suelta */
export function holdPlayer(url: string, awake = false) {
  const entry = entries.get(url);
  if (!entry) return;
  entry.uses++;
  entry.player.keepScreenOnWhilePlaying = awake;
  entry.player.bufferOptions = STARTING;
  return () => {
    entry.uses--;
    entry.until = 0;
    if (!entry.uses) {
      entry.player.pause();
      entry.player.bufferOptions = READY;
      if (entries.get(url) !== entry) setTimeout(() => entry.player.release(), 0); // ya hay otro en su lugar
    }
    schedule(0);
  };
}

// en segundo plano se sueltan: los decodificadores son para la app que se está usando
AppState.addEventListener('change', (state) => {
  if (state !== 'background' && state !== 'active') return;
  background = state === 'background';
  schedule(0);
});
