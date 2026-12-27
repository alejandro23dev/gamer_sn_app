// Descargar un archivo entero al teléfono (los videos de los anuncios y el contenido por adelantado)
import { File, type Directory } from 'expo-file-system';

/** Si ya está, no se vuelve a bajar */
export async function download(url: string, folder: Directory, name: string) {
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, name);
  if (file.exists) return file;
  // se baja a un archivo temporal: un corte a medias no deja uno roto
  const partial = new File(folder, `${name}.part`);
  await File.downloadFileAsync(url, partial, { idempotent: true });
  await partial.move(file);
  return file;
}
