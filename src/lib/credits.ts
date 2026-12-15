// De dónde viene la portada y el tráiler de cada juego: se cargan de las páginas oficiales
// de Steam y de la Microsoft Store / Xbox. Se enseña como crédito en la ficha del juego.
import type { Game } from './types';

const SOURCES: [host: RegExp, name: string][] = [
  [/steamstatic\.com$/, 'Steam'],
  [/s-microsoft\.com$|xboxservices\.com$/, 'Microsoft Store / Xbox'],
];

/** Nombres de las tiendas o editoras de las que salen las imágenes y el tráiler del juego */
export function assetSources(game: Pick<Game, 'cover_url' | 'banner_url' | 'trailer_url'>) {
  const names = new Set<string>();
  for (const url of [game.cover_url, game.banner_url, game.trailer_url]) {
    if (!url) continue;
    let host = '';
    try {
      host = new URL(url).hostname;
    } catch {
      continue;
    }
    const found = SOURCES.find(([pattern]) => pattern.test(host));
    if (found) names.add(found[1]);
  }
  return [...names];
}
