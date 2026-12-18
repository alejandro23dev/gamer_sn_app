// Chat interno de una sala. Se guarda en el teléfono lo último descargado (se lee sin conexión) y lo que
// se escribe sale por la misma cola que el chat entre amigos. Quien manda es el servidor (db.sql).
import { unwrap } from './api';
import { enqueue, getOutbox, readCache, writeCache } from './local';
import { dismissRoom } from './notifications';
import { withPending, type Bubble } from './overlay';
import { RETENTION_DAYS } from './retention';
import { setRoomMuted } from './rooms';
import { supabase } from './supabase';
import type { RoomChat, RoomMessage } from './types';

/** Mensajes que se piden de golpe; al subir se piden más, hasta el tope de room_chat en db.sql */
export const ROOM_PAGE = 40;
export const ROOM_MAX = 500;

export const roomChatKey = (room: string) => `room-chat:${room}`;
const UNREAD = 'room-unread';

/** { sala: mensajes sin leer } */
export type RoomUnread = Record<string, number>;

/** `chat` null: no eres miembro o la sala ya no existe */
export type SavedRoomChat = { chat: RoomChat | null };

export const fetchRoomChat = async (room: string, limit: number): Promise<SavedRoomChat> =>
  ({ chat: unwrap(await supabase.rpc('room_chat', { p_room: room, p_limit: limit })) as RoomChat | null });

export const savedMessages = (owner: string, room: string) =>
  readCache<SavedRoomChat>(owner, roomChatKey(room))?.chat?.messages ?? [];

/** Lo que el servidor devuelve al enviar, editar o borrar pasa a la copia del teléfono */
export function saveRoomMessage(owner: string, message: RoomMessage) {
  const chat = readCache<SavedRoomChat>(owner, roomChatKey(message.room_id))?.chat;
  if (!chat) return;
  const messages = [message, ...chat.messages.filter((m) => m.id !== message.id)].sort((a, b) => b.id - a.id);
  writeCache(owner, roomChatKey(message.room_id), { chat: { ...chat, messages } });
}

/** El id del servidor de un mensaje propio que se envió con ese `clientId` */
export const roomMessageId = (owner: string, room: string, clientId: string) =>
  savedMessages(owner, room).find((m) => m.sender_id === owner && m.client_id === clientId)?.id ?? null;

/** El chat tal como se ve (del más nuevo al más antiguo), con lo que aún no ha salido */
export function overlayRoomMessages(me: string, room: string, saved: RoomMessage[]): Bubble[] {
  const oldest = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const sent: Bubble[] = saved
    .filter((m) => Date.parse(m.created_at) >= oldest)
    .map((m) => {
      // en un grupo, ✓✓ es que les ha llegado a todos, y de color que lo han leído todos
      const all = (count?: number) => (m.total && (count ?? 0) >= m.total ? m.created_at : null);
      return {
        key: m.sender_id === me && m.client_id ? m.client_id : String(m.id),
        id: m.id,
        clientId: m.sender_id === me ? (m.client_id ?? undefined) : undefined,
        mine: m.sender_id === me,
        content: m.content,
        at: Date.parse(m.created_at),
        pending: false,
        deleted: !!m.deleted_at,
        edited: !!m.edited_at && !m.deleted_at,
        deliveredAt: all(m.delivered),
        readAt: all(m.read),
        replyTo: m.reply_to,
        quoted: m.quote,
        author: { id: m.sender_id, alias: m.alias, avatar_color: m.avatar_color },
        counts: m.sender_id === me ? { total: m.total ?? 0, delivered: m.delivered ?? 0, read: m.read ?? 0 } : undefined,
      };
    });
  return withPending(sent, getOutbox(me), room, 'room-message');
}

/** Cuántos hay sin leer en cada sala, sin lo que ya se ha leído aquí y el servidor aún no sabe */
export async function pullRoomUnread(owner: string) {
  const { data } = await supabase.rpc('room_unread');
  if (!data) return;
  const counts = { ...(data as RoomUnread) };
  for (const action of getOutbox(owner)) {
    if (action.type === 'room-read') delete counts[action.payload.to];
  }
  writeCache(owner, UNREAD, counts);
}

export const readRoomUnread = (owner: string) => readCache<RoomUnread>(owner, UNREAD) ?? {};

/** Silencia o vuelve a activar el chat de una sala: sus avisos y contadores desaparecen al momento */
export async function muteRoom(owner: string, room: string, muted: boolean) {
  await setRoomMuted(room, muted);
  if (muted) dismissRoom(room);
  await pullRoomUnread(owner);
}

/** Da por leído el chat en el acto; el servidor se entera ahora o cuando haya conexión. Devuelve si había algo nuevo */
export function markRoomRead(owner: string, room: string) {
  const counts = readRoomUnread(owner);
  if (counts[room]) {
    const rest = { ...counts };
    delete rest[room];
    writeCache(owner, UNREAD, rest);
  }
  const newest = savedMessages(owner, room).find((m) => m.sender_id !== owner)?.id ?? 0;
  if (newest <= (readCache<number>(owner, `room-read:${room}`) ?? 0)) return false;
  writeCache(owner, `room-read:${room}`, newest);
  enqueue(owner, { type: 'room-read', payload: { to: room, upTo: newest } });
  return true;
}
