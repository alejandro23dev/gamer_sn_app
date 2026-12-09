import { useMemo, useSyncExternalStore } from 'react';

import { getVersion, subscribe } from '@/lib/local';

/** Lee de SQLite y vuelve a leer cuando la base local cambia */
export function useLocal<T>(read: () => T, key: string): T {
  const version = useSyncExternalStore(subscribe, getVersion, getVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(), [version, key]);
}
