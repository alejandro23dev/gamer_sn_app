// Los reproductores de los videos del muro. Además del que se ve, tiene listos los de los videos siguientes: cargan su principio en
// pausa, así que al llegar a ellos arrancan en el acto. Lo que ya se ha descargado queda en la caché del teléfono (useCaching).
// Un reproductor ocupa un decodificador del teléfono, y hay pocos: los que sobran se sueltan enseguida.
import { createVideoPlayer, type BufferOptions, type VideoPlayer } from 'expo-video';
import { AppState, Platform } from 'react-native';

type Entry = {
  player: VideoPlayer;
  /** cuántos componentes lo tienen puesto */
  uses: number;
  /** hasta cuándo se guarda aunque nadie lo use: entre que se pide al dibujar y se pone en la pantalla pasa un momento */
  until: number;
};

/** Cuántos se tienen listos además del que se ve */
export const MAX_READY = 2;
/** Cada cuánto se mira si el que se ve ya ha arrancado: hasta entonces, toda la conexión es para él */
const WAIT = 250;
const GRACE = 3000;
/** Con medio segundo de video ya arranca (Android espera dos si no se le dice nada). En segundos */
const START = 0.5;
const READY: BufferOptions = { preferredForwardBufferDuration: 4, minBufferForPlayback: START };
const PLAYING: BufferOptions = { preferredForwardBufferDuration: 12, minBufferForPlayback: START };

/** Cada cuántos segundos avisa el reproductor de por dónde va */
export const TICK = 0.25;

const entries = new Map<string, Entry>();
let upcoming: string[] = [];
let background = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let due = Infinity;

const isRemote = (url: string) => url.startsWith('http');

function open(url: string, at = 0): Entry {
  const player = createVideoPlayer({ uri: url, useCaching: isRemote(url) });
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

/** Suelta los que sobran y prepara los que faltan, de uno en uno */
function settle() {
  due = Infinity;
  const now = Date.now();
  const wanted = background ? [] : upcoming;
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
  if (![...entries.values()].some(({ player }) => player.status === 'loading')) open(next);
  schedule(WAIT);
}

/** Los videos a los que se puede llegar ahora, el más cercano primero. Una lista vacía suelta los que estaban listos */
export function setUpcoming(urls: string[]) {
  // en la web un reproductor no carga nada hasta que se ve
  upcoming = Platform.OS === 'web' ? [] : urls.filter(isRemote).slice(0, MAX_READY);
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

/** Ya está en la pantalla. Devuelve cómo dejarlo: queda en pausa y, si no va a hacer falta, se suelta */
export function holdPlayer(url: string) {
  const entry = entries.get(url);
  if (!entry) return;
  entry.uses++;
  entry.player.bufferOptions = PLAYING;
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
