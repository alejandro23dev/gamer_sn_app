// Panel de reporte: motivo y detalles. Lo usan el reporte de jugadores y el de salas, que van por separado
import { Check, Send } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { Sheet } from './Sheet';
import { Text, TextInput } from './Text';
import { Button, ErrorNote, Pressy } from './ui';
import { friendlyError } from '@/lib/errors';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

type Props<Reason extends string> = {
  title: string;
  reasons: readonly { code: Reason; name: string }[];
  /** qué se manda junto al reporte */
  hint: string;
  send: (reason: Reason, details: string) => Promise<'ok' | 'rate_limited'>;
  onClose: () => void;
  /** ya enviado y con el panel cerrado */
  onSent: () => void;
  /** botones debajo del de enviar */
  children?: ReactNode;
};

/** Se monta al abrirlo (así empieza vacío) */
export function ReportSheet<Reason extends string>({ title, reasons, hint, send, onClose, onSent, children }: Props<Reason>) {
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!reason) return setError(tr('Elige un motivo.'));
    setBusy(true);
    setError(null);
    try {
      if ((await send(reason, details.trim())) === 'rate_limited') {
        setError(tr('Has enviado muchos reportes. Inténtalo de nuevo más tarde.'));
      } else {
        onClose();
        return onSent();
      }
    } catch (e) {
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  return (
    <Sheet visible title={title} onClose={onClose}>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
        {reasons.map((r) => (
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
        <Text className="text-xs leading-4 text-slate-500">{hint}</Text>
        <ErrorNote message={error} />
        <Button title={tr('Enviar reporte')} icon={Send} loading={busy} onPress={submit} />
        {children}
      </ScrollView>
    </Sheet>
  );
}
