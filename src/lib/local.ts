// Copia local en SQLite. Todo se separa por usuario (owner).
//  records  -> jugadores conocidos, una fila por cada uno
//  messages -> todo el historial de chats
//  cache    -> el resto del contenido descargado (perfil, amistades...)
//  pending  -> cambios de perfil aún sin subir (uno por dato, con su hora)
//  outbox   -> acciones aún sin enviar (mensajes y amistades), en orden
import { Directory, Paths } from 'expo-file-system';

import { sqlite } from './sqlite';
import type { Message } from './types';

sqlite.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS cache (
    owner TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, saved_at INTEGER NOT NULL,
    PRIMARY KEY (owner, key)
  );
  CREATE TABLE IF NOT EXISTS records (
    owner TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (owner, kind, id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    owner TEXT NOT NULL, id INTEGER NOT NULL, partner TEXT NOT NULL, unread INTEGER NOT NULL,
    updated_at INTEGER NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (owner, id)
  );
  CREATE INDEX IF NOT EXISTS messages_chat ON messages (owner, partner, id);
  CREATE TABLE IF NOT EXISTS pending (
    owner TEXT NOT NULL, field TEXT NOT NULL, value TEXT NOT NULL, changed_at INTEGER NOT NULL,
    PRIMARY KEY (owner, field)
  );
  CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, type TEXT NOT NULL,
    payload TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  -- restos del formato anterior y del catálogo de juegos con portadas (el de ahora va en cache)
  DELETE FROM cache WHERE key IN ('games', 'social', 'conversations', 'cursor:games', 'game-counts', 'home')
    OR key LIKE 'messages:%' OR key LIKE 'since:%' OR key LIKE 'chat-partner:%' OR key LIKE 'game:%';
  DELETE FROM records WHERE kind = 'game';
`);

// las portadas de juegos que descargaban las versiones anteriores
try {
  const covers = new Directory(Paths.document, 'covers');
  if (covers.exists) covers.delete();
} catch (e) {
  console.log('Portadas antiguas:', e instanceof Error ? e.message : e);
}

// --- Avisar a la interfaz cuando algo cambia ---
let version = 0;
const listeners = new Set<() => void>();
export const getVersion = () => version;
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function emit() {
  version++;
  listeners.forEach((l) => l());
}

// --- cache ---
export function readCache<T>(owner: string, key: string): T | null {
  const row = sqlite.getFirstSync<{ value: string }>(
    'SELECT value FROM cache WHERE owner = ? AND key = ?', [owner, key]);
  return row ? (JSON.parse(row.value) as T) : null;
}

export function writeCache(owner: string, key: string, value: unknown) {
  const json = JSON.stringify(value ?? null);
  const row = sqlite.getFirstSync<{ value: string }>(
    'SELECT value FROM cache WHERE owner = ? AND key = ?', [owner, key]);
  sqlite.runSync(
    'INSERT OR REPLACE INTO cache (owner, key, value, saved_at) VALUES (?, ?, ?, ?)',
    [owner, key, json, Date.now()]);
  if (row?.value !== json) emit(); // si no cambió nada, no se repinta
}

/** Borra todo lo descargado (al cerrar sesión) */
export function clearCache(owner: string) {
  sqlite.runSync('DELETE FROM cache WHERE owner = ?', [owner]);
  sqlite.runSync('DELETE FROM records WHERE owner = ?', [owner]);
  sqlite.runSync('DELETE FROM messages WHERE owner = ?', [owner]);
  emit();
}

// --- jugadores ---
export type Kind = 'player';

export function getRows<T>(owner: string, kind: Kind): T[] {
  return sqlite
    .getAllSync<{ data: string }>(
      'SELECT data FROM records WHERE owner = ? AND kind = ? ORDER BY id', [owner, kind])
    .map((r) => JSON.parse(r.data) as T);
}

/** Guarda lo que llega. Con `keep`, borra lo que ya no esté en esa lista y devuelve qué borró */
export function saveRows(owner: string, kind: Kind, rows: { id: string }[], keep?: string[]): string[] {
  let changes = 0;
  const removed: string[] = [];
  sqlite.withTransactionSync(() => {
    for (const row of rows) {
      changes += sqlite.runSync(
        `INSERT INTO records (owner, kind, id, data) VALUES (?, ?, ?, ?)
         ON CONFLICT (owner, kind, id) DO UPDATE SET data = excluded.data WHERE data <> excluded.data`,
        [owner, kind, row.id, JSON.stringify(row)]).changes;
    }
    if (!keep) return;
    const wanted = new Set(keep);
    const saved = sqlite.getAllSync<{ id: string }>(
      'SELECT id FROM records WHERE owner = ? AND kind = ?', [owner, kind]);
    for (const { id } of saved) {
      if (wanted.has(id)) continue;
      sqlite.runSync('DELETE FROM records WHERE owner = ? AND kind = ? AND id = ?', [owner, kind, id]);
      removed.push(id);
    }
  });
  if (changes || removed.length) emit();
  return removed;
}

// --- chats ---
export type Chat = { partner: string; last: Message; unread: number };

// Hasta qué mensaje se ha leído cada chat en este teléfono, aunque el servidor aún no lo sepa
type ReadMark = { id: number; at: string };

export function saveMessages(owner: string, list: Message[]) {
  let changes = 0;
  const marks = new Map<string, ReadMark | null>();
  sqlite.withTransactionSync(() => {
    for (let m of list) {
      const mine = m.sender_id === owner;
      if (!mine && !m.read_at) {
        // lo ya leído aquí no vuelve a salir como nuevo
        if (!marks.has(m.sender_id)) marks.set(m.sender_id, readCache<ReadMark>(owner, `read:${m.sender_id}`));
        const mark = marks.get(m.sender_id);
        if (mark && m.id <= mark.id) m = { ...m, read_at: mark.at };
      }
      // una respuesta atrasada no puede pisar un estado más nuevo
      changes += sqlite.runSync(
        `INSERT INTO messages (owner, id, partner, unread, updated_at, data) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (owner, id) DO UPDATE
         SET unread = excluded.unread, updated_at = excluded.updated_at, data = excluded.data
         WHERE excluded.updated_at >= updated_at AND excluded.data <> data`,
        [owner, m.id, mine ? m.receiver_id : m.sender_id, !mine && !m.read_at ? 1 : 0,
          Date.parse(m.updated_at), JSON.stringify(m)]).changes;
    }
  });
  if (changes) emit();
}

/** Los últimos `limit` mensajes de un chat, del más nuevo al más antiguo */
export function getMessages(owner: string, partner: string, limit: number): Message[] {
  return sqlite
    .getAllSync<{ data: string }>(
      'SELECT data FROM messages WHERE owner = ? AND partner = ? ORDER BY id DESC LIMIT ?',
      [owner, partner, limit])
    .map((r) => JSON.parse(r.data) as Message);
}

/** Un mensaje por su id (para citarlo aunque no esté en la página que se ve) */
export function getMessage(owner: string, id: number): Message | null {
  const row = sqlite.getFirstSync<{ data: string }>('SELECT data FROM messages WHERE owner = ? AND id = ?', [owner, id]);
  return row ? (JSON.parse(row.data) as Message) : null;
}

/** El id del servidor de un mensaje propio que se envió con ese `clientId` */
export function messageIdByClient(owner: string, clientId: string): number | null {
  return sqlite.getFirstSync<{ id: number }>(
    "SELECT id FROM messages WHERE owner = ? AND json_extract(data, '$.client_id') = ? AND json_extract(data, '$.sender_id') = ?",
    [owner, clientId, owner])?.id ?? null;
}

/** Último mensaje y no leídos de cada chat */
export function getChats(owner: string): Chat[] {
  return sqlite
    .getAllSync<{ partner: string; data: string; unread: number }>(
      `SELECT m.partner, m.data, t.unread FROM messages m
       JOIN (SELECT MAX(id) AS id, SUM(unread) AS unread FROM messages WHERE owner = ? GROUP BY partner) t
         ON m.id = t.id
       WHERE m.owner = ? ORDER BY m.id DESC`,
      [owner, owner])
    .map((r) => ({ partner: r.partner, last: JSON.parse(r.data) as Message, unread: r.unread }));
}

export function countUnread(owner: string): number {
  return sqlite.getFirstSync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM messages WHERE owner = ? AND unread = 1', [owner])?.total ?? 0;
}

/** Da por leído un chat en el acto. Devuelve el último mensaje leído, o 0 si no había ninguno nuevo */
export function markChatRead(owner: string, partner: string): number {
  const unread = sqlite.getAllSync<{ data: string }>(
    'SELECT data FROM messages WHERE owner = ? AND partner = ? AND unread = 1 ORDER BY id', [owner, partner]);
  if (!unread.length) return 0;
  const messages = unread.map((r) => JSON.parse(r.data) as Message);
  const mark: ReadMark = { id: messages[messages.length - 1].id, at: new Date().toISOString() };
  sqlite.withTransactionSync(() => {
    for (const m of messages) {
      sqlite.runSync('UPDATE messages SET unread = 0, data = ? WHERE owner = ? AND id = ?',
        [JSON.stringify({ ...m, read_at: mark.at }), owner, m.id]);
    }
  });
  writeCache(owner, `read:${partner}`, mark);
  emit();
  return mark.id;
}

export function deleteChats(owner: string, partners: string[]) {
  let changes = 0;
  for (const partner of partners) {
    changes += sqlite.runSync('DELETE FROM messages WHERE owner = ? AND partner = ?', [owner, partner]).changes;
  }
  if (changes) emit();
}

/** Borra los mensajes enviados antes de `before` (milisegundos) */
export function purgeMessages(owner: string, before: number) {
  const { changes } = sqlite.runSync(
    "DELETE FROM messages WHERE owner = ? AND julianday(json_extract(data, '$.created_at')) < julianday(?)",
    [owner, new Date(before).toISOString()]);
  if (changes) emit();
}

// --- cambios de perfil pendientes ---
export type Pending = { field: string; value: string; changed_at: number };

export function getPending(owner: string): Pending[] {
  return sqlite.getAllSync<Pending>(
    'SELECT field, value, changed_at FROM pending WHERE owner = ?', [owner]);
}

export function setPending(owner: string, field: string, value: string) {
  sqlite.runSync(
    'INSERT OR REPLACE INTO pending (owner, field, value, changed_at) VALUES (?, ?, ?, ?)',
    [owner, field, value, Date.now()]);
  emit();
}

/** Solo borra si el usuario no volvió a cambiarlo mientras se subía */
export function dropPending(owner: string, sent: Pending[]) {
  for (const p of sent) {
    sqlite.runSync(
      'DELETE FROM pending WHERE owner = ? AND field = ? AND changed_at = ?',
      [owner, p.field, p.changed_at]);
  }
  if (sent.length) emit();
}

// --- acciones pendientes ---
export type Action =
  // replyTo: id del mensaje citado; replyToClient: el mismo, si aún no ha salido (se resuelve al enviar)
  | { type: 'message'; payload: { to: string; content: string; clientId: string; replyTo?: number; replyToClient?: string } }
  | { type: 'message-edit'; payload: { to: string; content: string; clientId?: string; id?: number } }
  | { type: 'message-delete'; payload: { to: string; clientId?: string; id?: number } }
  | { type: 'read'; payload: { to: string; upTo: number } }
  // chat de sala: `to` es la sala
  | { type: 'room-message'; payload: { to: string; content: string; clientId: string; replyTo?: number; replyToClient?: string } }
  | { type: 'room-message-edit'; payload: { to: string; content: string; clientId?: string; id?: number } }
  | { type: 'room-message-delete'; payload: { to: string; clientId?: string; id?: number } }
  | { type: 'room-read'; payload: { to: string; upTo: number } }
  // sin id se borran todas; en ambos casos, solo lo que se veía: hasta createdAt
  | { type: 'notification-delete'; payload: { to: string; id?: number; createdAt: string } }
  | { type: 'friend-request' | 'friend-accept' | 'friend-reject' | 'friend-remove'; payload: { to: string } };

export type Queued = Action & { id: number; created_at: number };

export function getOutbox(owner: string): Queued[] {
  return sqlite
    .getAllSync<{ id: number; type: string; payload: string; created_at: number }>(
      'SELECT id, type, payload, created_at FROM outbox WHERE owner = ? ORDER BY id', [owner])
    .map((r) => ({ ...r, payload: JSON.parse(r.payload) }) as Queued);
}

export function enqueue(owner: string, action: Action) {
  sqlite.runSync(
    'INSERT INTO outbox (owner, type, payload, created_at) VALUES (?, ?, ?, ?)',
    [owner, action.type, JSON.stringify(action.payload), Date.now()]);
  emit();
}

/** Cambia una acción que todavía no ha salido */
export function updateOutbox(id: number, action: Action) {
  sqlite.runSync('UPDATE outbox SET payload = ? WHERE id = ?', [JSON.stringify(action.payload), id]);
  emit();
}

export function dequeue(id: number) {
  sqlite.runSync('DELETE FROM outbox WHERE id = ?', [id]);
  emit();
}

export const countPending = (owner: string) => getPending(owner).length + getOutbox(owner).length;

/** Al eliminar la cuenta: tampoco queda nada por subir */
export function clearPending(owner: string) {
  sqlite.runSync('DELETE FROM pending WHERE owner = ?', [owner]);
  sqlite.runSync('DELETE FROM outbox WHERE owner = ?', [owner]);
  emit();
}
