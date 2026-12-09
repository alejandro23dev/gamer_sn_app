import { Link, router } from 'expo-router';
import { KeyRound, Mail, MailCheck, RefreshCw, Send, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { AuthScreen } from '@/components/AuthScreen';
import { showDialog } from '@/components/Dialog';
import { Button, ErrorNote, Field } from '@/components/ui';
import { useCountdown } from '@/hooks/useCountdown';
import { AuthCodeError, friendlyError } from '@/lib/errors';
import { tap } from '@/lib/haptics';
import { checkNewPassword } from '@/lib/password';
import { RESEND_WAIT, sendCode, verifyCode } from '@/lib/security';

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
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Escribe un correo válido.');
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
    if (!/^\d{6}$/.test(code)) return setError('Escribe el código de 6 dígitos.');
    const problem = checkNewPassword(password, repeated);
    setError(problem);
    if (problem) return;
    setLoading(true);
    try {
      await verifyCode('reset', code, { email: email.trim(), password });
      router.replace('/login');
      showDialog({
        title: 'Contraseña cambiada',
        message: 'Ya puedes entrar con la nueva. Se han cerrado las sesiones abiertas de tu cuenta.',
        icon: ShieldCheck,
      });
    } catch (e) {
      setError(friendlyError(e));
      setLoading(false);
    }
  }

  return (
    <AuthScreen title="Recupera tu cuenta">
      {sent ? (
        <>
          <View className="items-center gap-3 rounded-2xl bg-emerald-500/10 p-5">
            <MailCheck size={34} color="#34d399" />
            {/* No se confirma si el correo existe, para no revelar quién tiene cuenta */}
            <Text className="text-center text-base leading-6 text-slate-200">
              Si <Text className="font-bold text-white">{email.trim()}</Text> está registrado, te hemos enviado un código
              de 6 dígitos. Escríbelo aquí y elige tu contraseña nueva.
            </Text>
            <Text className="text-center text-xs text-slate-400">Caduca en 10 minutos. Revisa también el spam.</Text>
          </View>
          <Field icon={ShieldCheck} placeholder="Código de 6 dígitos" keyboardType="number-pad" maxLength={6}
            autoComplete="one-time-code" textContentType="oneTimeCode" value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, ''))} />
          <Field icon={KeyRound} placeholder="Nueva (mínimo 8)" secureTextEntry autoComplete="new-password"
            value={password} onChangeText={setPassword} />
          <Field icon={KeyRound} placeholder="Repite la nueva" secureTextEntry autoComplete="new-password"
            value={repeated} onChangeText={setRepeated} onSubmitEditing={save} />
        </>
      ) : (
        <>
          <Text className="text-center text-slate-400">Escribe tu correo y te enviaremos un código.</Text>
          <Field icon={Mail} placeholder="Correo electrónico" keyboardType="email-address" autoComplete="email"
            value={email} onChangeText={setEmail} onSubmitEditing={request} />
        </>
      )}
      <ErrorNote message={error} />
      {sent ? (
        <>
          <Button title="Guardar contraseña" icon={ShieldCheck} onPress={save} loading={loading} />
          <Button title={wait ? `Reenviar código (${wait} s)` : 'Reenviar código'} icon={RefreshCw} variant="ghost"
            disabled={wait > 0} onPress={request} />
          <Button title="Usar otro correo" variant="ghost" onPress={() => { setSent(false); setCode(''); setError(null); }} />
        </>
      ) : (
        <Button title="Enviar código" icon={Send} onPress={request} loading={loading} />
      )}
      <Link href="/login" className="py-3 text-center" onPress={tap}>
        <Text className="font-bold text-cyan-300">Volver a iniciar sesión</Text>
      </Link>
    </AuthScreen>
  );
}
