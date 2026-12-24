import { useCallback } from 'react';

import { useCached } from './useCached';
import { useOnline } from './useNetwork';
import { useAuth } from '@/context/Auth';
import { unwrap } from '@/lib/api';
import { supabase } from '@/lib/supabase';

const EVERY = 30000;

/**
 * Quién está en línea de una lista de jugadores que pueden no ser amigos (autores de publicaciones, invitados a un
 * evento...): la copia local solo sabe de los amigos. `key` es la pantalla que lo pide. Tú sales siempre en línea.
 */
export function useOnlinePlayers(key: string, ids: string[]) {
  const me = useAuth().session?.user.id;
  const online = useOnline();
  const wanted = [...new Set(ids)].filter((id) => id !== me).sort();
  const { data } = useCached(
    `online:${key}`,
    async () => (unwrap(
      await supabase.from('player_status').select('id').eq('is_online', true).in('id', wanted),
    ) as { id: string }[]).map((p) => p.id).sort(),
    { deps: wanted.join(','), every: EVERY, enabled: wanted.length > 0 },
  );
  // sin conexión no se puede saber quién lo está
  return useCallback((id: string) => online && (id === me || !!data?.includes(id)), [online, me, data]);
}
