import { Link } from 'expo-router';
import { Lock, LogIn, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { Text } from 'react-native';

import { AuthScreen } from '@/components/AuthScreen';
import { Button, ErrorNote, Field } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { rememberCredentials } from '@/lib/authStep';
import { friendlyError } from '@/lib/errors';
import { tap } from '@/lib/haptics';
import { requestEmailCode } from '@/lib/security';

export default function Login() {
  const { signIn, setStep } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return setError('Escribe tu correo y contraseña.');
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
    <AuthScreen title="Inicia sesión">
      <Field icon={Mail} placeholder="Correo electrónico" keyboardType="email-address"
        autoComplete="email" value={email} onChangeText={setEmail} />
      <Field icon={Lock} placeholder="Contraseña" secureTextEntry autoComplete="current-password"
        value={password} onChangeText={setPassword} onSubmitEditing={submit} />
      <Link href="/forgot" className="self-end px-1 py-1" onPress={tap}>
        <Text className="text-sm font-bold text-cyan-300">¿Olvidaste tu contraseña?</Text>
      </Link>
      <ErrorNote message={error} />
      <Button title="Entrar" icon={LogIn} onPress={submit} loading={loading} />
      <Link href="/register" className="py-3 text-center" onPress={tap}>
        <Text className="text-slate-400">¿Nuevo jugador? <Text className="font-bold text-cyan-300">Crea tu cuenta</Text></Text>
      </Link>
    </AuthScreen>
  );
}
