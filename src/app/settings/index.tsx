// Ajustes, en el botón de arriba del perfil: cada sección se abre en su propia pantalla
import { router } from 'expo-router';
import { ChartNoAxesColumn, Headphones, ShieldCheck, UserPlus, UserRound } from 'lucide-react-native';
import { View } from 'react-native';

import { FeedbackButton } from '@/components/FeedbackButton';
import { SettingsScreen } from '@/components/SettingsScreen';
import { ActionRow } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function Settings() {
  return (
    <SettingsScreen title={tr('Ajustes')}>
      {() => (
        <>
          <View className="gap-2 px-5 pt-2">
            <ActionRow icon={UserRound} title={tr('Información')} onPress={() => router.push('/settings/info')}
              subtitle={tr('Alias, plataforma, país, idiomas y tus cuentas de Steam, Xbox y PlayStation.')} />
            <ActionRow icon={ChartNoAxesColumn} title={tr('Mis estadísticas')} onPress={() => router.push('/settings/stats')}
              subtitle={tr('Cómo les va a tus videos y cuáles tienen más pegada.')} />
            <ActionRow icon={ShieldCheck} title={tr('Seguridad')} onPress={() => router.push('/settings/security')}
              subtitle={tr('Privacidad, contraseña, jugadores bloqueados y cerrar sesión.')} />
            <ActionRow icon={Headphones} title={tr('Suscripción')} onPress={() => router.push('/settings/subscription')}
              subtitle={tr('Hazte PRO y consulta tu plan.')} />
            <ActionRow icon={UserPlus} title={tr('Afiliados')} onPress={() => router.push('/settings/affiliates')}
              subtitle={tr('Invita a jugadores: al confirmarlos, ganáis GP los dos.')} />
          </View>
          <FeedbackButton />
        </>
      )}
    </SettingsScreen>
  );
}
