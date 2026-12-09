// Versión web de covers.ts: de guardar las imágenes se encarga la caché del navegador
import { Image } from 'expo-image';

export const coverSource = (url: string | null) => url;

export async function downloadCovers(urls: string[]) {
  await Image.prefetch(urls, 'memory-disk').catch(() => false);
}
