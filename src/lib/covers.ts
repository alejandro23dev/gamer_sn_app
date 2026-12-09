// Las portadas se descargan a archivos del teléfono: se ven al instante y sin conexión.
// Van en la carpeta de documentos, que el sistema no vacía cuando falta espacio.
import { Directory, File, Paths } from 'expo-file-system';

const folder = new Directory(Paths.document, 'covers');
const nameOf = (url: string) => `${url.replace(/[^a-z0-9]+/gi, '_').slice(-120)}.jpg`;

let saved: Set<string> | null = null;

function savedNames() {
  if (!saved) {
    folder.create({ idempotent: true, intermediates: true });
    saved = new Set(folder.list().map((entry) => entry.name));
  }
  return saved;
}

/** El archivo local si ya se descargó; si no, la dirección de internet */
export function coverSource(url: string | null): string | null {
  if (!url || !savedNames().has(nameOf(url))) return url;
  return new File(folder, nameOf(url)).uri;
}

async function download(url: string) {
  const name = nameOf(url);
  // se baja a un archivo temporal: un corte a medias no deja una imagen rota
  const partial = new File(folder, `${name}.part`);
  await File.downloadFileAsync(url, partial, { idempotent: true });
  await partial.move(new File(folder, name));
  savedNames().add(name);
}

let running = false;

/** Descarga las que falten, de cuatro en cuatro. Las que fallen se reintentan otro día */
export async function downloadCovers(urls: string[]) {
  if (running) return;
  running = true;
  try {
    const missing = urls.filter((url) => !savedNames().has(nameOf(url)));
    for (let i = 0; i < missing.length; i += 4) {
      await Promise.allSettled(missing.slice(i, i + 4).map(download));
    }
  } catch (e) {
    console.log('Portadas:', e instanceof Error ? e.message : e);
  } finally {
    running = false;
  }
}
