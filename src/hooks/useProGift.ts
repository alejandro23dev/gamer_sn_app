// Cuando el administrador regala PRO con la app abierta: se actualiza la cuenta al momento (ventajas, pestañas sin
// candado, sin anuncios) y sale una ventana con la fecha hasta la que dura. Fuera de la app llega como push, y la
// ventana sale al volver a abrirla.
import { router } from 'expo-router';
import { Headphones } from 'lucide-react-native';
import { useEffect, useRef } from 'react';

import { showDialog } from '@/components/Dialog';
import { useAuth } from '@/context/Auth';
import { locale, tr } from '@/lib/i18n';
import { readCache } from '@/lib/local';
import { onProGift } from '@/lib/proGift';
import { pull } from '@/lib/pull';
import type { Player } from '@/lib/types';

export function useProGift() {
  const { session, refreshProfile } = useAuth();
  const userId = session?.user.id;
  const open = useRef(false);

  useEffect(() => {
    if (!userId) return;
    const show = async () => {
      if (open.current) return; // dos regalos seguidos: basta una ventana
      open.current = true;
      await refreshProfile().catch(() => {});
      const until = readCache<Player>(userId, 'profile')?.pro_until;
      const date = until
        ? new Date(until).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
        : null;
      const see = await showDialog({
        title: tr('¡Te han regalado PRO Player!'),
        message: date
          ? tr('El desarrollador de Players te regala PRO Player hasta el {date}. Ya tienes todas sus ventajas.', { date })
          : tr('El desarrollador de Players te ha regalado PRO Player. Ya tienes todas sus ventajas.'),
        confirmText: tr('Ver mis ventajas'),
        cancelText: tr('Cerrar'),
        icon: Headphones,
      });
      open.current = false;
      if (see) router.navigate({ pathname: '/profile', params: { tab: 'Suscripción' } });
    };
    return onProGift({ show, check: () => void pull(userId).catch(() => {}) });
  }, [userId, refreshProfile]);
}
