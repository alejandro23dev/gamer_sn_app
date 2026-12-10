import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { useSync } from '@/hooks/useSync';
import { friendlyError } from '@/lib/errors';
import { countUnseen, getNotifications } from '@/lib/inbox';
import { countUnread, getOutbox, getRows, readCache, saveMessages } from '@/lib/local';
import { overlayFriendships } from '@/lib/overlay';
import { beat, goOffline } from '@/lib/presence';
import { pull, pullPresence } from '@/lib/pull';
import { checkSessionError } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';
import type { AppNotification, Friendship, Game, GpRule, KnownPlayer, Message, Presence } from '@/lib/types';

type AppDataValue = {
  games: Game[];
  gameById: Map<string, Game>;
  gpRules: GpRule[];
  friendships: Friendship[];
  /** amigos, solicitudes y contactos guardados en el teléfono */
  people: Map<string, KnownPlayer>;
  unread: number;
  /** las 25 últimas, de la más nueva a la más antigua */
  notifications: AppNotification[];
  /** notificaciones que aún no se han visto */
  unseen: number;
  /** false hasta que se completa la primera descarga */
  ready: boolean;
  syncError: string | null;
  refresh: () => Promise<void>;
};

const AppDataContext = createContext<AppDataValue | null>(null);

/** Datos globales (desde SQLite), presencia en línea y escucha en tiempo real */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const owner = userId ?? '';
  const online = useOnline();
  useSync(userId);
  const [syncError, setSyncError] = useState<string | null>(null);

  const games = useLocal(
    () => getRows<Game>(owner, 'game').sort((a, b) => a.title.localeCompare(b.title)),
    owner,
  );
  const saved = useLocal(() => getRows<KnownPlayer>(owner, 'player'), owner);
  const presence = useLocal(() => readCache<Presence>(owner, 'presence') ?? {}, owner);
  const gpRules = useLocal(() => readCache<GpRule[]>(owner, 'gp-rules') ?? [], owner);
  const unread = useLocal(() => countUnread(owner), owner);
  const notifications = useLocal(() => getNotifications(owner), owner);
  const unseen = useLocal(() => countUnseen(owner), owner);
  const ready = useLocal(() => readCache(owner, 'friendships') != null, owner);
  const friendships = useLocal(
    () => overlayFriendships(owner, readCache<Friendship[]>(owner, 'friendships') ?? [], getOutbox(owner)),
    owner,
  );

  const gameById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  // Sin conexión no se puede saber quién está en línea
  const people = useMemo(
    () => new Map(saved.map((p) => [p.id, {
      ...p,
      is_online: online && !!presence[p.id]?.is_online,
      current_game_id: (online && presence[p.id]?.current_game_id) || null,
      last_online_at: presence[p.id]?.last_online_at ?? null,
    }])),
    [saved, presence, online],
  );

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      await pull(userId);
      setSyncError(null);
    } catch (e) {
      checkSessionError(e); // otro dispositivo tomó la cuenta
      setSyncError(friendlyError(e));
    }
  }, [userId]);

  // Todo lo que necesita red. Se reactiva solo al recuperar la conexión.
  useEffect(() => {
    if (!userId || !online) return;
    // primero se suben las acciones pendientes y luego se descarga lo nuevo
    const catchUp = () => syncNow(userId).then(refresh);
    catchUp();

    // Presencia: un latido cada 30 s mientras la app está abierta
    let timers: ReturnType<typeof setInterval>[] = [];
    const stop = () => timers.forEach(clearInterval);
    const start = () => {
      // si el sistema la despierta en segundo plano, el jugador no está en línea
      if (AppState.currentState === 'background') return;
      beat();
      timers = [setInterval(beat, 30000), setInterval(() => pullPresence(userId), 20000)];
    };
    start();

    const appState = AppState.addEventListener('change', (state) => {
      stop();
      if (state === 'active') {
        start();
        catchUp();
      } else if (state === 'background') {
        goOffline();
      }
    });

    // Los mensajes nuevos y sus cambios se guardan según llegan
    const store = (row: object) => saveMessages(userId, [row as Message]);
    const channel = supabase
      .channel(`social-${userId}-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
        refresh();
        syncNow(userId); // los GP pueden haber cambiado
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `receiver_id=eq.${userId}` },
        ({ eventType, new: row }) => {
          if (eventType === 'DELETE') return;
          store(row);
          const from = (row as Message).sender_id;
          if (!getRows<KnownPlayer>(userId, 'player').some((p) => p.id === from)) refresh();
          // el mensaje ha llegado a este teléfono: el remitente verá "recibido"
          if (eventType === 'INSERT') supabase.rpc('mark_delivered').then(() => {});
        },
      )
      // estados (recibido, leído, editado) de los míos
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `sender_id=eq.${userId}` },
        ({ new: row }) => store(row),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refresh(); // lo que pasó mientras se conectaba
      });

    // En canal aparte: con un db.sql sin actualizar solo falla este, no el chat
    const inbox = supabase
      .channel(`inbox-${userId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        () => refresh(),
      )
      .subscribe();

    return () => {
      stop();
      appState.remove();
      supabase.removeChannel(channel);
      supabase.removeChannel(inbox);
    };
  }, [userId, online, refresh]);

  return (
    <AppDataContext.Provider
      value={{
        games, gameById, gpRules, friendships, people, unread, notifications, unseen, ready,
        syncError: online ? syncError : null,
        refresh,
      }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const value = useContext(AppDataContext);
  if (!value) throw new Error('useAppData requiere AppDataProvider');
  return value;
}
