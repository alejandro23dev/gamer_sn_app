// Motor de sincronización entre la copia local (SQLite) y Supabase
import { ALIAS_TAKEN, SERVER_ERROR, friendlyError, isSessionError } from './errors';
import { dropNotifications, type Deletion } from './inbox';
import {
  dequeue, dropPending, enqueue, getOutbox, getPending, messageIdByClient, readCache, saveMessages, updateOutbox,
  writeCache,
  type Queued,
} from './local';
import { overlayFriendships } from './overlay';
import { roomMessageId, saveRoomMessage } from './roomStore';
import { checkSessionError, isDeleted } from './session';
import { supabase } from './supabase';
import type { Friendship, LinkedAccount, Message, Player, RoomMessage } from './types';
import { tr } from './i18n';

type ServerState = {
  profile: Player;
  accounts: LinkedAccount[];
  /** words: las palabras no permitidas, cuando el motivo es `content` */
  rejected: { field: string; reason: 'taken' | 'invalid' | 'content' | 'cooldown' | 'premium'; words?: string | null }[];
};

type DbError = { code?: string; message: string; details?: string };

// Errores que no se arreglan reintentando (datos inválidos o sin permiso)
const isPermanent = (error: DbError) => /^(22|23|P0|42501)/.test(error.code ?? '');

/**
 * Sube los cambios de perfil y descarga el estado final.
 * El servidor compara las fechas y se queda con el cambio más reciente.
 */
async function syncProfile(owner: string, notices: string[]) {
  const sent = getPending(owner);
  const changes = Object.fromEntries(
    sent.map((p) => [p.field, { value: p.value, age: (Date.now() - p.changed_at) / 1000 }]),
  );
  const { data, error } = await supabase.rpc('sync_profile', { p_changes: changes });
  if (error) throw error;

  const state = data as ServerState;
  writeCache(owner, 'profile', state.profile);
  writeCache(owner, 'accounts', state.accounts);
  dropPending(owner, sent);

  for (const r of state.rejected) {
    notices.push(
      r.field === 'alias' && r.reason === 'taken'
        ? tr('{error} Se mantiene "{alias}".', { error: ALIAS_TAKEN, alias: state.profile.alias })
        : r.reason === 'content'
          ? (r.words
            ? tr('Ese texto contiene lenguaje no permitido ("{words}"). Se mantiene el anterior.', { words: r.words })
            : tr('Ese texto contiene lenguaje no permitido. Se mantiene el anterior.'))
          : r.reason === 'cooldown'
          ? tr('Aún no puede volver a cambiar su alias. Se mantiene "{alias}".', { alias: state.profile.alias })
          : r.reason === 'premium'
            ? tr('Ese avatar es solo para PRO Players.')
            : tr('No se pudo guardar un cambio de su perfil.'),
    );
  }
}

