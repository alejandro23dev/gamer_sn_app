// Descarga a la copia local los amigos y chats. La primera vez se trae todo;
// después solo lo que haya cambiado. Las pantallas leen siempre de la copia local.
import { unwrap } from './api';
import { deleteChats, getOutbox, getRows, readCache, saveMessages, saveRows, writeCache } from './local';
import { announceProGift } from './proGift';
import { purgeOld } from './retention';
import { isDeleted } from './session';
import { supabase } from './supabase';
import type { AppNotification, BlockedUser, Friendship, KnownPlayer, Message, Presence } from './types';

const PAGE = 500; // el mismo tope que pull_changes en db.sql
const OVERLAP = 30000; // solape por si dos cambios se guardaron desordenados

type PresenceRow = Presence[string] & { id: string };

type Changes = {
  friendships: Friendship[];
  related: string[];
  players: Omit<KnownPlayer, 'is_online'>[];
  presence: PresenceRow[];
  messages: Message[];
  // ajustes de la cuenta: sin ellos si db.sql no está actualizado
  blocked?: BlockedUser[];
  two_factor?: boolean;
  pro_price?: number;
  /** el precio sin descuento y el descuento en % (con un db.sql sin actualizar no llegan) */
  pro_base?: number;
  pro_discount?: number;
  notifications?: AppNotification[];
};

const latest = (dates: string[], previous: string | null) =>
  dates.reduce((max, date) => (!max || Date.parse(date) > Date.parse(max) ? date : max), previous);

function savePresence(owner: string, rows: PresenceRow[]) {
  // siempre en el mismo orden: si nadie cambió de estado, no se repinta nada
  const sorted = [...rows].sort((a, b) => a.id.localeCompare(b.id));
  writeCache(owner, 'presence', Object.fromEntries(
    sorted.map((p) => [p.id, {
      is_online: p.is_online,
      current_game_id: p.current_game_id ?? null,
      // mientras está en línea cambia a cada latido y no se muestra: así no se repinta
      last_online_at: p.is_online ? null : p.last_online_at,
    }])));
}

let sessionNumber = 0;
/** Al cerrar sesión: lo que esté en camino ya no se guarda */
export function cancelPulls() {
  sessionNumber++;
}

/** Quién está en línea y a qué juega: lo único que se consulta a menudo */
export async function pullPresence(owner: string) {
  const session = sessionNumber;
  const ids = getRows<KnownPlayer>(owner, 'player').map((p) => p.id);
  if (!ids.length) return;
  const { data } = await supabase.from('player_status')
    .select('id,is_online,current_game_id,last_online_at').in('id', ids);
  if (data && session === sessionNumber) savePresence(owner, data as PresenceRow[]);
}

async function run(owner: string) {
  if (isDeleted(owner)) return;
  const session = sessionNumber;
  let newest = readCache<string>(owner, 'cursor:messages');
  let after = newest ? { at: new Date(Date.parse(newest) - OVERLAP).toISOString(), id: 0 } : null;

  for (;;) {
    const versions = Object.fromEntries(getRows<KnownPlayer>(owner, 'player').map((p) => [p.id, p.version]));
    const changes = unwrap(await supabase.rpc('pull_changes', {
      p_players: versions,
      p_after_at: after?.at ?? null,
      p_after_id: after?.id ?? 0,
    })) as Changes;
    if (session !== sessionNumber) return;

    // se conserva también a quien tiene una solicitud aún sin enviar
    const waiting = getOutbox(owner).map((a) => a.payload.to);
    deleteChats(owner, saveRows(owner, 'player', changes.players, [...changes.related, ...waiting]));

    saveMessages(owner, changes.messages);
    newest = latest(changes.messages.map((m) => m.updated_at), newest);
    if (newest) writeCache(owner, 'cursor:messages', newest);

    if (changes.blocked) writeCache(owner, 'blocked', changes.blocked);
    if (changes.two_factor !== undefined) writeCache(owner, 'two-factor', changes.two_factor);
    if (changes.pro_price !== undefined) writeCache(owner, 'pro-price', changes.pro_price);
    if (changes.pro_base !== undefined) {
      writeCache(owner, 'pro-offer', { base: changes.pro_base, discount: changes.pro_discount ?? 0 });
    }
    // llegan siempre las 25 últimas: se guardan para verlas sin conexión
    if (changes.notifications) {
      writeCache(owner, 'notifications', changes.notifications);
      noticeProGift(owner, changes.notifications);
    }
    savePresence(owner, changes.presence);
    writeCache(owner, 'friendships', changes.friendships);

    const last = changes.messages.at(-1);
    if (!last || changes.messages.length < PAGE) break;
    after = { at: last.updated_at, id: last.id };
  }

  purgeOld(owner); // por si ha llegado algo caducado que el servidor aún no había borrado
}

let tail: Promise<void> = Promise.resolve();
let queued: { owner: string; done: Promise<void> } | null = null;

/**
 * Un regalo de PRO más nuevo que el último visto: sale la ventana. La primera vez solo se apunta desde cuándo mirar
 * (al entrar en un teléfono nuevo no salen regalos antiguos)
 */
function noticeProGift(owner: string, notifications: AppNotification[]) {
  const gift = notifications.find((n) => n.type === 'pro_gift');
  const seen = readCache<string>(owner, 'pro-gift-seen');
  if (!seen) {
    writeCache(owner, 'pro-gift-seen', gift?.created_at ?? notifications[0]?.created_at ?? new Date().toISOString());
  } else if (gift && Date.parse(gift.created_at) > Date.parse(seen)) {
    writeCache(owner, 'pro-gift-seen', gift.created_at);
    announceProGift();
  }
}

/** Pone al día la copia local. Las llamadas seguidas se juntan en una sola */
export function pull(owner: string): Promise<void> {
  if (queued?.owner === owner) return queued.done;
  const done = tail.catch(() => {}).then(() => {
    queued = null;
    return run(owner);
  });
  tail = done;
  queued = { owner, done };
  return done;
}
