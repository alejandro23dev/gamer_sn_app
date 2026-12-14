// Perfil > Seguridad: borrar la cuenta para siempre, confirmando con la contraseña
import { Lock, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { showDialog } from './Dialog';
import { Sheet } from './Sheet';
import { Button, ErrorNote, Field } from './ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';

export function DeleteAccount() {
  const { deleteAccount } = useAuth();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function show() {
    setPassword('');
    setError(null);
    setOpen(true);
  }

  async function confirm() {
    if (!online) return setError(OFFLINE_ERROR);
    if (!password) return setError(tr('Escribe tu contraseña.'));
    setBusy(true);
    setError(null);
    try {
      const result = await deleteAccount(password);
      if (result === 'ok') {
        // la sesión ya está cerrada y esta pantalla desaparece sola
        showDialog({ title: tr('Cuenta eliminada'), message: tr('Tu cuenta y sus datos se han borrado.'), icon: Trash2 });
        return;
      }
      setError(result === 'wrong_password'
        ? tr('La contraseña no es correcta.')
        : tr('Demasiados intentos. Espera unos minutos.'));
    } catch (e) {
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  return (
    <View className="gap-3 px-5">
      <Text className="px-1 text-xs leading-4 text-slate-500">
        {tr('Borra para siempre tu perfil, amigos, mensajes y GP. No se puede deshacer.')}
      </Text>
      <Button title={tr('Eliminar cuenta')} icon={Trash2} variant="danger" onPress={show} />

      <Sheet visible={open} title={tr('¿Eliminar tu cuenta?')} onClose={() => !busy && setOpen(false)}>
        <View className="gap-3 px-5 pb-2">
          <Text className="text-base leading-6 text-slate-300">
            {tr('Se borrarán tu perfil, tus amigos, tus chats (también para quienes hablaron contigo), tus GP y tus cuentas enlazadas. No se puede recuperar.')}
          </Text>
          <Field icon={Lock} placeholder={tr('Tu contraseña')} secureTextEntry autoComplete="current-password"
            value={password} onChangeText={setPassword} onSubmitEditing={confirm} />
          <ErrorNote message={error} />
          <Button title={tr('Eliminar definitivamente')} icon={Trash2} variant="danger" loading={busy} onPress={confirm} />
          <Button title={tr('Cancelar')} variant="ghost" disabled={busy} onPress={() => setOpen(false)} />
        </View>
      </Sheet>
    </View>
  );
}
