// El encuadre de un video. Todos se publican en vertical (9:16), para que se vean igual en Clips y en el muro. El que tiene otra forma se corta por
// el centro al elegirlo, y quien lo publica lo desliza para quedarse con la parte que quiera (VideoFramer.tsx). Se corta en el teléfono, al subirlo.
import type { ViewStyle } from 'react-native';

/** La forma de un clip: ancho entre alto */
export const CLIP = 9 / 16;
/** Los teléfonos redondean el tamaño: hasta aquí de diferencia, es 9:16 */
const MARGIN = 0.02;
/** Los videos de antes pueden tener otra forma. Hasta esta, llenan la pantalla sin que se note lo que se pierde por los lados */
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
