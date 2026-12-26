// Elegir una foto o un video de la galería, y dejar el video listo para subirlo: con su portada, a 720p y en H.264, que se ve en
// cualquier teléfono. En iOS lo deja así el propio selector y en Android nuestro módulo modules/video-shrink, que en los dos lo recorta y lo
// comprime más si hace falta (videoSize.ts).
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { Platform } from 'react-native';

import VideoShrink from '../../modules/video-shrink';
import { UploadError } from './errors';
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
  /** lo que pesa el video entero, en bytes */
  size?: number;
  /** el video ya recortado y comprimido, si se ha pedido: es lo que se sube. `video` sigue siendo el original */
  compressed?: { uri: string; size: number; side: Side };
};

/** Lo que puede durar un video, en segundos. El hosting deja algo más (`max_video_seconds` en hosting/config.php) */
export const MAX_VIDEO_SECONDS = 60;
/** Recortar necesita nuestro módulo nativo: en Expo Go no está, y entonces no se ofrece */
export const canTrimVideos = !!VideoShrink;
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

/** Una imagen del principio del video (o del trozo elegido), sin ser la primera, que muchas veces es negra */
async function coverOf(uri: string, trim?: Trim): Promise<PickedImage & { duration: number }> {
  const player = createVideoPlayer(uri);
  try {
    await opened(player);
    const { duration } = player;
    const { start, end } = trim ?? { start: 0, end: duration };
    const at = start + Math.min(1, (end - start) / 3 || 0);
    const [frame] = await player.generateThumbnailsAsync(at, { maxWidth: COVER_SIDE, maxHeight: COVER_SIDE });
    if (!frame) throw new UploadError('invalid_video');
    const image = await ImageManipulator.manipulate(frame).renderAsync();
    return { ...(await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG })), duration };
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
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
  }).catch((e) => {
    if (__DEV__) console.warn('[galería]', e);
    throw new UploadError('unreadable');
  }).finally(closed);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  if (asset.type !== 'video') return { uri: asset.uri, width: asset.width, height: asset.height };
  // sin poder recortarlo, uno largo no sirve
  if (!canTrimVideos && (asset.duration ?? 0) > (MAX_VIDEO_SECONDS + MARGIN) * 1000) throw new UploadError('video_too_long');
  try {
    const cover = await coverOf(asset.uri);
    // si es demasiado largo, de entrada se queda el principio: publish.tsx abre enseguida el recorte
    const trim = cover.duration > MAX_VIDEO_SECONDS + MARGIN ? { start: 0, end: MAX_VIDEO_SECONDS } : undefined;
    return { ...cover, video: asset.uri, trim, size: asset.fileSize || new File(asset.uri).size || undefined };
  } catch (e) {
    if (__DEV__) console.warn('[video] no se pudo sacar la portada:', e);
    throw new UploadError('invalid_video');
  }
}

/** Se queda solo con ese trozo (undefined: entero). La portada sale de él */
export async function trimVideo(picked: PickedMedia, trim?: Trim): Promise<PickedMedia> {
  if (!picked.video) return picked;
  const media = { ...picked, compressed: undefined, video: picked.video }; // lo comprimido era de otro trozo
  try {
    return { ...media, ...(await coverOf(media.video, trim)), trim };
  } catch (e) {
    if (__DEV__) console.warn('[video] sin portada nueva:', e);
    return { ...media, trim }; // sirve la que ya tenía
  }
}

/** Pasa el video original por nuestro módulo. Lo que devolvió la vez anterior se borra */
async function convert({ video, trim }: PickedMedia, side: number, bitrate: number, signal?: AbortSignal) {
  if (!VideoShrink || !video) throw new UploadError('compress_failed');
  signal?.throwIfAborted();
  const cancel = () => { VideoShrink?.cancelAsync().catch(() => {}); };
  signal?.addEventListener('abort', cancel);
  try {
    return await VideoShrink.shrinkAsync(video, side, bitrate, trim?.start ?? 0, trim?.end ?? 0);
  } catch (e) {
    signal?.throwIfAborted();
    if (__DEV__) console.warn('[video] no se pudo comprimir:', e);
    throw new UploadError('compress_failed');
  } finally {
    signal?.removeEventListener('abort', cancel);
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
export async function readyVideo(media: PickedMedia, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (media.compressed) return media.compressed.uri;
  // en iOS ya viene comprimido del selector
  if (!media.trim && (!VideoShrink || Platform.OS === 'ios')) return media.video!;
  try {
    return await convert(media, 720, plan(media, 720).bitrate, signal);
  } catch (e) {
    if (signal?.aborted || media.trim) throw e; // entero no es lo que se quería publicar
    return media.video!;
  }
}
