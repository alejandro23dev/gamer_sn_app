import { KeyRound, Lock, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { showDialog } from './Dialog';
import { Button, ErrorNote, Field } from './ui';
import { useOnline } from '@/hooks/useNetwork';
import { friendlyError } from '@/lib/errors';
import { changePassword, checkNewPassword } from '@/lib/password';
import { tr } from '@/lib/i18n';

export function ChangePassword({ email }: { email: string }) {
  const online = useOnline();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const problem = !online
      ? tr('Necesita conexión para cambiar la contraseña.')
      : !current
        ? tr('Escribe tu contraseña actual.')
        : checkNewPassword(next, repeated);
    setError(problem);
    if (problem) return;

    setLoading(true);
    const failure = await changePassword(email, current, next).catch(friendlyError);
    setLoading(false);
    setError(failure);
    if (failure) return;
    setCurrent('');
    setNext('');
    setRepeated('');
    showDialog({
      title: tr('Contraseña cambiada'),
      message: tr('Usa la nueva la próxima vez que inicies sesión.'),
      icon: ShieldCheck,
    });
  }

  return (
    <View className="gap-3">
      <View className="gap-3 px-5">
        <Field icon={Lock} placeholder={tr('Contraseña actual')} secureTextEntry autoComplete="current-password"
          value={current} onChangeText={setCurrent} />
        <Field icon={KeyRound} placeholder={tr('Nueva (mínimo 8)')} secureTextEntry autoComplete="new-password"
          value={next} onChangeText={setNext} />
        <Field icon={KeyRound} placeholder={tr('Repite la nueva')} secureTextEntry autoComplete="new-password"
          value={repeated} onChangeText={setRepeated} onSubmitEditing={submit} />
      </View>
      <ErrorNote message={error} />
      <View className="px-5">
        <Button title={tr('Cambiar contraseña')} icon={ShieldCheck} onPress={submit} loading={loading} />
      </View>
    </View>
  );
}
