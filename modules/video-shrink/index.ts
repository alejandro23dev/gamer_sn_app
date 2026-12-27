// Comprimir y recortar un video antes de subirlo. En iOS, además, el selector ya lo entrega en H.264, a 1080p como mucho (videoExportPreset, en lib/video.ts)
import { requireOptionalNativeModule } from 'expo';

type VideoShrink = {
  /** `start` y `end`: el trozo que se queda, en segundos. Los dos a 0: entero */
  shrinkAsync(uri: string, shortSide: number, bitrate: number, start: number, end: number): Promise<string>;
  /** `crop`: la parte de la imagen que se queda, [x, y, ancho, alto], de 0 a 1. Solo con `canCrop` */
  shrinkAsync(uri: string, shortSide: number, bitrate: number, start: number, end: number, crop: number[]): Promise<string>;
  /** falta en una compilación de la app anterior al encuadre */
  canCrop?: boolean;
  cancelAsync(): Promise<void>;
};

/** null en la web y en una compilación de la app anterior a este módulo */
export default requireOptionalNativeModule<VideoShrink>('VideoShrink');
