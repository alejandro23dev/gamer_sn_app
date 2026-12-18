// Historial de notificaciones guardado en el teléfono y cuáles no se han visto aún
import { getChats, getOutbox, readCache, writeCache } from './local';
import { readRoomUnread } from './roomStore';
import type { AppNotification } from './types';

/** Qué se ha pedido borrar: una (id) o todas, hasta la fecha de lo que se veía */
export type Deletion = { id?: number; createdAt: string };

// si después llega un aviso nuevo en la misma línea, ese no se borra
const matches = (n: AppNotification, d: Deletion) =>
  (d.id === undefined || n.id === d.id) && Date.parse(n.created_at) <= Date.parse(d.createdAt);

const stored = (owner: string) => readCache<AppNotification[]>(owner, 'notifications') ?? [];

/** Las guardadas, sin las que están esperando a borrarse en el servidor */
export function getNotifications(owner: string) {
  const gone = getOutbox(owner).flatMap((a) => (a.type === 'notification-delete' ? [a.payload] : []));
  return stored(owner).filter((n) => !gone.some((d) => matches(n, d)));
}

/** Cuando el servidor ya las ha borrado */
export const dropNotifications = (owner: string, deletion: Deletion) =>
  writeCache(owner, 'notifications', stored(owner).filter((n) => !matches(n, deletion)));

/** Hasta cuándo se había visto la pestaña, en milisegundos */
export const seenUntil = (owner: string) => Date.parse(readCache<string>(owner, 'notifications-seen') ?? '') || 0;

export const markSeen = (owner: string, newest: string) => writeCache(owner, 'notifications-seen', newest);

/** Las que han llegado desde la última vez que se abrió la pestaña. Un chat ya leído no cuenta */
export function countUnseen(owner: string) {
  const seen = seenUntil(owner);
  const unread = new Set(getChats(owner).filter((c) => c.unread > 0).map((c) => c.partner));
  const rooms = readRoomUnread(owner);
  return getNotifications(owner).filter(
    (n) => Date.parse(n.created_at) > seen && (n.type !== 'message' || unread.has(n.from.id))
      && (n.type !== 'room_message' || !!rooms[n.room ?? '']),
  ).length;
}
