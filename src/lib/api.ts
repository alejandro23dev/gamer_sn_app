import { enqueue, getRows, saveRows } from './local';
import { dismissFrom } from './notifications';
import { syncNow } from './sync';
import type { KnownPlayer, Player } from './types';

/** Lanza el error de Supabase o devuelve los datos */
export function unwrap<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  // se lanza el error original; friendlyError decide qué ve el usuario
  if (res.error) throw res.error;
  return res.data;
}

/** En línea primero; después, quien se conectó más recientemente; el nombre solo desempata */
export function byPresence(a: Player, b: Player) {
  const lastSeen = (p: Player) => Date.parse(p.last_online_at ?? '') || 0;
  return Number(b.is_online) - Number(a.is_online) || lastSeen(b) - lastSeen(a) || a.alias.localeCompare(b.alias);
}

/** Guarda la acción y la envía ahora, o cuando vuelva la conexión */
export async function friendAction(
  owner: string,
  type: 'friend-request' | 'friend-accept' | 'friend-reject' | 'friend-remove',
  userId: string,
  player?: Player,
) {
  // Sin conexión, la solicitud enviada debe poder verse con su alias y avatar
  if (player && !getRows<KnownPlayer>(owner, 'player').some((p) => p.id === userId)) {
    saveRows(owner, 'player', [{ ...player, version: '', accounts: [] } as KnownPlayer]);
  }
  enqueue(owner, { type, payload: { to: userId } });
  // La solicitud ya está atendida: fuera su aviso
  dismissFrom(userId, 'friend_request');
  await syncNow(owner);
}
