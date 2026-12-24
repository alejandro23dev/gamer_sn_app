// Bloquear y reportar jugadores. Todo lo comprueba y aplica el servidor (db.sql)
import { unwrap } from './api';
import { deleteChats, dequeue, getOutbox, readCache, writeCache } from './local';
import { dismissFrom } from './notifications';
import { checkSessionError } from './session';
import { supabase } from './supabase';
import type { BlockedUser, Friendship } from './types';
import { tr } from './i18n';

// La lista de bloqueados vive en la copia local (llega con pull) y se pone al día aquí
const saveBlocked = (owner: string, change: (list: BlockedUser[]) => BlockedUser[]) =>
  writeCache(owner, 'blocked', change(readCache<BlockedUser[]>(owner, 'blocked') ?? []));

export const REPORT_REASONS = [
  { code: 'abuse', name: tr('Insultos o acoso') },
  { code: 'sexual', name: tr('Contenido sexual u ofensivo') },
  { code: 'spam', name: tr('Spam o estafa') },
  { code: 'impersonation', name: tr('Se hace pasar por otra persona') },
  { code: 'cheating', name: tr('Trampas en los juegos') },
  { code: 'other', name: tr('Otro motivo') },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['code'];

/** Las salas se reportan aparte: otros motivos */
export const ROOM_REPORT_REASONS = [
  { code: 'abuse', name: tr('Insultos o acoso') },
  { code: 'sexual', name: tr('Contenido sexual u ofensivo') },
  { code: 'spam', name: tr('Spam o estafa') },
  { code: 'other', name: tr('Otro motivo') },
] as const;

/** Las publicaciones, igual que las salas */
export const POST_REPORT_REASONS = ROOM_REPORT_REASONS;

export type RoomReportReason = (typeof ROOM_REPORT_REASONS)[number]['code'];

async function call<T>(request: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>) {
  try {
    return unwrap(await request) as T;
  } catch (e) {
    checkSessionError(e); // otro dispositivo tomó la cuenta
    throw e;
  }
}

/** Bloquea y quita al momento del teléfono su chat, la amistad y lo que quedara por enviarle */
export async function blockUser(owner: string, user: BlockedUser) {
  const { id: userId, alias, avatar_icon, avatar_color, platform } = user;
  await call(supabase.rpc('block_user', { p_user: userId }));
  saveBlocked(owner, (list) =>
    [{ id: userId, alias, avatar_icon, avatar_color, platform }, ...list.filter((u) => u.id !== userId)]);
  for (const action of getOutbox(owner)) {
    if (action.payload.to === userId) dequeue(action.id);
  }
  const friendships = readCache<Friendship[]>(owner, 'friendships');
  if (friendships) {
    writeCache(owner, 'friendships',
      friendships.filter((f) => f.requester_id !== userId && f.addressee_id !== userId));
  }
  deleteChats(owner, [userId]);
  dismissFrom(userId, 'message');
  dismissFrom(userId, 'friend_request');
}

export async function unblockUser(owner: string, userId: string) {
  await call<void>(supabase.rpc('unblock_user', { p_user: userId }));
  saveBlocked(owner, (list) => list.filter((u) => u.id !== userId));
}

export const reportUser = (userId: string, reason: ReportReason, details: string) =>
  call<'ok' | 'rate_limited'>(
    supabase.rpc('report_user', { p_user: userId, p_reason: reason, p_details: details }));

export const reportRoom = (roomId: string, reason: RoomReportReason, details: string) =>
  call<'ok' | 'rate_limited'>(
    supabase.rpc('report_room', { p_room: roomId, p_reason: reason, p_details: details }));

export const reportPost = (postId: string, reason: RoomReportReason, details: string) =>
  call<'ok' | 'rate_limited'>(
    supabase.rpc('report_post', { p_post: postId, p_reason: reason, p_details: details }));
