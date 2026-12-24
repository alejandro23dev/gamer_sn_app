// Estados de un mensaje propio (como "Info" en WhatsApp) y sus acciones
import { Check, CheckCheck, Clock, Pencil, Trash2, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Sheet } from './Sheet';
import { Text } from './Text';
import { Button } from './ui';
import type { Bubble } from '@/lib/overlay';
import { clock } from '@/lib/dates';
import { locale, tr } from '@/lib/i18n';
import { localizeContent } from '@/lib/serverText';

export const TICK = { sent: '#a5b4fc', read: '#67e8f9' };

/** Reloj = pendiente · ✓ enviado · ✓✓ recibido · ✓✓ de color = leído */
export function Ticks({ message, size = 14 }: { message: Bubble; size?: number }) {
  if (message.pending) return <Clock size={size - 3} color={TICK.sent} />;
  const Icon = message.deliveredAt || message.readAt ? CheckCheck : Check;
  return <Icon size={size} color={message.readAt ? TICK.read : TICK.sent} />;
}

function when(value: string | number) {
  const date = new Date(value);
  const time = clock(value);
  return date.toDateString() === new Date().toDateString()
    ? tr('Hoy, {time}', { time })
    : `${date.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}, ${time}`;
}

function Row({ icon: Icon, color, label, value }: { icon: LucideIcon; color: string; label: string; value: string }) {
  return (
    <View className="flex-row items-center gap-3 py-3">
      <Icon size={20} color={color} />
      <Text className="flex-1 text-base font-bold text-white">{label}</Text>
      <Text className="text-sm text-slate-400">{value}</Text>
    </View>
  );
}

export function MessageSheet({ message, editable, canEdit = true, group, onEdit, onDelete, onClose }: {
  message: Bubble | null;
  /** dentro de la primera hora */
  editable: boolean;
  /** false: solo se puede eliminar (sala suspendida) */
  canEdit?: boolean;
  /** chat de sala: lo ven todos sus miembros */
  group?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    setConfirming(false);
    onClose();
  };

  return (
    <Sheet visible={!!message} title={confirming ? tr('¿Eliminar mensaje?') : tr('Info del mensaje')} onClose={close}>
      {message && (
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8, gap: 12 }}>
          <View className="max-w-[85%] self-end rounded-3xl rounded-br-md bg-indigo-500 px-4 py-2.5">
            <Text className={`text-base ${message.deleted ? 'italic text-indigo-200' : 'text-white'}`} numberOfLines={4}>
              {message.deleted ? tr('Eliminaste este mensaje') : localizeContent(message.content)}
            </Text>
          </View>

          {confirming ? (
            <>
              <Text className="text-base text-slate-300">
                {group
                  ? tr('Se eliminará para todos. En el chat quedará indicado que borraste un mensaje.')
                  : tr('Se eliminará para los dos. En el chat quedará indicado que borraste un mensaje.')}
              </Text>
              <Button title={tr('Eliminar')} icon={Trash2} variant="danger"
                onPress={() => { setConfirming(false); onDelete(); }} />
              <Button title={tr('Cancelar')} variant="ghost" onPress={() => setConfirming(false)} />
            </>
          ) : (
            <>
              <View className="rounded-2xl bg-white/5 px-4">
                <Row icon={CheckCheck} color={TICK.read} label={tr('Leído')}
                  value={message.counts ? tr('{n} de {total}', { n: message.counts.read, total: message.counts.total })
                    : message.readAt ? when(message.readAt) : tr('Aún no')} />
                <Row icon={CheckCheck} color={TICK.sent} label={tr('Recibido')}
                  value={message.counts ? tr('{n} de {total}', { n: message.counts.delivered, total: message.counts.total })
                    : message.deliveredAt ? when(message.deliveredAt) : tr('Aún no')} />
                <Row icon={message.pending ? Clock : Check} color={TICK.sent} label={tr('Enviado')}
                  value={message.pending ? tr('Esperando conexión') : when(message.at)} />
              </View>
              {!message.deleted && editable && (
                <>
                  {canEdit && <Button title={tr('Editar')} icon={Pencil} variant="ghost" onPress={onEdit} />}
                  <Button title={tr('Eliminar')} icon={Trash2} variant="danger" onPress={() => setConfirming(true)} />
                </>
              )}
              {!message.deleted && !editable && (
                <Text className="text-center text-xs text-slate-500">
                  {tr('Pasada una hora ya no se puede editar ni eliminar.')}
                </Text>
              )}
            </>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}
