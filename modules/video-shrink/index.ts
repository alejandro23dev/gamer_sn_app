// Comprimir un video antes de subirlo. Solo Android: en iOS lo hace el selector del teléfono (videoExportPreset, en lib/video.ts).
import { requireOptionalNativeModule } from 'expo';

type VideoShrink = {
  shrinkAsync(uri: string, shortSide: number, bitrate: number): Promise<string>;
  cancelAsync(): Promise<void>;
};

/** null en iOS, en la web y en una compilación de la app anterior a este módulo */
export default requireOptionalNativeModule<VideoShrink>('VideoShrink');
