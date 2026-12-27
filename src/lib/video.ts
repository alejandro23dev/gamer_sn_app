// Elegir una foto o un video de la galería, y dejar el video listo para subirlo: con su portada, a 720p y en H.264, que se ve en
// cualquier teléfono, o al tamaño que elija quien lo publica, hasta 1080p (videoSize.ts). Lo hace nuestro módulo modules/video-shrink, que también lo
// recorta. En iOS el selector lo entrega ya en H.264, a 1080p como mucho.
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { Platform } from 'react-native';

import VideoShrink from '../../modules/video-shrink';
import { UploadError } from './errors';
import { cropOf, type Frame } from './frame';
import { newId } from './id';
import type { Trim } from './trim';
import { plan, type Side } from './videoSize';
import { openWindow } from './windows';

export type PickedImage = { uri: string; width: number; height: number };
/** Lo que se va a publicar. Con `video` (la dirección del archivo en el teléfono), la imagen es su portada */
export type PickedMedia = PickedImage & {
  video?: string;
  /** lo que dura el video entero, en segundos */
  duration?: number;
  /** el trozo que se publica, si no es entero */
  trim?: Trim;
  /** la parte de la imagen que se publica, si no es entera. La portada ya viene cortada así */
  frame?: Frame;
  /** el lado corto del video original, en píxeles. Sin él, no se sabe */
  short?: number;
  /** lo que pesa el video entero, en bytes */
  size?: number;
  /** el video ya recortado y comprimido, si se ha pedido: es lo que se sube. `video` sigue siendo el original */
  compressed?: { uri: string; size: number; side: Side };
};

/** Lo que puede durar un video, en segundos. El hosting deja algo más (`max_video_seconds` en hosting/config.php) */
export const MAX_VIDEO_SECONDS = 60;
/** Recortar necesita nuestro módulo nativo: en Expo Go no está, y entonces no se ofrece */
export const canTrimVideos = !!VideoShrink;
/** Cortar la imagen también lo hace él. Donde no sabe (Expo Go o una compilación de desarrollo antigua) no se ofrece el encuadre */
export const canFrameVideos = !!VideoShrink?.canCrop;
/** Los móviles redondean: un video de «1:00» puede durar unas décimas más */
const MARGIN = 1.5;
/** Lado más largo de la portada */
const COVER_SIDE = 1600;
/** Lo que se espera a que el video se abra para sacar la portada */
const OPEN_WAIT = 10000;

function opened(player: VideoPlayer) {
  return new Promise<void>((resolve, reject) => {
    const failed = () => reject(new UploadError('invalid_video'));
    const timer = setTimeout(failed, OPEN_WAIT);
    const check = (status: VideoPlayer['status']) => {
      if (status !== 'readyToPlay' && status !== 'error') return;
      clearTimeout(timer);
      listener.remove();
      if (status === 'error') failed();
      else resolve();
    };
    const listener = player.addListener('statusChange', ({ status }) => check(status));
    check(player.status);
  });
}

/** Para sacar imágenes de un video, expo-video usa en Android la dirección tal cual, sin descodificarla: si la carpeta lleva un % (la de Expo Go lo
    lleva siempre) no encuentra el archivo. Con una dirección content:// sí */
const readable = (uri: string) => (Platform.OS === 'android' && uri.startsWith('file:') && uri.includes('%') ? new File(uri).contentUri : uri);

/** Una imagen del principio del video (o del trozo elegido), sin ser la primera, que muchas veces es negra. Tiene la forma del video, o la de
    `frame` si solo se publica una parte */
async function coverOf(uri: string, trim?: Trim, frame?: Frame): Promise<PickedImage & Pick<PickedMedia, 'duration' | 'frame'> & { duration: number }> {
  const player = createVideoPlayer(readable(uri));
  try {
    await opened(player);
    const { duration } = player;
    const { start, end } = trim ?? { start: 0, end: duration };
    const at = start + Math.min(1, (end - start) / 3 || 0);
    const [thumbnail] = await player.generateThumbnailsAsync(at, { maxWidth: COVER_SIDE, maxHeight: COVER_SIDE });
    if (!thumbnail) throw new UploadError('invalid_video');
    let image = await ImageManipulator.manipulate(thumbnail).renderAsync();
    if (frame) {
      const { width: w, height: h } = image;
      const { x, y, width, height } = cropOf(frame);
      image = await ImageManipulator.manipulate(image).crop({
        originX: Math.floor(x * w), originY: Math.floor(y * h), width: Math.floor(width * w), height: Math.floor(height * h),
      }).renderAsync();
    }
    return { ...(await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG })), duration, frame };
  } finally {
    player.release();
  }
}

/** Abre la galería. null si el jugador la cierra sin elegir */
export async function pickMedia(): Promise<PickedMedia | null> {
  const closed = openWindow(); // en iOS el selector va dentro de la app
  const result = await ImagePicker.launchImageLibraryAsync({
    // en la web no se puede sacar la portada
    mediaTypes: Platform.OS === 'web' ? ['images'] : ['images', 'videos'],
    allowsMultipleSelection: false, exif: false,
    // donde no se puede comprimir después (Expo Go), ya a su tamaño
    videoExportPreset: VideoShrink ? ImagePicker.VideoExportPreset.H264_1920x1080 : ImagePicker.VideoExportPreset.H264_1280x720,
  }).catch((e) => {
    if (__DEV__) console.warn('[galería]', e);
    throw new UploadError('unreadable');
  }).finally(closed);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  if (asset.type !== 'video') return { uri: asset.uri, width: asset.width, height: asset.height };
  // sin poder recortarlo, uno largo no sirve
  if (!canTrimVideos && (asset.duration ?? 0) > (MAX_VIDEO_SECONDS + MARGIN) * 1000) throw new UploadError('video_too_long');
  let cover;
  try {
    cover = await coverOf(asset.uri);
  } catch (e) {
    if (__DEV__) console.warn('[video] no se pudo sacar la portada:', e);
    throw new UploadError('invalid_video');
  }
  // si es demasiado largo, de entrada se queda el principio: publish.tsx abre enseguida el recorte
  const trim = cover.duration > MAX_VIDEO_SECONDS + MARGIN ? { start: 0, end: MAX_VIDEO_SECONDS } : undefined;
  return { ...cover, video: asset.uri, trim, short: Math.min(asset.width, asset.height) || undefined, size: asset.fileSize || new File(asset.uri).size || undefined };
}

