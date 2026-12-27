// Lo que se está publicando. Va por detrás: se puede seguir usando la app mientras tanto. De una en una. Si falla o se para, se queda
// esperando y se reintenta con un botón, desde donde iba (PublishBar.tsx); si la app se cierra a medias, sigue ahí al volver a abrirla.
import { File } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { friendlyError } from './errors';
import { newId } from './id';
import { readCache, writeCache } from './local';
import { publishPost, removeImage, type Post, type PostGame, type PostProgress, type PublishStep } from './posts';
import { announcePublished } from './postsLive';
import { checkSessionError } from './session';
import type { Player } from './types';
import { dropVideo, sweepVideos, type PickedMedia } from './video';
import { holdReady } from './videoPool';

/** Lo que se escribe en la pantalla de publicar */
export type Draft = { text: string; media: PickedMedia | null; friend: Player | null; game: PostGame | null };

type Job = { owner: string; draft: Draft; progress: PostProgress };

export type PublishKind = 'video' | 'photo' | 'text';
export type Publishing = {
  kind: PublishKind;
  /** la foto o la portada */
  cover?: string;
  running: boolean;
  /** por dónde va un video */
  step: PublishStep | null;
  /** por qué ha fallado. null si la paró el jugador o se cerró la app */
  error: string | null;
  /** no, si puede que ya esté publicada: al reintentarlo se sabrá */
  editable: boolean;
};

/** Dónde se guarda en el teléfono */
const KEY = 'publishing';

let job: Job | null = null;
let abort: AbortController | null = null;
let state: Publishing | null = null;
let published: Post | null = null;
const listeners = new Set<() => void>();

function listen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function show(next: Publishing | null) {
  state = next;
  listeners.forEach((listener) => listener());
}

export const publishingNow = () => !!state?.running;
export const usePublishing = () => useSyncExternalStore(listen, () => state, () => null);

/** Lo último que se ha publicado, hasta que se cierra su aviso (PublishedAlert.tsx) */
export const usePublished = () => useSyncExternalStore(listen, () => published, () => null);

export function dismissPublished() {
  published = null;
  show(state);
}

const kindOf = ({ media }: Draft): PublishKind => (media?.video ? 'video' : media ? 'photo' : 'text');

const describe = ({ draft, progress }: Job, running: boolean, error: string | null = null): Publishing =>
  ({ kind: kindOf(draft), cover: draft.media?.uri, running, step: null, error, editable: !progress.sent });

// en la web los archivos elegidos no sobreviven a recargar la página
const keep = (owner: string, value: Job | null) => { if (Platform.OS !== 'web') writeCache(owner, KEY, value); };

/** Se acabó con ella: borra lo guardado y los videos preparados, salvo el que se devuelve a la pantalla de publicar */
function close(done: Job, except?: string) {
  job = null;
  abort = null;
  keep(done.owner, null);
  [done.progress.file, done.draft.media?.compressed?.uri].forEach((uri) => { if (uri !== except) dropVideo(uri); });
}

async function run(mine: Job) {
  const { owner, draft } = mine;
  const control = new AbortController();
  abort = control;
  show(describe(mine, true));
  // el teléfono tiene pocos decodificadores: mientras prepara el video no se cargan los siguientes del muro
  const hold = (step?: PublishStep) => holdReady(step?.step === 'shrink');
  try {
    const post = await publishPost(draft.text, draft.media, { friend: draft.friend?.id, game: draft.game?.id }, mine.progress, (change) => {
      if (job !== mine) return; // se ha cerrado la sesión
      Object.assign(mine.progress, change);
      keep(owner, mine);
    }, (step) => {
      hold(step);
      if (job === mine && state) show({ ...state, step });
    }, control.signal);
    if (job !== mine) return;
    close(mine);
    published = post;
    show(null);
    announcePublished(post);
  } catch (e) {
    if (job !== mine) return;
    const stopped = control.signal.aborted;
    show(describe(mine, false, stopped ? null : friendlyError(e)));
    if (!stopped) checkSessionError(e);
  } finally {
    hold();
  }
}

/** Empieza a publicar. false: hay otra en marcha o esperando */
export function startPublishing(owner: string, draft: Draft) {
  if (job) return false;
  job = { owner, draft, progress: { id: newId() } };
  keep(owner, job);
  run(job);
  return true;
}

export function retryPublishing() {
  if (job && !state?.running) run(job);
}

/** La para. No se pierde nada: se queda esperando */
export const stopPublishing = () => abort?.abort();

/** Quita del hosting lo que se subió para nada */
function forget({ progress }: Job) {
  if (progress.image && !progress.sent) removeImage(progress.image);
}

export function discardPublishing() {
  if (!job || state?.running) return;
  forget(job);
  close(job);
  show(null);
}

type Editor = { fill: (draft: Draft) => void; /** hay algo escrito, que se perdería */ busy: () => boolean };
let editor: Editor | null = null;
let returned: Draft | null = null;

/** Devuelve lo escrito a la pantalla de publicar, para cambiarlo */
export function editPublishing() {
  if (!job || state?.running || !state?.editable) return;
  const { draft } = job;
  forget(job);
  close(job, draft.media?.compressed?.uri);
  show(null);
  if (editor) editor.fill(draft);
  else returned = draft; // esa pantalla aún no se ha abierto
}

/** Lo que se devolvió antes de que se abriera la pantalla */
export const returnedDraft = () => returned;

export const writing = () => !!editor?.busy();

export function onReturned(next: Editor) {
  returned = null;
  editor = next;
  return () => {
    editor = null;
  };
}

/** La pantalla de publicar ya no usa este video preparado. Si se está publicando, sigue haciendo falta */
export function releaseVideo(uri?: string) {
  if (uri !== job?.draft.media?.compressed?.uri) dropVideo(uri);
}

let restored = false;

/** Al abrir la app: lo que se quedó a medias espera a que se reintente */
export function restorePublishing(owner: string) {
  if (restored || Platform.OS === 'web') return;
  restored = true;
  const saved = readCache<Job>(owner, KEY);
  const media = saved?.draft.media;
  // si el teléfono ha borrado los archivos ya no se puede publicar
  const usable = !!saved && [media?.uri, media?.video].every((uri) => !uri || new File(uri).exists);
  sweepVideos(usable ? [saved.progress.file, media?.compressed?.uri] : []);
  if (!saved || job) return;
  if (!usable) return keep(owner, null);
  job = saved;
  show(describe(saved, false));
}

/** Al salir de la cuenta: no se puede publicar con la de otro jugador. Lo guardado lo borra clearCache */
export function dropPublishing() {
  const last = job;
  job = null;
  published = null;
  returned = null;
  abort?.abort();
  abort = null;
  if (last) [last.progress.file, last.draft.media?.compressed?.uri].forEach(dropVideo);
  show(null);
}
