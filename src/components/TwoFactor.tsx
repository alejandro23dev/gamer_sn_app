// Verificación en dos pasos (Ajustes > Seguridad). Con ella, además de la contraseña,
// cada inicio de sesión pide un código que llega por correo.
import { RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';

import { CodeInput } from './CodeInput';
import { showDialog } from './Dialog';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Button, ErrorNote } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useCountdown } from '@/hooks/useCountdown';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { AuthCodeError, OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { tap } from '@/lib/haptics';
import { readCache, writeCache } from '@/lib/local';
import { RESEND_WAIT, sendCode, verifyCode } from '@/lib/security';
import { supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';

export function TwoFactor({ email }: { email: string }) {
  const online = useOnline();
  const { refresh } = useAppData();
  const me = useAuth().session!.user.id;
  // Guardado en el teléfono: llega con la sincronización y no hace falta preguntar cada vez
  const enabled = useLocal(() => readCache<boolean>(me, 'two-factor'), me);
  const setEnabled = (value: boolean) => {
    writeCache(me, 'two-factor', value);
    refresh(); // por si había una descarga en camino con el valor anterior
  };
  /** lo que se quiere hacer; mientras tenga valor, el panel del código está abierto */
  const [target, setTarget] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const wait = useCountdown(resendAt);
  const [checkError, setCheckError] = useState<string | null>(null);

  // Si todavía no está guardado (la sincronización no lo ha traído), se pregunta
  useEffect(() => {
    if (!online || enabled !== null) return;
    supabase.rpc('security_status').then(({ data, error }) => {
      if (error) setCheckError(friendlyError(error));
      else if (data) writeCache(me, 'two-factor', !!(data as { two_factor: boolean }).two_factor);
    });
  }, [online, enabled, me]);

  // por qué no se puede tocar el interruptor
  const blockedBy = !online
    ? tr('Necesitas conexión para cambiarlo.')
    : enabled === null ? (checkError ?? tr('Comprobando el estado…')) : null;

  const purpose = (next: boolean) => (next ? 'enable_2fa' : 'disable_2fa');

  /** Envía el código y abre el panel donde se escribe */
  async function begin(next: boolean) {
    if (!online) {
      showDialog({ title: tr('Sin conexión'), message: OFFLINE_ERROR });
      return;
    }
    tap();
    setBusy(true);
    try {
      await sendCode(purpose(next));
      setCode('');
      setError(null);
      setResendAt(Date.now() + RESEND_WAIT * 1000);
      setTarget(next);
    } catch (e) {
      // lo guardado se había quedado atrás: el servidor dice cómo está
      if (e instanceof AuthCodeError && (e.code === 'already_enabled' || e.code === 'not_enabled')) {
        setEnabled(e.code === 'already_enabled');
      }
      showDialog({ title: tr('No se pudo enviar el código'), message: friendlyError(e), danger: true });
    }
    setBusy(false);
  }

  async function resend() {
    if (target === null) return;
    setBusy(true);
    setError(null);
    try {
      await sendCode(purpose(target));
      setResendAt(Date.now() + RESEND_WAIT * 1000);
    } catch (e) {
      if (e instanceof AuthCodeError && e.retryAfter) setResendAt(Date.now() + e.retryAfter * 1000);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  async function confirm() {
    if (target === null) return;
    if (!/^\d{6}$/.test(code)) return setError(tr('Escribe el código de 6 dígitos.'));
    setBusy(true);
    setError(null);
    try {
      await verifyCode(purpose(target), code);
      setEnabled(target);
      setTarget(null);
      showDialog({
        title: target ? tr('Verificación activada') : tr('Verificación desactivada'),
        message: target
          ? tr('Desde ahora, al iniciar sesión te pediremos un código que enviaremos a tu correo.')
          : tr('Ya no te pediremos un código al iniciar sesión.'),
        icon: target ? ShieldCheck : ShieldOff,
      });
    } catch (e) {
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  return (
    <View className="gap-2 px-5">
      <View className="flex-row items-center gap-3 rounded-2xl bg-white/5 p-4">
        {enabled ? <ShieldCheck size={22} color="#34d399" /> : <ShieldOff size={22} color="#64748b" />}
        <View className="flex-1">
          <Text className="text-base font-bold text-white">{tr('Verificación en dos pasos')}</Text>
          <Text className="text-xs leading-4 text-slate-400">
            {enabled
              ? tr('Al iniciar sesión te pedimos, además, un código que enviamos a tu correo.')
              : tr('Añade un código por correo al iniciar sesión para proteger tu cuenta.')}
          </Text>
        </View>
        <Switch accessibilityLabel={tr('Verificación en dos pasos')} value={!!enabled}
          disabled={enabled === null || busy || !online}
          trackColor={{ true: '#0891b2', false: '#334155' }} thumbColor="#fff"
          onValueChange={begin} />
      </View>
      {blockedBy && <Text className="px-1 text-xs leading-4 text-slate-500">{blockedBy}</Text>}

      <Sheet visible={target !== null} onClose={() => setTarget(null)}
        title={target ? tr('Activar verificación') : tr('Desactivar verificación')}>
        <View className="gap-3 px-5 pb-2">
          <Text className="text-base leading-6 text-slate-300">
            {tr('Hemos enviado un código de 6 dígitos a')} <Text className="font-bold text-white">{email}</Text>.
            {tr(target ? 'Escríbelo para activar la verificación en dos pasos.' : 'Escríbelo para desactivar la verificación en dos pasos.')}
          </Text>
          <CodeInput value={code} onChange={setCode} onSubmit={confirm} />
          <ErrorNote message={error} />
          <Button title={tr('Confirmar')} icon={ShieldCheck} onPress={confirm} loading={busy} />
          <Button title={wait ? tr('Reenviar código ({n} s)', { n: wait }) : tr('Reenviar código')} icon={RefreshCw} variant="ghost"
            disabled={wait > 0 || busy} onPress={resend} />
        </View>
      </Sheet>
    </View>
  );
}
