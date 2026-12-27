// Las publicaciones que ya has visto, que salen mucho menos. Solo se apuntan en el teléfono
import { readCache, writeCache } from './local';

export const POSTS_SEEN = 'posts-seen';
export const CLIPS_SEEN = 'clips-seen';
/** Cuántas se recuerdan */
const MAX_SEEN = 200;

export const readSeen = (owner: string, key: string) => readCache<string[]>(owner, key) ?? [];

export function markSeen(owner: string, batch: { id: string }[], key: string) {
  const ids = batch.map((p) => p.id);
  if (ids.length) writeCache(owner, key, [...ids, ...readSeen(owner, key).filter((id) => !ids.includes(id))].slice(0, MAX_SEEN));
}