async function send(owner: string, action: Queued): Promise<DbError | null> {
  const to = action.payload.to;
  switch (action.type) {
    case 'message': {
      const { content, clientId, replyTo, replyToClient } = action.payload;
      // si respondía a un mensaje que aún no había salido, ya ha salido (la cola va en orden)
      const reply = replyTo ?? (replyToClient ? messageIdByClient(owner, replyToClient) : null);
      const { data, error } = await supabase
        .from('messages')
        .insert({ sender_id: owner, receiver_id: to, content, client_id: clientId, ...(reply ? { reply_to: reply } : {}) })
        .select()
        .single();
      if (data) saveMessages(owner, [data as Message]);
      if (error?.code !== '23505') return error;
      // Ya se había enviado antes: se recupera para mostrarlo
      const sent = await supabase.from('messages').select('*')
        .eq('sender_id', owner).eq('client_id', clientId).single();
      if (sent.data) saveMessages(owner, [sent.data as Message]);
      return sent.error;
    }
    case 'message-edit':
    case 'message-delete': {
      const target = { p_client_id: action.payload.clientId ?? null, p_id: action.payload.id ?? null };
      const { data, error } = action.type === 'message-edit'
        ? await supabase.rpc('edit_message', { ...target, p_content: action.payload.content })
        : await supabase.rpc('delete_message', target);
      if (data) saveMessages(owner, [data as Message]);
      return error;
    }
    case 'read': {
      const { data, error } = await supabase.from('messages').update({ read_at: new Date().toISOString() })
        .eq('receiver_id', owner).eq('sender_id', to).lte('id', action.payload.upTo).is('read_at', null).select();
      if (data) saveMessages(owner, data as Message[]);
      return error;
    }
    case 'room-message': {
      const { content, clientId, replyTo, replyToClient } = action.payload;
      const reply = replyTo ?? (replyToClient ? roomMessageId(owner, to, replyToClient) : null);
      // con el mismo clientId no se duplica: el servidor devuelve el que ya tenía
      const { data, error } = await supabase.rpc('send_room_message',
        { p_room: to, p_content: content, p_client_id: clientId, p_reply_to: reply });
      if (data) saveRoomMessage(owner, data as RoomMessage);
      return error;
    }
    case 'room-message-edit':
    case 'room-message-delete': {
      const target = { p_client_id: action.payload.clientId ?? null, p_id: action.payload.id ?? null };
      const { data, error } = action.type === 'room-message-edit'
        ? await supabase.rpc('edit_room_message', { ...target, p_content: action.payload.content })
        : await supabase.rpc('delete_room_message', target);
      if (data) saveRoomMessage(owner, data as RoomMessage);
      return error;
    }
    case 'room-read':
      return (await supabase.rpc('read_room', { p_room: to, p_up_to: action.payload.upTo })).error;
    case 'notification-delete': {
      const { id, createdAt } = action.payload;
      let query = supabase.from('notifications').delete().eq('user_id', owner).lte('created_at', createdAt);
      if (id !== undefined) query = query.eq('id', id);
      const { error } = await query;
      if (!error) dropNotifications(owner, { id, createdAt });
      return error;
    }
    case 'friend-request':
      return (await supabase.rpc('send_friend_request', { p_user: to })).error;
    case 'friend-accept':
      return (await supabase.from('friendships').update({ status: 'accepted' })
        .eq('requester_id', to).eq('addressee_id', owner)).error;
    case 'friend-reject':
      // Solo borra si sigue pendiente: un aviso antiguo no puede eliminar a un amigo
      return (await supabase.from('friendships').delete()
        .eq('requester_id', to).eq('addressee_id', owner).eq('status', 'pending')).error;
    case 'friend-remove':
      return (await supabase.from('friendships').delete().or(
        `and(requester_id.eq.${owner},addressee_id.eq.${to}),and(requester_id.eq.${to},addressee_id.eq.${owner})`,
      )).error;
  }
}

/** Por qué no entró un mensaje con lenguaje no permitido, diciendo qué palabras fueron */
function blockedNotice(edit: boolean, words?: string) {
  if (!words) {
    return edit ? tr('No se pudo editar el mensaje: contiene lenguaje no permitido.') : tr('Mensaje no enviado: contiene lenguaje no permitido.');
  }
  return edit
    ? tr('No se pudo editar el mensaje: contiene lenguaje no permitido ("{words}").', { words })
    : tr('Mensaje no enviado: contiene lenguaje no permitido ("{words}").', { words });
}

async function flush(owner: string, notices: string[]) {
  // Se relee en cada paso: un mensaje borrado mientras tanto ya no se envía
  for (let [action] = getOutbox(owner); action; [action] = getOutbox(owner)) {
    const error = await send(owner, action);
    if (error && !isPermanent(error)) throw error; // sin red: se reintenta luego, en el mismo orden
    // un "leído" que no entra no es cosa del usuario
    if (error && action.type !== 'read' && action.type !== 'room-read') {
      notices.push(
        error.message === 'content_not_allowed'
          ? blockedNotice(action.type === 'message-edit' || action.type === 'room-message-edit', error.details)
          : action.type === 'message' || action.type === 'room-message'
          ? tr('No se pudo entregar: "{text}"', { text: action.payload.content.slice(0, 40) })
          : action.type === 'message-edit'
            ? tr('No se pudo editar el mensaje: solo es posible durante la primera hora y entre amigos.')
            : action.type === 'room-message-edit'
              ? tr('No se pudo editar el mensaje: solo es posible durante la primera hora.')
              : action.type === 'message-delete' || action.type === 'room-message-delete'
              ? tr('No se pudo eliminar el mensaje: solo es posible durante la primera hora.')
              : action.type === 'notification-delete'
                ? tr('No se pudo eliminar la notificación.')
                : tr('Una acción de amistad no se pudo completar.'),
      );
    }
    if (!error) keepFriendship(owner, action);
    dequeue(action.id);
  }
}

