// Comprimir y recortar un video antes de subirlo. En iOS, además, el selector ya lo entrega a 720p (videoExportPreset, en lib/video.ts)
import { requireOptionalNativeModule } from 'expo';

type VideoShrink = {
  /** `start` y `end`: el trozo que se queda, en segundos. Los dos a 0: entero */
  shrinkAsync(uri: string, shortSide: number, bitrate: number, start: number, end: number): Promise<string>;
  cancelAsync(): Promise<void>;
};

/** null en la web y en una compilación de la app anterior a este módulo */
export default requireOptionalNativeModule<VideoShrink>('VideoShrink');
