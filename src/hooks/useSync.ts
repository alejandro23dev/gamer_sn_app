import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useOnline } from './useNetwork';
import { showDialog } from '@/components/Dialog';
import { countPending } from '@/lib/local';
import { setNoticeHandler, syncNow } from '@/lib/sync';
import { tr } from '@/lib/i18n';

/**
 * Sincroniza la base local con Supabase al entrar, al recuperar la conexión,
 * al volver a la app y, si queda algo por subir, cada 30 s.
 */
export function useSync(userId: string | undefined) {
  const online = useOnline();

  useEffect(() => {
    setNoticeHandler((message) => void showDialog({ title: tr('Aviso'), message }));
  }, []);

  useEffect(() => {
    if (!userId || !online) return;
    syncNow(userId);
    const timer = setInterval(() => {
      if (countPending(userId)) syncNow(userId);
    }, 30000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncNow(userId);
    });
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, [userId, online]);
}
