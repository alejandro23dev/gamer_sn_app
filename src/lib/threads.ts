// Los hilos de los comentarios: cada uno con sus respuestas debajo. Una respuesta puede tener las suyas; van todas a la misma altura, como en Facebook,
// y la que contesta a otra respuesta dice a quién.
import type { PostComment } from './posts';

export type ThreadRow = {
  comment: PostComment;
  /** cuelga de otro: va más a la derecha */
  reply: boolean;
  /** a quién contesta, si no es al primero del hilo */
  to?: string;
  /** detrás va otra respuesta del mismo hilo: la línea que las une sigue */
  more: boolean;
  /** tiene respuestas, que se irían con él */
  answered: boolean;
};

const byAge = (a: PostComment, b: PostComment) => a.id - b.id;

/** En el orden en que se dibujan */
export function threadRows(comments: PostComment[]): ThreadRow[] {
  const byId = new Map(comments.map((c) => [c.id, c]));
  const answered = new Set(comments.map((c) => c.parent_id));
  const threads = new Map<number, PostComment[]>();
  for (const c of [...comments].sort(byAge)) {
    let top = c;
    // un padre que no está (se acaba de borrar) no deja la respuesta sin salir
    for (let up = byId.get(top.parent_id ?? 0); up; up = byId.get(top.parent_id ?? 0)) top = up;
    threads.set(top.id, [...(threads.get(top.id) ?? []), c]);
  }
  return [...threads.values()].flatMap((thread) => thread.map((comment, i) => ({
    comment,
    reply: i > 0,
    to: comment.parent_id && comment.parent_id !== thread[0].id ? byId.get(comment.parent_id)?.author.alias : undefined,
    more: i < thread.length - 1,
    answered: answered.has(comment.id),
  })));
}

/** Ese comentario y todo lo que cuelga de él: lo que se va al borrarlo */
export function withReplies(comments: PostComment[], id: number) {
  const gone = new Set([id]);
  // una respuesta siempre es posterior a lo que contesta
  for (const c of [...comments].sort(byAge)) if (c.parent_id && gone.has(c.parent_id)) gone.add(c.id);
  return gone;
}
