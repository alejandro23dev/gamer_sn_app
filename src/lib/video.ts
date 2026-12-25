// Elegir una foto o un video de la galería, y dejar el video listo para subirlo: con su portada, a 720p y en H.264, que se ve en
// cualquier teléfono. En iOS lo comprime el propio selector; en Android, nuestro módulo modules/video-shrink.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { Platform } from 'react-native';

import VideoShrink from '../../modules/video-shrink';
import { UploadError } from './errors';
import { openWindow } from './windows';

export type PickedImage = { uri: string; width: number; height: number };
/** Lo que se va a publicar. Con `video` (la dirección del archivo en el teléfono), la imagen es su portada */
export type PickedMedia = PickedImage & { video?: string };

/** Lo que puede durar un video, en segundos. El hosting deja algo más (`max_video_seconds` en hosting/config.php) */
export const MAX_VIDEO_SECONDS = 60;
/** Los móviles redondean: un video de «1:00» puede durar unas décimas más */
const MARGIN_MS = 1500;
/** Lado corto del video que se sube y sus bits por segundo: unos 20 MB por minuto */
const SHORT_SIDE = 720;
const BITRATE = 2_800_000;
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

/** Una imagen del principio del video, sin ser la primera, que muchas veces es negra */
async function coverOf(uri: string): Promise<PickedImage> {
  const player = createVideoPlayer(uri);
  try {
    await opened(player);
    const at = Math.min(1, player.duration / 3 || 0);
    const [frame] = await player.generateThumbnailsAsync(at, { maxWidth: COVER_SIDE, maxHeight: COVER_SIDE });
    if (!frame) throw new UploadError('invalid_video');
    const image = await ImageManipulator.manipulate(frame).renderAsync();
    return await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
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
  if ((asset.duration ?? 0) > MAX_VIDEO_SECONDS * 1000 + MARGIN_MS) throw new UploadError('video_too_long');
  try {
    return { ...(await coverOf(asset.uri)), video: asset.uri };
  } catch (e) {
    if (__DEV__) console.warn('[video] no se pudo sacar la portada:', e);
    throw new UploadError('invalid_video');
  }
}

/** El video comprimido. Si el teléfono no puede, el original: si pesa demasiado, se dirá al subirlo */
export async function shrinkVideo(uri: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (!VideoShrink) return uri;
  const cancel = () => { VideoShrink?.cancelAsync().catch(() => {}); };
  signal?.addEventListener('abort', cancel);
  try {
    return await VideoShrink.shrinkAsync(uri, SHORT_SIDE, BITRATE);
  } catch (e) {
    signal?.throwIfAborted();
    if (__DEV__) console.warn('[video] no se pudo comprimir:', e);
    return uri;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
