// Juegos mencionados en el texto de una publicación con «#» y su nombre («#Rocket League»). Así se elegía el juego antes de tener su
// propia etiqueta (Post.game): esto sigue aquí para que las publicaciones de entonces se vean igual.
import type { Game } from './types';

const WORD = /[\p{L}\p{N}_]/u;
/** Para comparar sin cambiar la longitud: los iPhone escriben ’ en vez de ' */
const same = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'");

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
