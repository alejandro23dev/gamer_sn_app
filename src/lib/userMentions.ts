// Amigos mencionados con «@» en un comentario o en el chat de una sala. Quién queda mencionado lo decide el servidor (mentioned_friends en db.sql) y llega
// con el texto; aquí se busca dónde está cada uno, con sus mismas reglas, y qué nombre se está escribiendo.

/** Un amigo mencionado: `name` es el alias que tenía entonces, que es el que está en el texto */
export type Mention = { id: string; name: string };

/** Una «@» pegada a otra palabra, como la de un correo, no menciona a nadie */
const MENTION = /(^|[^\p{L}\p{N}_.@])@([A-Za-z0-9_.]{3,})/gu;
const WRITING = /(?:^|[^\p{L}\p{N}_.@])@([A-Za-z0-9_.]{0,20})$/u;

/** Los puntos de detrás pueden ser del alias o de la frase: vale el alias más largo que encaje */
function named(word: string, mentions: Mention[]) {
  const text = word.toLowerCase();
  return mentions
    .filter(({ name }) => text.startsWith(name.toLowerCase()) && /^\.*$/.test(text.slice(name.length)))
    .sort((a, b) => b.name.length - a.name.length)[0];
}

export type MentionPart = { text: string; user?: string };

/** El texto en trozos: los que llevan `user` (su id) son menciones */
export function splitUsers(text: string, mentions: Mention[] = []): MentionPart[] {
  if (!mentions.length) return [{ text }];
  const parts: MentionPart[] = [];
  let from = 0;
  for (const match of text.matchAll(MENTION)) {
    const found = named(match[2], mentions);
    if (!found) continue;
    const at = match.index + match[1].length;
    if (at > from) parts.push({ text: text.slice(from, at) });
    from = at + 1 + found.name.length;
    parts.push({ text: text.slice(at, from), user: found.id });
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

/** Lo que se lleva escrito del nombre, con el cursor en `caret`. null: no se está mencionando a nadie */
export const writingMention = (text: string, caret: number) => WRITING.exec(text.slice(0, caret))?.[1] ?? null;

/** Pone el alias en el sitio de lo que se llevaba escrito. `caret`: dónde sigue el cursor */
export function putMention(text: string, caret: number, alias: string) {
  const start = Math.min(caret, text.length) - (writingMention(text, caret)?.length ?? 0);
  const before = `${text.slice(0, start)}${alias} `;
  return { text: before + text.slice(caret).replace(/^ /, ''), caret: before.length };
}
