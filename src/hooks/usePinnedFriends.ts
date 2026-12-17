import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { useAuth } from '@/context/Auth';
import { byPresence } from '@/lib/api';
import { MAX_PINNED, getPinsVersion, readPins, subscribePins, writePins, type PinKind } from '@/lib/pins';
import type { Player } from '@/lib/types';

/** Anclados de una lista (amigos o conversaciones): hasta MAX_PINNED, siempre los primeros */
function usePins(kind: PinKind) {
  const { session } = useAuth();
  const me = session?.user.id;
  const version = useSyncExternalStore(subscribePins, getPinsVersion, getPinsVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pinned = useMemo(() => (me ? readPins(me, kind) : []), [me, kind, version]);

  const isPinned = useCallback((id: string) => pinned.includes(id), [pinned]);

  /** Ancla o desancla. Devuelve 'full' (y no hace nada) si ya hay MAX_PINNED anclados */
  const toggle = useCallback((id: string): 'pinned' | 'unpinned' | 'full' => {
    if (!me) return 'full';
    if (pinned.includes(id)) {
      writePins(me, kind, pinned.filter((other) => other !== id));
      return 'unpinned';
    }
    if (pinned.length >= MAX_PINNED) return 'full';
    writePins(me, kind, [...pinned, id]);
    return 'pinned';
  }, [me, kind, pinned]);

  /** Se olvidan los anclados que ya no están en la lista, para que no ocupen uno de los 3 sitios */
  const prune = useCallback((ids: string[]) => {
    if (!me) return;
    const keep = pinned.filter((id) => ids.includes(id));
    if (keep.length !== pinned.length) writePins(me, kind, keep);
  }, [me, kind, pinned]);

  /** Los anclados primero (en el orden en que se anclaron) y, detrás, `then` o el orden que ya traía la lista */
  const pinFirst = useCallback(<T,>(items: T[], idOf: (item: T) => string, then?: (a: T, b: T) => number) => {
    const place = (item: T) => (pinned.includes(idOf(item)) ? pinned.indexOf(idOf(item)) : pinned.length);
    return [...items].sort((a, b) => place(a) - place(b) || (then ? then(a, b) : 0));
  }, [pinned]);

  return { pinned, isPinned, toggle, prune, pinFirst };
}

/** Amigos anclados: primero ellos y, detrás, en línea y última conexión */
export function usePinnedFriends() {
  const { pinFirst, ...rest } = usePins('friends');
  const sortFriends = useCallback((friends: Player[]) => pinFirst(friends, (p) => p.id, byPresence), [pinFirst]);
  return { ...rest, sortFriends };
}

/** Conversaciones ancladas: primero ellas y, detrás, el orden de siempre (la más reciente arriba) */
export function usePinnedChats() {
  const { pinFirst, ...rest } = usePins('chats');
  const sortChats = useCallback(<T extends { partner: string }>(chats: T[]) => pinFirst(chats, (c) => c.partner), [pinFirst]);
  return { ...rest, sortChats };
}
