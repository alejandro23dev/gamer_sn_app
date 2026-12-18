// Reportar y bloquear a un jugador (desde su perfil)
import { router } from 'expo-router';
import { Ban, Flag } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { showDialog } from './Dialog';
import { ReportSheet } from './ReportSheet';
import { Button, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { REPORT_REASONS, blockUser, reportUser } from '@/lib/moderation';
import type { Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

/**
 * Reportar y bloquear. Por defecto, dos botones (perfil del jugador); con `compact`, un icono
 * pequeño para la cabecera del chat que abre el mismo panel con las dos opciones.
 */
export function SafetyActions({ player, compact }: { player: Player; compact?: boolean }) {
  const { session } = useAuth();
  const { refresh } = useAppData();
  const me = session!.user.id;
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  async function block() {
    setBusy(true);
    try {
      await blockUser(me, player);
      // su perfil y su chat ya no están disponibles: se vuelve al inicio
      if (router.canDismiss()) router.dismissAll();
      else router.replace('/');
      refresh();
    } catch (e) {
      showDialog({ title: tr('No se pudo bloquear'), message: friendlyError(e), danger: true });
      setBusy(false);
    }
  }

  async function confirmBlock() {
    const accepted = await showDialog({
      title: tr('¿Bloquear a {name}?', { name: player.alias }),
      message: tr('No podrá escribirte, enviarte solicitudes ni verte, dejaréis de ser amigos y el chat desaparecerá. ')
        + tr('Puedes desbloquearlo en Perfil > Seguridad.'),
      confirmText: tr('Bloquear'),
      cancelText: tr('Cancelar'),
      danger: true,
      icon: Ban,
    });
    if (accepted) await block();
  }

  async function reported() {
    const accepted = await showDialog({
      title: tr('Reporte enviado'),
      message: tr('Lo revisaremos. ¿Quieres además bloquear a {name}?', { name: player.alias }),
      confirmText: tr('Bloquear'),
      cancelText: tr('Ahora no'),
      icon: Flag,
    });
    if (accepted) await block();
  }

  // el diálogo de confirmar el bloqueo no puede abrirse encima del panel: primero se cierra
  const blockFromSheet = () => {
    setReporting(false);
    return confirmBlock();
  };

  return (
    <View className={compact ? undefined : 'flex-row gap-2.5'}>
      {compact ? (
        <Pressy label={tr('Reportar o bloquear')} onPress={() => setReporting(true)}
          className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
          <Flag size={18} color="#fff" />
        </Pressy>
      ) : (
        <>
          <View className="flex-1">
            <Button title={tr('Reportar')} icon={Flag} variant="ghost" disabled={busy} onPress={() => setReporting(true)} />
          </View>
          <View className="flex-1">
            <Button title={tr('Bloquear')} icon={Ban} variant="danger" loading={busy} onPress={confirmBlock} />
          </View>
        </>
      )}

      {reporting && (
        <ReportSheet title={tr('Reportar a {name}', { name: player.alias })} reasons={REPORT_REASONS}
          hint={tr('Se enviará junto con los últimos mensajes de vuestro chat para poder revisarlo. No se le avisa.')}
          send={(reason, details) => reportUser(player.id, reason, details)}
          onClose={() => setReporting(false)} onSent={reported}>
          {compact && <Button title={tr('Bloquear a {name}', { name: player.alias })} icon={Ban} variant="danger" onPress={blockFromSheet} />}
        </ReportSheet>
      )}
    </View>
  );
}
