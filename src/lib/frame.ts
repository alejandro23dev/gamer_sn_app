// La forma de un video. Se publica entero, con la que tenga: cortar a vertical uno apaisado (los de una consola) deja un tercio de la imagen y se ve
// borroso. Quien quiera puede quedarse con una parte vertical (9:16), que elige deslizando (VideoFramer.tsx) y se corta en el teléfono, al subirlo.
import type { ViewStyle } from 'react-native';

/** La forma de un clip: ancho entre alto */
export const CLIP = 9 / 16;
/** Los teléfonos redondean el tamaño: hasta aquí de diferencia, es 9:16 */
const MARGIN = 0.02;
/** Hasta esta forma, llenan la pantalla sin que se note lo que se pierde por los lados. Los más anchos salen enteros, sobre su portada borrosa */
const TALL = 0.7;

/** `ratio`: el ancho del video original entre su alto. `at`: la parte que se queda, de 0 (la izquierda o, si es más alto, arriba) a 1 */
export type Frame = { ratio: number; at: number };

/** La parte que se queda, en proporción al original: de 0 a 1 */
export type Crop = { x: number; y: number; width: number; height: number };

export const isClip = (ratio: number) => Math.abs(ratio / CLIP - 1) <= MARGIN;
export const fillsClip = (ratio: number) => ratio <= TALL;

/** De uno más ancho se corta por los lados; de uno más alto, por arriba y por abajo */
export function cropOf({ ratio, at }: Frame): Crop {
  const width = Math.min(1, CLIP / ratio);
  const height = Math.min(1, ratio / CLIP);
  return { x: (1 - width) * at, y: (1 - height) * at, width, height };
}

/** Dónde poner el video original para que en un hueco de 9:16 se vea solo lo que se queda, llenándolo */
export function frameStyle(frame: Frame): ViewStyle {
  const { x, y, width, height } = cropOf(frame);
  return {
    position: 'absolute',
    width: `${100 / width}%`, left: `${(-100 * x) / width}%`,
    height: `${100 / height}%`, top: `${(-100 * y) / height}%`,
  };
}
