// Historial de notificaciones guardado en el teléfono y cuáles no se han visto aún
import { getChats, readCache, writeCache } from './local';
import type { AppNotification } from './types';

export const getNotifications = (owner: string) => readCache<AppNotification[]>(owner, 'notifications') ?? [];

/** Hasta cuándo se había visto la pestaña, en milisegundos */
export const seenUntil = (owner: string) => Date.parse(readCache<string>(owner, 'notifications-seen') ?? '') || 0;

export const markSeen = (owner: string, newest: string) => writeCache(owner, 'notifications-seen', newest);

/** Las que han llegado desde la última vez que se abrió la pestaña. Un chat ya leído no cuenta */
export function countUnseen(owner: string) {
  const seen = seenUntil(owner);
  const unread = new Set(getChats(owner).filter((c) => c.unread > 0).map((c) => c.partner));
  return getNotifications(owner).filter(
    (n) => Date.parse(n.created_at) > seen && (n.type !== 'message' || unread.has(n.from.id)),
  ).length;
}