/** Se queda solo con ese trozo (undefined: entero). La portada sale de él */
export async function trimVideo(picked: PickedMedia, trim?: Trim): Promise<PickedMedia> {
  if (!picked.video) return picked;
  const media = { ...picked, compressed: undefined, video: picked.video }; // lo comprimido era de otro trozo
  try {
    return { ...media, ...(await coverOf(media.video, trim, media.frame)), trim };
  } catch (e) {
    if (__DEV__) console.warn('[video] sin portada nueva:', e);
    return { ...media, trim }; // sirve la que ya tenía
  }
}

/** Se queda solo con esa parte de la imagen (undefined: entera). La portada se corta igual */
export async function frameVideo(picked: PickedMedia, frame?: Frame): Promise<PickedMedia> {
  if (!picked.video) return picked;
  try {
    return { ...picked, ...(await coverOf(picked.video, picked.trim, frame)), compressed: undefined };
  } catch (e) {
    if (__DEV__) console.warn('[video] no se pudo encuadrar:', e);
    throw new UploadError('invalid_video');
  }
}

/** Los videos ya preparados. Aparte de la carpeta del módulo, que borra lo anterior cada vez: mientras uno se sube se puede preparar otro */
const readyFolder = () => new Directory(Paths.cache, 'videos-ready');

/** Borra uno de los preparados, si lo es: el original no se toca */
export function dropVideo(uri?: string) {
  if (!uri?.includes('/videos-ready/')) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (e) {
    if (__DEV__) console.warn('[video] no se pudo borrar:', e);
  }
}

/** Al abrir la app: borra los que se quedaron de la vez anterior, salvo `keep` */
export function sweepVideos(keep: (string | undefined)[]) {
  if (Platform.OS === 'web') return;
  const names = keep.map((uri) => uri?.split('/').pop());
  try {
    const folder = readyFolder();
    if (folder.exists) folder.list().forEach((file) => { if (!names.includes(file.name)) file.delete(); });
  } catch (e) {
    if (__DEV__) console.warn('[video] no se pudo limpiar:', e);
  }
}

let last: Promise<unknown> = Promise.resolve();

/** El módulo hace un video cada vez, y empezar otro cancela el que esté en marcha: cada uno espera su turno */
function inTurn<T>(work: () => Promise<T>, signal: AbortSignal) {
  const job = last.then(() => {
    signal.throwIfAborted();
    return work();
  });
  last = job.catch(() => {});
  // si se cancela, no hace falta esperar a que acaben los de delante
  return new Promise<T>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new UploadError('compress_failed')));
    job.then(resolve, reject);
  });
}

/** Pasa el video original por nuestro módulo. Lo que devuelve hay que borrarlo cuando ya no haga falta (dropVideo) */
const convert = (media: PickedMedia, side: number, bitrate: number, signal: AbortSignal) => inTurn(async () => {
  const made = new File(await shrink(media, side, bitrate, signal));
  const folder = readyFolder();
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, `${newId()}.mp4`);
  await made.move(file);
  // se canceló en el último momento: nadie lo está esperando
  if (signal.aborted) dropVideo(file.uri);
  return file.uri;
}, signal);

async function shrink({ video, trim, frame }: PickedMedia, side: number, bitrate: number, signal: AbortSignal) {
  if (!VideoShrink || !video) throw new UploadError('compress_failed');
  const cancel = () => { VideoShrink?.cancelAsync().catch(() => {}); };
  signal.addEventListener('abort', cancel);
  try {
    const times = [trim?.start ?? 0, trim?.end ?? 0] as const;
    if (!frame) return await VideoShrink.shrinkAsync(video, side, bitrate, ...times);
    const { x, y, width, height } = cropOf(frame);
    return await VideoShrink.shrinkAsync(video, side, bitrate, ...times, [x, y, width, height]);
  } catch (e) {
    signal.throwIfAborted();
    if (__DEV__) console.warn('[video] no se pudo comprimir:', e);
    throw new UploadError('compress_failed');
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

/** Lo comprime (y recorta) ya, al tamaño elegido. Siempre desde el original: comprimir lo comprimido se vería peor */
export async function compressVideo(media: PickedMedia, side: Side, signal: AbortSignal): Promise<PickedMedia> {
  const uri = await convert(media, side, plan(media, side).bitrate, signal);
  const { size } = new File(uri);
  if (!size) throw new UploadError('compress_failed');
  return { ...media, compressed: { uri, size, side } };
}

/** El archivo que se sube. Si no se ha comprimido a mano, se deja a 720p en H.264, sin que pese más; si el teléfono no puede, el original */
export async function readyVideo(media: PickedMedia, signal: AbortSignal) {
  signal.throwIfAborted();
  if (media.compressed && new File(media.compressed.uri).exists) return media.compressed.uri;
  if (!media.trim && !media.frame && !VideoShrink) return media.video!;
  try {
    return await convert(media, 720, plan(media, 720).bitrate, signal);
  } catch (e) {
    if (signal.aborted || media.trim || media.frame) throw e; // entero no es lo que se quería publicar
    return media.video!;
  }
}
