// Mencionar juegos en una publicación: «#» y el nombre del juego. En el texto se guarda tal cual («#Rocket League») y es la app la
// que lo busca en el catálogo al enseñarlo: no hay nada que guardar en el servidor y en una versión antigua se lee igual.
import type { Game } from './types';

/** Lo más largo que se busca detrás de un «#» */
const MAX_QUERY = 40;

const WORD = /[\p{L}\p{N}_]/u;
/** Para comparar sin cambiar la longitud: los iPhone escriben ’ en vez de ' */
const same = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'");
/** Para buscar: además, sin acentos */
const plain = (text: string) => same(text).normalize('NFD').replace(/\p{M}/gu, '');

/** Un «#» en medio de una palabra no menciona nada */
const starts = (text: string, hash: number) => hash === 0 || !WORD.test(text[hash - 1]);

/** El juego mencionado en el «#» de esa posición: el de nombre más largo, que hay «Halo» y «Halo Infinite» */
function gameAt(text: string, hash: number, games: Iterable<Game>) {
  let found: Game | null = null;
  for (const game of games) {
    const { length } = game.title;
    if (!length || (found && length <= found.title.length)) continue;
    const end = hash + 1 + length;
    if (same(text.slice(hash + 1, end)) !== same(game.title)) continue;
    if (end < text.length && WORD.test(text[end])) continue; // el nombre sigue: es otra palabra
    found = game;
  }
  return found;
}

export type TextPart = { text: string; game?: string };

/** El texto en trozos: los que llevan `game` (su id) son menciones */
export function splitMentions(text: string, catalog: Iterable<Game>): TextPart[] {
  const games = text.includes('#') ? [...catalog] : []; // se recorre una vez por cada «#»
  const parts: TextPart[] = [];
  let from = 0;
  for (let hash = text.indexOf('#'); hash >= 0; hash = text.indexOf('#', hash + 1)) {
    const game = starts(text, hash) ? gameAt(text, hash, games) : null;
    if (!game) continue;
    if (hash > from) parts.push({ text: text.slice(from, hash) });
    from = hash + 1 + game.title.length;
    parts.push({ text: text.slice(hash, from), game: game.id });
    hash = from - 1;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

/** Lo que se está escribiendo detrás de un «#», con el cursor en `caret`. null: no se está mencionando nada */
export function mentionQuery(text: string, caret: number, games: Iterable<Game>) {
  const hash = text.lastIndexOf('#', caret - 1);
  if (caret < 1 || hash < 0 || !starts(text, hash)) return null;
  const query = text.slice(hash + 1, caret);
  if (query.length > MAX_QUERY || /^\s|\n/.test(query)) return null;
  const done = gameAt(text, hash, games);
  // ya está escrito entero y se sigue con la frase
  if (done && caret > hash + 1 + done.title.length) return null;
  return { hash, query };
}

/** Los juegos que encajan: primero los que empiezan así, luego los que tienen una palabra que empieza así y luego los demás */
export function findGames(query: string, games: Iterable<Game>) {
  const wanted = plain(query).trimEnd();
  const rank = (title: string) => {
    const name = plain(title);
    if (name.startsWith(wanted)) return 0;
    if (name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted))) return 1;
    return name.includes(wanted) ? 2 : 3;
  };
  return [...games].map((game) => ({ game, rank: rank(game.title) })).filter((g) => g.rank < 3)
    .sort((a, b) => a.rank - b.rank).map((g) => g.game);
}

/** Pone el juego donde se estaba escribiendo y un espacio detrás. `caret`: dónde queda el cursor */
export function putMention(text: string, hash: number, caret: number, title: string) {
  const rest = text.slice(caret);
  const before = `${text.slice(0, hash)}#${title}`;
  return { text: before + (/^\s/.test(rest) ? rest : ` ${rest}`), caret: before.length + 1 };
}
