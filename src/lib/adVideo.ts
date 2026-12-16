// El video de un anuncio se descarga entero y se reproduce desde el teléfono. iOS solo reproduce
// desde internet si el servidor sabe enviarlo a trozos, y EAS Hosting no lo hace.
import { Directory, File, Paths } from 'expo-file-system';

// carpeta de caché: si falta espacio el sistema la vacía y se vuelve a descargar
const folder = new Directory(Paths.cache, 'ads');
const nameOf = (url: string) => `${url.replace(/[^a-z0-9]+/gi, '_').slice(-120)}.mp4`;

const running = new Map<string, Promise<string>>();

async function download(url: string) {
  folder.create({ idempotent: true, intermediates: true });
  const video = new File(folder, nameOf(url));
  if (video.exists) return video.uri;
  // se baja a un archivo temporal: un corte a medias no deja un video roto
  const partial = new File(folder, `${nameOf(url)}.part`);
  await File.downloadFileAsync(url, partial, { idempotent: true });
  await partial.move(new File(folder, nameOf(url)));
  return video.uri;
}

/** La dirección desde la que se puede reproducir ya, sin descargar nada; null si aún no está */
export function savedVideo(url: string): string | null {
  if (url.includes('.m3u8')) return url;
  const video = new File(folder, nameOf(url));
  return video.exists ? video.uri : null;
}

/** Dirección desde la que reproducirlo. Dos peticiones a la vez comparten la descarga */
export function videoSource(url: string): Promise<string> {
  // una lista HLS apunta a otros archivos: esa se reproduce desde internet
  if (url.includes('.m3u8')) return Promise.resolve(url);
  let job = running.get(url);
  if (!job) {
    job = download(url).finally(() => running.delete(url));
    running.set(url, job);
  }
  return job;
}
