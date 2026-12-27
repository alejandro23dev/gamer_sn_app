// Qué fotos y videos de internet están ya descargados enteros en este teléfono: los del contenido por adelantado (preload.ts) y los de los clips (clipStore.ts).
// Quien enseña una foto o un video pregunta aquí de dónde leerlo.
const files = new Map<string, string>();

/** Del teléfono, si está descargado; si no, la misma dirección */
export const localUri = (url: string) => files.get(url) ?? url;
export const isLocal = (url?: string | null) => !!url && files.has(url);
export const setLocal = (url: string, uri: string) => { files.set(url, uri); };

/** Ese archivo no se puede leer: a partir de ahora, de internet */
export const forgetLocal = (url: string) => { files.delete(url); };

/** Se ha vaciado esa carpeta */
export function forgetFolder(name: string) {
  for (const [url, uri] of files) if (uri.includes(`/${name}/`)) files.delete(url);
}

/** Con qué nombre se guarda. El final de la dirección es único y conserva la extensión */
export const nameOf = (url: string) => url.replace(/[^a-z0-9.]+/gi, '_').slice(-80);
