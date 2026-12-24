import { router } from 'expo-router';
import { KeyRound, Mail, MailCheck, RefreshCw, Send, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AuthScreen } from '@/components/AuthScreen';
import { CodeInput } from '@/components/CodeInput';
import { showDialog } from '@/components/Dialog';
import { Text } from '@/components/Text';
import { Button, ErrorNote, Field, PasswordField, TextLink } from '@/components/ui';
import { useCountdown } from '@/hooks/useCountdown';
import { AuthCodeError, friendlyError } from '@/lib/errors';
import { checkNewPassword } from '@/lib/password';
import { RESEND_WAIT, sendCode, verifyCode } from '@/lib/security';
import { tr } from '@/lib/i18n';

/** Recuperar la contraseña: 1) correo → 2) código recibido + contraseña nueva */
export default function Forgot() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const wait = useCountdown(resendAt);

  async function request() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(tr('Escribe un correo válido.'));
    setLoading(true);
    setError(null);
    try {
      await sendCode('reset', email.trim());
      setResendAt(Date.now() + RESEND_WAIT * 1000);
      setSent(true);
    } catch (e) {
      if (e instanceof AuthCodeError && e.retryAfter) setResendAt(Date.now() + e.retryAfter * 1000);
      setError(friendlyError(e));
    }
    setLoading(false);
  }

  async function save() {
    if (!/^\d{6}$/.test(code)) return setError(tr('Escribe el código de 6 dígitos.'));
    const problem = checkNewPassword(password, repeated);
    setError(problem);
    if (problem) return;
    setLoading(true);
    try {
      await verifyCode('reset', code, { email: email.trim(), password });
      router.replace('/login');
      showDialog({
        title: tr('Contraseña cambiada'),
        message: tr('Ya puedes entrar con la nueva. Se han cerrado las sesiones abiertas de tu cuenta.'),
        icon: ShieldCheck,
      });
    } catch (e) {
      setError(friendlyError(e));
      setLoading(false);
    }
  }

  return (
    <AuthScreen title={tr('Recupera tu cuenta')}>
      {sent ? (
        <>
          <View className="items-center gap-3 rounded-2xl bg-emerald-500/10 p-5">
            <MailCheck size={34} color="#34d399" />
            {/* No se confirma si el correo existe, para no revelar quién tiene cuenta */}
            <Text className="text-center text-base leading-6 text-slate-200">
              {tr('Si')} <Text className="font-bold text-white">{email.trim()}</Text>{' '}
              {tr('está registrado, te hemos enviado un código de 6 dígitos. Escríbelo aquí y elige tu contraseña nueva.')}
            </Text>
            <Text className="text-center text-xs text-slate-400">{tr('Caduca en 10 minutos. Revisa también el spam.')}</Text>
          </View>
          <CodeInput value={code} onChange={setCode} />
          <PasswordField icon={KeyRound} placeholder={tr('Nueva (mínimo 8)')} autoComplete="new-password"
            value={password} onChangeText={setPassword} />
          <PasswordField icon={KeyRound} placeholder={tr('Repite la nueva')} autoComplete="new-password"
            value={repeated} onChangeText={setRepeated} onSubmitEditing={save} />
        </>
      ) : (
        <>
          <Text className="text-center text-slate-400">{tr('Escribe tu correo y te enviaremos un código.')}</Text>
          <Field icon={Mail} placeholder={tr('Correo electrónico')} keyboardType="email-address" autoComplete="email"
            value={email} onChangeText={setEmail} onSubmitEditing={request} />
        </>
      )}
      <ErrorNote message={error} />
      {sent ? (
        <>
          <Button title={tr('Guardar contraseña')} icon={ShieldCheck} onPress={save} loading={loading} />
          <Button title={wait ? tr('Reenviar código ({n} s)', { n: wait }) : tr('Reenviar código')} icon={RefreshCw} variant="ghost"
            disabled={wait > 0} onPress={request} />
          <Button title={tr('Usar otro correo')} variant="ghost" onPress={() => { setSent(false); setCode(''); setError(null); }} />
        </>
      ) : (
        <Button title={tr('Enviar código')} icon={Send} onPress={request} loading={loading} />
      )}
      <TextLink href="/login">
        <Text className="font-bold text-cyan-300">{tr('Volver a iniciar sesión')}</Text>
      </TextLink>
    </AuthScreen>
  );
}
