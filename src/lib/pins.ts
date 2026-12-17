// Anclados: salen siempre arriba en su lista (amigos o conversaciones). Como máximo 3 de cada.
// Se guardan en este teléfono, por cuenta (como la elección del sonido): no viajan al servidor.
export const MAX_PINNED = 3;
export type PinKind = 'friends' | 'chats';

const key = (owner: string, kind: PinKind) => `pinned-${kind}:${owner}`;

let version = 0;
const listeners = new Set<() => void>();
export const getPinsVersion = () => version;
export function subscribePins(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Ids anclados, en el orden en que se anclaron */
export function readPins(owner: string, kind: PinKind): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key(owner, kind)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(0, MAX_PINNED) : [];
  } catch {
    return [];
  }
}

export function writePins(owner: string, kind: PinKind, ids: string[]) {
  if (JSON.stringify(readPins(owner, kind)) === JSON.stringify(ids)) return;
  localStorage.setItem(key(owner, kind), JSON.stringify(ids));
  version++;
  listeners.forEach((listener) => listener());
}
