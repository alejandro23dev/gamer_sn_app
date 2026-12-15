// Reportar y bloquear a un jugador (desde su perfil)
import { router } from 'expo-router';
import { Ban, Check, Flag, Send } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { showDialog } from './Dialog';
import { Sheet } from './Sheet';
import { Button, ErrorNote, Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { REPORT_REASONS, blockUser, reportUser, type ReportReason } from '@/lib/moderation';
import { colors } from '@/lib/theme';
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
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'block' | 'report' | null>(null);

  async function block() {
    setBusy('block');
    try {
      await blockUser(me, player);
      // su perfil y su chat ya no están disponibles: se vuelve al inicio
      if (router.canDismiss()) router.dismissAll();
      else router.replace('/');
      refresh();
    } catch (e) {
      showDialog({ title: tr('No se pudo bloquear'), message: friendlyError(e), danger: true });
      setBusy(null);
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

  function openReport() {
    setReason(null);
    setDetails('');
    setError(null);
    setReporting(true);
  }

  async function sendReport() {
    if (!reason) return setError(tr('Elige un motivo.'));
    setBusy('report');
    setError(null);
    try {
      const result = await reportUser(player.id, reason, details.trim());
      if (result === 'rate_limited') {
        setError(tr('Has enviado muchos reportes. Inténtalo de nuevo más tarde.'));
      } else {
        setReporting(false);
        const accepted = await showDialog({
          title: tr('Reporte enviado'),
          message: tr('Lo revisaremos. ¿Quieres además bloquear a {name}?', { name: player.alias }),
          confirmText: tr('Bloquear'),
          cancelText: tr('Ahora no'),
          icon: Flag,
        });
        if (accepted) return await block();
      }
    } catch (e) {
      setError(friendlyError(e));
    }
    setBusy(null);
  }

  // el diálogo de confirmar el bloqueo no puede abrirse encima del panel: primero se cierra
  const blockFromSheet = () => {
    setReporting(false);
    return confirmBlock();
  };

  return (
    <View className={compact ? undefined : 'flex-row gap-2.5'}>
      {compact ? (
        <Pressy label={tr('Reportar o bloquear')} onPress={openReport}
          className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
          <Flag size={18} color="#fff" />
        </Pressy>
      ) : (
        <>
          <View className="flex-1">
            <Button title={tr('Reportar')} icon={Flag} variant="ghost" disabled={!!busy} onPress={openReport} />
          </View>
          <View className="flex-1">
            <Button title={tr('Bloquear')} icon={Ban} variant="danger" loading={busy === 'block'} onPress={confirmBlock} />
          </View>
        </>
      )}

      <Sheet visible={reporting} title={tr('Reportar a {name}', { name: player.alias })} onClose={() => setReporting(false)}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
          {REPORT_REASONS.map((r) => (
            <Pressy key={r.code} label={r.name} onPress={() => setReason(r.code)}>
              <View className={`flex-row items-center gap-3 rounded-2xl px-4 py-3 ${reason === r.code ? 'bg-indigo-500/30' : 'bg-white/5'}`}>
                <Text className="flex-1 text-base text-white">{r.name}</Text>
                {reason === r.code && <Check size={18} color="#22d3ee" />}
              </View>
            </Pressy>
          ))}
          <TextInput
            className="rounded-2xl border border-white/10 bg-white/5 px-4"
            style={{ minHeight: 80, color: '#fff', fontSize: 16, paddingTop: 12, paddingBottom: 12, textAlignVertical: 'top' }}
            placeholder={tr('Cuéntanos qué ha pasado (opcional)')} placeholderTextColor={colors.muted}
            value={details} onChangeText={setDetails} multiline maxLength={500} />
          <Text className="text-xs leading-4 text-slate-500">
            {tr('Se enviará junto con los últimos mensajes de vuestro chat para poder revisarlo. No se le avisa.')}
          </Text>
          <ErrorNote message={error} />
          <Button title={tr('Enviar reporte')} icon={Send} loading={busy === 'report'} onPress={sendReport} />
          {compact && <Button title={tr('Bloquear a {name}', { name: player.alias })} icon={Ban} variant="danger" onPress={blockFromSheet} />}
        </ScrollView>
      </Sheet>
    </View>
  );
}
