// Avisos del teléfono: se explica para qué sirven antes de que el sistema pida el permiso,
// y en Notificaciones hay una fila para activarlos o cambiarlos después. La primera vez sale desde Permissions.tsx.
import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';

import { showDialog } from './Dialog';
import { ActionRow } from './ui';
import { pushStatus, registerPush, type PushStatus } from '@/lib/notifications';
import { tr } from '@/lib/i18n';

const ASKED_KEY = 'push-explained';
let asking = false;

/**
 * Explica los avisos y, si el usuario acepta, pide el permiso del sistema. Una sola vez por teléfono
 * (con `force`, cuando lo pide el propio usuario desde el ajuste). Si ya se decidió, no hace nada.
 */
export async function offerPush(force = false) {
  if (asking || (!force && localStorage.getItem(ASKED_KEY))) return;
  if ((await pushStatus()) !== 'undetermined') return;
  asking = true;
  const ios = Platform.OS === 'ios';
  try {
    localStorage.setItem(ASKED_KEY, '1');
    const accepted = await showDialog({
      title: ios ? tr('Avisos del teléfono') : tr('¿Activar los avisos?'),
      message: tr('Te avisaremos de mensajes nuevos, solicitudes de amistad, invitaciones, Me gusta y cuándo se ponen a jugar tus amigos. No enviamos publicidad. Puedes cambiarlo cuando quieras en los Ajustes del teléfono.'),
      // en iOS, solo continuar: Apple rechaza (5.1.1) ofrecer «Activar» o «Ahora no» antes de su propia ventana, que ya deja decir que no
      confirmText: ios ? tr('Continuar') : tr('Activar avisos'),
      cancelText: ios ? undefined : tr('Ahora no'),
      icon: Bell,
    });
    if (accepted) await registerPush({ ask: true }).catch((e) => console.log('Push:', e.message));
  } finally {
    asking = false;
  }
}

export function PushSetting() {
  const [status, setStatus] = useState<PushStatus>('unavailable');
  const refresh = useCallback(() => void pushStatus().then(setStatus), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => subscription.remove();
  }, [refresh]);

  if (status === 'unavailable') return null;
  const subtitle = {
    granted: tr('Activados. Toca para cambiarlos en los Ajustes del teléfono.'),
    denied: tr('Desactivados. Toca para activarlos en los Ajustes del teléfono.'),
    undetermined: tr('Aún sin activar. Toca para activarlos.'),
  }[status];

  async function press() {
    if (status === 'undetermined') {
      await offerPush(true);
      refresh();
    } else {
      Linking.openSettings().catch(() => {});
    }
  }

  return (
    <View className="mx-5 mb-3">
      <ActionRow icon={Bell} title={tr('Avisos del teléfono')} subtitle={subtitle} onPress={press} />
    </View>
  );
}
