// Versión web de local.ts: el navegador usa localStorage en lugar de SQLite.
// En iOS y Android se usa local.ts. Ambas deben exportar lo mismo.
import type { Action, Chat, Kind, Pending, Queued } from './local';
import type { Message } from './types';

export type { Action, Chat, Kind, Pending, Queued };

const PREFIX = 'nexo:';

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

function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(PREFIX + key);
  return raw ? (JSON.parse(raw) as T) : fallback;
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // almacenamiento del navegador lleno: la app sigue funcionando con red
  }
}

// --- cache ---
type Entry = { value: unknown };

export function readCache<T>(owner: string, key: string): T | null {
  return (read<Entry | null>(`cache:${owner}:${key}`, null)?.value as T) ?? null;
}

export function writeCache(owner: string, key: string, value: unknown) {
  const before = JSON.stringify(readCache(owner, key));
  write(`cache:${owner}:${key}`, { value: value ?? null });
  if (before !== JSON.stringify(value ?? null)) emit();
}

const keysStarting = (prefix: string) =>
  Object.keys(localStorage)
    .filter((k) => k.startsWith(PREFIX + prefix))
    .map((k) => k.slice(PREFIX.length));

export function clearCache(owner: string) {
  ['cache', 'records', 'chat']
    .flatMap((area) => keysStarting(`${area}:${owner}:`))
    .forEach((key) => localStorage.removeItem(PREFIX + key));
  emit();
}

// restos del catálogo de juegos con portadas (el de ahora va en cache)
Object.keys(localStorage)
  .filter((k) => k.startsWith(`${PREFIX}records:`) && k.endsWith(':game'))
  .forEach((k) => localStorage.removeItem(k));

// --- jugadores ---
const readRows = (owner: string, kind: Kind) => read<Record<string, unknown>>(`records:${owner}:${kind}`, {});

export function getRows<T>(owner: string, kind: Kind): T[] {
  return Object.entries(readRows(owner, kind))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, row]) => row as T);
}

export function saveRows(owner: string, kind: Kind, rows: { id: string }[], keep?: string[]): string[] {
  const saved = readRows(owner, kind);
  const before = JSON.stringify(saved);
  for (const row of rows) saved[row.id] = row;
  const wanted = keep && new Set(keep);
  const removed = wanted ? Object.keys(saved).filter((id) => !wanted.has(id)) : [];
  for (const id of removed) delete saved[id];
  if (JSON.stringify(saved) !== before) {
    write(`records:${owner}:${kind}`, saved);
    emit();
  }
  return removed;
}

// --- chats (una lista por contacto, del más nuevo al más antiguo) ---
const readChat = (owner: string, partner: string) => read<Message[]>(`chat:${owner}:${partner}`, []);
const isUnread = (owner: string, m: Message) => m.sender_id !== owner && !m.read_at;

type ReadMark = { id: number; at: string };

export function saveMessages(owner: string, list: Message[]) {
  const partnerOf = (m: Message) => (m.sender_id === owner ? m.receiver_id : m.sender_id);
  let changed = false;
  for (const partner of new Set(list.map(partnerOf))) {
    const chat = new Map(readChat(owner, partner).map((m) => [m.id, m]));
    const mark = readCache<ReadMark>(owner, `read:${partner}`);
    for (let m of list.filter((x) => partnerOf(x) === partner)) {
      if (mark && isUnread(owner, m) && m.id <= mark.id) m = { ...m, read_at: mark.at };
      const old = chat.get(m.id);
      if (old && (Date.parse(m.updated_at) < Date.parse(old.updated_at) || JSON.stringify(old) === JSON.stringify(m))) continue;
      chat.set(m.id, m);
      changed = true;
    }
    write(`chat:${owner}:${partner}`, [...chat.values()].sort((a, b) => b.id - a.id));
  }
  if (changed) emit();
}

export const getMessages = (owner: string, partner: string, limit: number) => readChat(owner, partner).slice(0, limit);

export function getChats(owner: string): Chat[] {
  const prefix = `chat:${owner}:`;
  return keysStarting(prefix)
    .map((key) => {
      const messages = read<Message[]>(key, []);
      return { partner: key.slice(prefix.length), last: messages[0], unread: messages.filter((m) => isUnread(owner, m)).length };
    })
    .filter((chat) => chat.last)
    .sort((a, b) => b.last.id - a.last.id);
}

export const countUnread = (owner: string) => getChats(owner).reduce((total, chat) => total + chat.unread, 0);

export function markChatRead(owner: string, partner: string): number {
  const chat = readChat(owner, partner);
  const unread = chat.filter((m) => isUnread(owner, m));
  if (!unread.length) return 0;
  const mark: ReadMark = { id: Math.max(...unread.map((m) => m.id)), at: new Date().toISOString() };
  write(`chat:${owner}:${partner}`, chat.map((m) => (isUnread(owner, m) ? { ...m, read_at: mark.at } : m)));
  writeCache(owner, `read:${partner}`, mark);
  emit();
  return mark.id;
}

export function deleteChats(owner: string, partners: string[]) {
  let changed = false;
  for (const partner of partners) {
    const key = `${PREFIX}chat:${owner}:${partner}`;
    changed ||= localStorage.getItem(key) !== null;
    localStorage.removeItem(key);
  }
  if (changed) emit();
}

export function purgeMessages(owner: string, before: number) {
  let changed = false;
  for (const key of keysStarting(`chat:${owner}:`)) {
    const chat = read<Message[]>(key, []);
    const kept = chat.filter((m) => Date.parse(m.created_at) >= before);
    if (kept.length === chat.length) continue;
    write(key, kept);
    changed = true;
  }
  if (changed) emit();
}

// --- cambios de perfil pendientes ---
export const getPending = (owner: string) => read<Pending[]>(`pending:${owner}`, []);

export function setPending(owner: string, field: string, value: string) {
  const others = getPending(owner).filter((p) => p.field !== field);
  write(`pending:${owner}`, [...others, { field, value, changed_at: Date.now() }]);
  emit();
}

export function dropPending(owner: string, sent: Pending[]) {
  if (!sent.length) return;
  write(
    `pending:${owner}`,
    getPending(owner).filter((p) => !sent.some((s) => s.field === p.field && s.changed_at === p.changed_at)),
  );
  emit();
}

// --- acciones pendientes ---
export const getOutbox = (owner: string) => read<(Queued & { owner: string })[]>(`outbox:${owner}`, []);

export function enqueue(owner: string, action: Action) {
  const list = getOutbox(owner);
  const id = Math.max(Date.now(), (list.at(-1)?.id ?? 0) + 1);
  write(`outbox:${owner}`, [...list, { ...action, owner, id, created_at: Date.now() }]);
  emit();
}

function eachOutbox(change: (list: Queued[]) => Queued[]) {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(`${PREFIX}outbox:`))
    .forEach((k) => {
      const key = k.slice(PREFIX.length);
      write(key, change(read<Queued[]>(key, [])));
    });
  emit();
}

export function updateOutbox(id: number, action: Action) {
  eachOutbox((list) => list.map((a) => (a.id === id ? ({ ...a, payload: action.payload } as Queued) : a)));
}

export function dequeue(id: number) {
  eachOutbox((list) => list.filter((a) => a.id !== id));
}

export const countPending = (owner: string) => getPending(owner).length + getOutbox(owner).length;

export function clearPending(owner: string) {
  localStorage.removeItem(`${PREFIX}pending:${owner}`);
  localStorage.removeItem(`${PREFIX}outbox:${owner}`);
  emit();
}
