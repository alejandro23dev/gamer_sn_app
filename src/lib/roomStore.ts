// Lo que se guarda en el teléfono de los chats de sala. Va aparte de roomChat.ts porque lo usan sync.ts e
// inbox.ts, y aquí no se puede importar nada que hable con el servidor (se importarían en círculo).
import { readCache, writeCache } from './local';
import type { RoomChat, RoomMessage } from './types';

export const roomChatKey = (room: string) => `room-chat:${room}`;
export const ROOM_UNREAD_KEY = 'room-unread';

/** { sala: mensajes sin leer } */
export type RoomUnread = Record<string, number>;

/** `chat` null: no eres miembro o la sala ya no existe */
export type SavedRoomChat = { chat: RoomChat | null };

export const readRoomUnread = (owner: string) => readCache<RoomUnread>(owner, ROOM_UNREAD_KEY) ?? {};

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
