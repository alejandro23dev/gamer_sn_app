import { Lock, LogIn, Mail } from 'lucide-react-native';
import { useState } from 'react';

import { AuthScreen } from '@/components/AuthScreen';
import { Text } from '@/components/Text';
import { Button, ErrorNote, Field, PasswordField, TextLink } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { rememberCredentials } from '@/lib/authStep';
import { friendlyError } from '@/lib/errors';
import { requestEmailCode } from '@/lib/security';
import { tr } from '@/lib/i18n';

export default function Login() {
  const { signIn, setStep } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return setError(tr('Escribe tu correo y contraseña.'));
    setLoading(true);
    setError(null);
    const address = email.trim();
    try {
      await signIn(address, password);
    } catch (e) {
      if ((e as { code?: string }).code === 'email_not_confirmed') {
        // Cuenta sin verificar: se manda un código y se pasa a su pantalla (queda guardada)
        rememberCredentials(address, password);
        const step = { kind: 'verify_email' as const, email: address.toLowerCase() };
        setStep(step);
        setStep({ ...step, resendAt: await requestEmailCode(step.email) });
        return;
      }
      setError(friendlyError(e));
    }
    setLoading(false);
  }

  return (
    <AuthScreen title={tr('Inicia sesión')}>
      <Field icon={Mail} placeholder={tr('Correo electrónico')} keyboardType="email-address"
        autoComplete="email" value={email} onChangeText={setEmail} />
      <PasswordField icon={Lock} placeholder={tr('Contraseña')} autoComplete="current-password"
        value={password} onChangeText={setPassword} onSubmitEditing={submit} />
      <TextLink href="/forgot">
        <Text className="text-sm font-bold text-cyan-300">{tr('¿Olvidaste tu contraseña?')}</Text>
      </TextLink>
      <ErrorNote message={error} />
      <Button title={tr('Entrar')} icon={LogIn} onPress={submit} loading={loading} />
      <TextLink href="/register">
        <Text className="text-slate-400">{tr('¿Nuevo jugador?')} <Text className="font-bold text-cyan-300">{tr('Crea tu cuenta')}</Text></Text>
      </TextLink>
    </AuthScreen>
  );
}
