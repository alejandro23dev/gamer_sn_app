// El video de un anuncio se descarga entero y se reproduce desde el teléfono. iOS solo reproduce
// desde internet si el servidor sabe enviarlo a trozos, y EAS Hosting no lo hace.
import { Directory, Paths } from 'expo-file-system';

import { download } from './download';

// carpeta de caché: si falta espacio el sistema la vacía y se vuelve a descargar
const folder = new Directory(Paths.cache, 'ads');
const nameOf = (url: string) => `${url.replace(/[^a-z0-9]+/gi, '_').slice(-120)}.mp4`;

const running = new Map<string, Promise<string>>();

/** Dirección desde la que reproducirlo, cuando ya está descargado del todo. Dos peticiones a la vez comparten la descarga */
export function videoSource(url: string): Promise<string> {
  // una lista HLS apunta a otros archivos: esa se reproduce desde internet
  if (url.includes('.m3u8')) return Promise.resolve(url);
  let job = running.get(url);
  if (!job) {
    job = download(url, folder, nameOf(url)).then((file) => file.uri).finally(() => running.delete(url));
    running.set(url, job);
  }
  return job;
}
