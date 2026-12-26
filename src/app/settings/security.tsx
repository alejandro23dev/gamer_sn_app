// Ajustes > Seguridad: privacidad, verificación en dos pasos, contraseña, jugadores bloqueados y la cuenta
import { Eye, EyeOff, LogOut } from 'lucide-react-native';
import { Switch, View } from 'react-native';

import { BlockedUsers } from '@/components/BlockedUsers';
import { ChangePassword } from '@/components/ChangePassword';
import { DeleteAccount } from '@/components/DeleteAccount';
import { showDialog } from '@/components/Dialog';
import { PrivacyLink, TermsLink } from '@/components/PrivacyLink';
import { SettingsScreen } from '@/components/SettingsScreen';
import { Text } from '@/components/Text';
import { TwoFactor } from '@/components/TwoFactor';
import { ActionRow, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useAutoSave } from '@/hooks/useAutoSave';
import { tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { countPending, setPending } from '@/lib/local';
import type { Player } from '@/lib/types';

function SecurityForm({ profile }: { profile: Player }) {
  const { session, refreshProfile, signOut } = useAuth();
  const { refresh } = useAppData();
  const me = session!.user.id;
  // se guarda en el teléfono (se ve al instante) y se sube cuando haya conexión
  const visible = useAutoSave(String(profile.show_online ?? true), async (value) => {
    setPending(me, 'show_online', value);
    refreshProfile().then(refresh);
    return null;
  });
  const isVisible = visible.value === 'true';

  async function confirmSignOut() {
    const waiting = countPending(me);
    const accepted = await showDialog({
      title: tr('¿Cerrar sesión?'),
      message: waiting
        ? tr('Tiene cambios sin subir ({n}). Se conservarán y se subirán cuando vuelva a entrar.', { n: waiting })
        : tr('Tendrá que escribir su correo y contraseña para volver a entrar.'),
      confirmText: tr('Aceptar'),
      cancelText: tr('Cancelar'),
      danger: true,
      icon: LogOut,
    });
    if (accepted) await signOut();
  }

  return (
    <>
      <Section title={tr('Privacidad')} />
      <View className="gap-2 px-5">
        <View className="flex-row items-center gap-3 rounded-2xl bg-white/5 p-4">
          {isVisible ? <Eye size={22} color="#34d399" /> : <EyeOff size={22} color="#64748b" />}
          <View className="flex-1">
            <Text className="text-base font-bold text-white">{tr('Mostrar en línea')}</Text>
            <Text className="text-xs leading-4 text-slate-400">
              {isVisible
                ? tr('Los demás ven cuándo estás conectado y a qué juegas.')
                : tr('Apareces desconectado y nadie ve a qué juegas.')}
            </Text>
          </View>
          <Switch accessibilityLabel={tr('Mostrar en línea')} value={isVisible}
            trackColor={{ true: '#0891b2', false: '#334155' }} thumbColor="#fff"
            onValueChange={(next) => { tap(); visible.change(String(next)); }} />
        </View>
      </View>

      <Section title={tr('Verificación en dos pasos')} />
      <TwoFactor email={session!.user.email ?? ''} />

      <Section title={tr('Cambiar contraseña')} />
      <ChangePassword email={session!.user.email ?? ''} />

      <Section title={tr('Usuarios bloqueados')} />
      <BlockedUsers />

      <Section title={tr('Tu cuenta')} />
      <View className="gap-2 px-5">
        <ActionRow icon={LogOut} title={tr('Cerrar sesión')} onPress={confirmSignOut}
          subtitle={tr('Tu cuenta solo puede estar abierta en un dispositivo a la vez: si entras en otro, este se cierra.')} />
        <TermsLink />
        <PrivacyLink />
        <DeleteAccount />
      </View>
    </>
  );
}

export default function SecurityScreen() {
  return <SettingsScreen title={tr('Seguridad')}>{(profile) => <SecurityForm profile={profile} />}</SettingsScreen>;
}
