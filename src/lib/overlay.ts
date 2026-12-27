// Lo que ve el usuario = datos del servidor + sus cambios aún sin subir
import type { Chat, Pending, Queued } from './local';
import type { Friendship, LinkedAccount, Message, Player, RoomMessage } from './types';

const TEXT_FIELDS = [
  'alias', 'avatar_icon', 'avatar_color', 'bio', 'country', 'lang_primary', 'lang_secondary', 'platform',
] as const;
const isTextField = (field: string): field is (typeof TEXT_FIELDS)[number] =>
  (TEXT_FIELDS as readonly string[]).includes(field);

export function overlayProfile(profile: Player | null, pending: Pending[]): Player | null {
  if (!profile) return null;
  const result = { ...profile };
  for (const { field, value } of pending) {
    if (isTextField(field)) {
      result[field] = value;
    } else if (field === 'show_online') {
      result.show_online = value === 'true';
    } else if (field === 'playing') {
      result.current_game_id = value || null;
    } else if (field === 'favorites') {
      result.favorite_rooms = value ? value.split(',') : [];
    } else if (field === 'favorite_games') {
      result.favorite_games = value ? value.split(',') : [];
    }
  }
  return result;
}

export function overlayAccounts(owner: string, accounts: LinkedAccount[], pending: Pending[]): LinkedAccount[] {
  let result = accounts;
  for (const { field, value } of pending) {
    if (field !== 'steam' && field !== 'xbox' && field !== 'psn') continue;
    result = result.filter((a) => a.provider !== field);
    if (value) {
      result = [...result, { user_id: owner, provider: field, external_id: value, external_name: value, verified: false }];
    }
  }
  return result;
}

export type Bubble = {
  key: string;
  id?: number;
  clientId?: string;
  queueId?: number;
  mine: boolean;
  content: string;
  at: number;
  pending: boolean;
  deleted: boolean;
  edited: boolean;
  deliveredAt: string | null;
  readAt: string | null;
  /** id del mensaje al que responde (o, si ese aún no ha salido, su `clientId`) */
  replyTo?: number | null;
  replyToClient?: string;
  /** en el chat de sala: quién lo escribió y, en los tuyos, a cuántos ha llegado */
  author?: { id: string; alias: string; avatar_color: string };
  counts?: { total: number; delivered: number; read: number };
  quoted?: RoomMessage['quote'];
  mentions?: RoomMessage['mentions'];
};

/** Un chat tal como se ve (del más nuevo al más antiguo), con envíos, ediciones y borrados pendientes */
export function overlayMessages(me: string, partner: string, saved: Message[], outbox: Queued[]): Bubble[] {
  const sent: Bubble[] = saved.map((m) => ({
    key: m.client_id ?? String(m.id),
    id: m.id,
    clientId: m.client_id ?? undefined,
    mine: m.sender_id === me,
    content: m.content,
    at: Date.parse(m.created_at),
    pending: false,
    deleted: !!m.deleted_at,
    edited: !!m.edited_at && !m.deleted_at,
    deliveredAt: m.delivered_at,
    readAt: m.read_at,
    replyTo: m.reply_to,
  }));

  return withPending(sent, outbox, partner, 'message');
}

/**
 * Añade a lo descargado lo que aún no ha salido: envíos, ediciones y borrados de un chat. `kind` separa
 * el chat entre amigos del de sala: sus mensajes tienen numeraciones distintas.
 */
export function withPending(sent: Bubble[], outbox: Queued[], to: string, kind: 'message' | 'room-message'): Bubble[] {
  const waiting: Bubble[] = outbox
    .flatMap((a) =>
      a.type === kind && a.payload.to === to && !sent.some((b) => b.clientId === a.payload.clientId)
        ? [{
            key: a.payload.clientId, clientId: a.payload.clientId, queueId: a.id, mine: true,
            content: a.payload.content, at: a.created_at, pending: true, deleted: false, edited: false,
            deliveredAt: null, readAt: null,
            replyTo: a.payload.replyTo ?? null, replyToClient: a.payload.replyToClient,
          }]
        : [])
    .reverse();

  let result = [...waiting, ...sent];
  for (const action of outbox) {
    if (action.type !== `${kind}-edit` && action.type !== `${kind}-delete`) continue;
    const { id, clientId } = action.payload as { id?: number; clientId?: string };
    result = result.map((b) => {
      const same = (!!id && b.id === id) || (!!clientId && b.clientId === clientId);
      if (!same || b.deleted) return b;
      if (action.type === `${kind}-delete`) return { ...b, content: '', deleted: true, edited: false };
      const { content } = action.payload as { content: string };
      return b.content === content ? b : { ...b, content, edited: true };
    });
  }
  return result;
}

/** Lista de chats con lo último de cada uno, incluido lo que aún no ha salido */
export function overlayChats(me: string, chats: Chat[], outbox: Queued[]) {
  const saved = new Map(chats.map((c) => [c.partner, c]));
  const partners = new Set([...saved.keys(), ...outbox.flatMap((a) => (a.type === 'message' ? [a.payload.to] : []))]);
  return [...partners]
    .flatMap((partner) => {
      const chat = saved.get(partner);
      const [last] = overlayMessages(me, partner, chat ? [chat.last] : [], outbox);
      return last ? [{ partner, last, unread: chat?.unread ?? 0 }] : [];
    })
    .sort((a, b) => b.last.at - a.last.at);
}

export function overlayFriendships(owner: string, list: Friendship[], outbox: Queued[]): Friendship[] {
  let result = list;
  for (const action of outbox) {
    if (action.type !== 'friend-request' && action.type !== 'friend-accept' && action.type !== 'friend-reject'
      && action.type !== 'friend-remove') continue;
    const other = action.payload.to;
    const same = (f: Friendship) => f.requester_id === other || f.addressee_id === other;
    if (action.type === 'friend-remove') {
      result = result.filter((f) => !same(f));
    } else if (action.type === 'friend-reject') {
      result = result.filter((f) => !(same(f) && f.status === 'pending'));
    } else if (action.type === 'friend-accept') {
      result = result.map((f) => (same(f) ? { ...f, status: 'accepted' as const } : f));
    } else if (!result.some(same)) {
      result = [...result, { id: `local-${other}`, requester_id: owner, addressee_id: other, status: 'pending' }];
    }
  }
  return result;
}
