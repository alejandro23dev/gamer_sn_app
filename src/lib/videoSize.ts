// Cuánto pesa el video que se va a publicar y cómo aligerarlo. Solo se publica si es ligero.
import { CLIP } from './frame';
import type { PickedMedia } from './video';

export const MB = 1024 * 1024;
/** Hasta aquí es ligero y se puede publicar: lo mismo que admite el hosting (`max_video_bytes` en hosting/config.php). Por encima de HEAVY, muy pesado; entre los dos, un poco pesado */
export const LIGHT = 60 * MB;
export const HEAVY = 90 * MB;
/** Los teléfonos no clavan los bits por segundo que se les piden: se apunta algo más abajo */
const AIM = 0.85;
/** Bits por segundo del sonido, y lo mínimo para que la imagen se entienda */
const AUDIO = 128_000;
const MIN_BITRATE = 300_000;

/** Los tamaños a los que se puede dejar. `side`: el lado corto, en píxeles */
export const QUALITIES = [
  { side: 1080, bitrate: 6_000_000 },
  { side: 720, bitrate: 2_800_000 },
  { side: 540, bitrate: 1_500_000 },
  { side: 360, bitrate: 750_000 },
] as const;
export type Side = (typeof QUALITIES)[number]['side'];

export type Weight = 'light' | 'medium' | 'heavy';
export const weightOf = (size: number): Weight => (size <= LIGHT ? 'light' : size <= HEAVY ? 'medium' : 'heavy');

type Media = Pick<PickedMedia, 'size' | 'duration' | 'trim' | 'compressed'>;

/** Los tamaños que se ofrecen. Nunca se agranda: 1080p, solo si lo que se publica los tiene. Uno apaisado de 1080p cortado a vertical se queda en 607 */
export function qualitiesOf({ short, frame }: Pick<PickedMedia, 'short' | 'frame'>) {
  const left = (short ?? Infinity) * (frame ? Math.min(1, CLIP / Math.min(frame.ratio, 1)) : 1);
  return QUALITIES.filter(({ side }) => side < 1080 || left >= 1080);
}

/** Lo que dura el trozo que se publica, en segundos. 0: no se sabe */
const lengthOf = ({ duration = 0, trim }: Media) => (trim ? trim.end - trim.start : duration) || 0;

/** Lo que pesa, en bytes. Recortado y sin comprimir es un cálculo: la parte que le toca del original. undefined: no se sabe */
export function videoSize(media: Media) {
  if (media.compressed) return media.compressed.size;
  if (!media.size) return undefined;
  return media.trim && media.duration ? media.size * Math.min(1, lengthOf(media) / media.duration) : media.size;
}

/** Con qué bits por segundo comprimirlo a ese tamaño para que quede ligero, sin pasar de los que ya tiene, y lo que pesará */
export function plan(media: Media, side: Side) {
  let { bitrate }: { bitrate: number } = QUALITIES.find((q) => q.side === side)!;
  const length = lengthOf(media);
  if (length) bitrate = Math.min(bitrate, (LIGHT * AIM * 8) / length - AUDIO);
  if (media.size && media.duration) bitrate = Math.min(bitrate, (media.size * 8) / media.duration - AUDIO);
  bitrate = Math.round(Math.max(bitrate, MIN_BITRATE));
  return { bitrate, size: ((bitrate + AUDIO) * length) / 8 };
}