/**
 * Lo que el servidor ya aceptó pasa a la copia local antes de salir de la cola.
 * Si no, hasta la próxima descarga se ve como antes y los botones parpadean.
 */
function keepFriendship(owner: string, action: Queued) {
  const saved = readCache<Friendship[]>(owner, 'friendships');
  if (saved) writeCache(owner, 'friendships', overlayFriendships(owner, saved, [action]));
}

type Target = {
  id?: number; clientId?: string; queueId?: number; replyTo?: number | null; replyToClient?: string;
};

/** Edita un mensaje propio, haya salido ya o no */
export function editMessage(owner: string, to: string, target: Target, content: string) {
  const { id, clientId, queueId, replyTo, replyToClient } = target;
  if (queueId && clientId) {
    // al corregir un mensaje que aún no salió, sigue siendo una respuesta al mismo mensaje
    updateOutbox(queueId, {
      type: 'message',
      payload: { to, content, clientId, ...(replyTo ? { replyTo } : {}), ...(replyToClient ? { replyToClient } : {}) },
    });
  }
  enqueue(owner, { type: 'message-edit', payload: { to, content, id, clientId } });
  return syncNow(owner);
}

/** Elimina un mensaje propio. Si aún no había salido, ya no se envía */
export function deleteMessage(owner: string, to: string, target: Target) {
  const { id, clientId, queueId } = target;
  if (queueId) dequeue(queueId);
  enqueue(owner, { type: 'message-delete', payload: { to, id, clientId } });
  return syncNow(owner);
}

/** Lo mismo en el chat de una sala */
export function editRoomMessage(owner: string, room: string, target: Target, content: string) {
  const { id, clientId, queueId, replyTo, replyToClient } = target;
  if (queueId && clientId) {
    updateOutbox(queueId, {
      type: 'room-message',
      payload: { to: room, content, clientId, ...(replyTo ? { replyTo } : {}), ...(replyToClient ? { replyToClient } : {}) },
    });
  }
  enqueue(owner, { type: 'room-message-edit', payload: { to: room, content, id, clientId } });
  return syncNow(owner);
}

export function deleteRoomMessage(owner: string, room: string, target: Target) {
  const { id, clientId, queueId } = target;
  if (queueId) dequeue(queueId);
  enqueue(owner, { type: 'room-message-delete', payload: { to: room, id, clientId } });
  return syncNow(owner);
}

/** Elimina una notificación (o todas). Sin conexión se borra al volver */
export function deleteNotifications(owner: string, from: string, deletion: Deletion) {
  enqueue(owner, { type: 'notification-delete', payload: { to: from, ...deletion } });
  return syncNow(owner);
}

let onNotice: (message: string) => void = () => {};
export function setNoticeHandler(handler: (message: string) => void) {
  onNotice = handler;
}

let serverFailing = false;

async function run(owner: string) {
  if (isDeleted(owner)) return;
  const notices: string[] = [];
  try {
    await flush(owner, notices);
    await syncProfile(owner, notices);
    serverFailing = false;
  } catch (e) {
    // Los cambios siguen guardados. Si falla el servidor se avisa una sola vez.
    if (isSessionError(e)) return checkSessionError(e); // otro dispositivo tomó la cuenta: se cierra la sesión
    const message = friendlyError(e);
    if (message === SERVER_ERROR && !serverFailing) {
      serverFailing = true;
      notices.push(message);
    }
  }
  if (notices.length) onNotice(notices.join('\n'));
}

let queue: Promise<void> = Promise.resolve();

/** Sincroniza todo. Las llamadas se encadenan: nunca corren dos a la vez. */
export function syncNow(owner: string): Promise<void> {
  queue = queue.then(() => run(owner));
  return queue;
}
