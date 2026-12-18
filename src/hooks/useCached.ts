import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useLocal } from './useLocal';
import { useOnline } from './useNetwork';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { readCache, writeCache } from '@/lib/local';

/**
 * Muestra al instante lo guardado en SQLite y lo actualiza desde el servidor
 * al enfocar la pantalla y cada `every` ms. Sin conexión no hace peticiones.
 * Solo para lo que cambia a cada momento (salas, jugadores...): amigos y chats van en pull.ts.
 */
export function useCached<T>(
  key: string,
  load: () => Promise<T>,
  { deps = '', every = 20000, enabled = true }: { deps?: string; every?: number; enabled?: boolean } = {},
) {
  const { session } = useAuth();
  const owner = session?.user.id ?? '';
  const online = useOnline();
  const data = useLocal(() => readCache<T>(owner, key), `${owner}|${key}`);
  const [error, setError] = useState<string | null>(null);
  const loader = useRef(load);
  const latest = useRef(0);

  useEffect(() => {
    loader.current = load;
  });

  const reload = useCallback(async () => {
    if (!online || !owner || !enabled) return;
    const ticket = ++latest.current;
    try {
      const result = await loader.current();
      if (ticket !== latest.current) return; // llegó una petición más nueva
      writeCache(owner, key, result);
      setError(null);
    } catch (e) {
      if (ticket === latest.current) setError(friendlyError(e));
    }
  }, [online, owner, key, enabled]);

  useFocusEffect(
    useCallback(() => {
      reload();
      const timer = setInterval(reload, every);
      return () => clearInterval(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reload, every, deps]),
  );

  return { data, error: online ? error : null, reload };
}
