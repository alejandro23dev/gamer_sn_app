// Pantalla del código de acceso. Sirve para verificar el correo tras registrarse y para el
// segundo paso del inicio de sesión. El paso se guarda en el teléfono (ver authStep.ts), así que
// al reabrir la app el jugador vuelve aquí hasta que lo complete o lo abandone.
import { MailCheck, RefreshCw, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AuthScreen } from '@/components/AuthScreen';
import { CodeInput } from '@/components/CodeInput';
import { showDialog } from '@/components/Dialog';
import { Text } from '@/components/Text';
import { Button, ErrorNote } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useCountdown } from '@/hooks/useCountdown';
import { takeCredentials } from '@/lib/authStep';
import { AuthCodeError, friendlyError } from '@/lib/errors';
import { RESEND_WAIT, sendCode, verifyCode } from '@/lib/security';
import { tr } from '@/lib/i18n';

export default function Verify() {
  const { step, setStep, signIn, cancelStep } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const wait = useCountdown(step?.resendAt);

  if (!step) return null;
  const twoFactor = step.kind === 'two_factor';

  async function submit() {
    if (!step) return;
    if (!/^\d{6}$/.test(code)) return setError(tr('Escribe el código de 6 dígitos.'));
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (twoFactor) {
        await verifyCode('login', code);
        setStep(null); // la sesión ya es la activa: la app se abre
        return;
      }
      await verifyCode('verify', code, { email: step.email });
      // Si acaba de registrarse (o de intentar entrar), entra solo; si cerró la app, vuelve a escribir la contraseña
      const saved = takeCredentials(step.email);
      if (saved) {
        await signIn(saved.email, saved.password).catch((e) =>
          showDialog({ title: tr('Correo verificado'), message: tr('{error} Inicia sesión para continuar.', { error: friendlyError(e) }) }));
      } else {
        showDialog({ title: tr('Correo verificado'), message: tr('Ya puedes iniciar sesión.'), icon: ShieldCheck });
      }
      setStep(null);
    } catch (e) {
      setError(friendlyError(e));
      setLoading(false);
    }
  }

  async function resend() {
    if (!step) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      if (twoFactor) await sendCode('login');
      else await sendCode('verify', step.email);
      setStep({ ...step, resendAt: Date.now() + RESEND_WAIT * 1000 });
      setCode('');
      setNotice(tr('Te hemos enviado un código nuevo.'));
    } catch (e) {
      if (e instanceof AuthCodeError && e.retryAfter) setStep({ ...step, resendAt: Date.now() + e.retryAfter * 1000 });
      setError(friendlyError(e));
    }
    setResending(false);
  }

  return (
    <AuthScreen title={twoFactor ? tr('Verificación en dos pasos') : tr('Verifica tu correo')}>
      <View className="items-center gap-3 rounded-2xl bg-cyan-500/10 p-5">
        <MailCheck size={34} color="#22d3ee" />
        <Text className="text-center text-base leading-6 text-slate-200">
          {twoFactor ? tr('Hemos enviado un código de acceso a ') : tr('Hemos enviado un código de 6 dígitos a ')}
          <Text className="font-bold text-white">{step.email}</Text>.
        </Text>
        <Text className="text-center text-xs text-slate-400">{tr('Caduca en 10 minutos. Revisa también el spam.')}</Text>
      </View>

      <CodeInput value={code} onChange={setCode} onSubmit={submit} />
      <ErrorNote message={error} />
      {notice && <Text className="text-center text-emerald-300">{notice}</Text>}
      <Button title={tr('Verificar')} icon={ShieldCheck} onPress={submit} loading={loading} />
      <Button title={wait ? tr('Reenviar código ({n} s)', { n: wait }) : tr('Reenviar código')} icon={RefreshCw} variant="ghost"
        disabled={wait > 0} loading={resending} onPress={resend} />
      <Button title={twoFactor ? tr('Cancelar') : tr('Usar otro correo')} variant="ghost" onPress={cancelStep} />
    </AuthScreen>
  );
}
