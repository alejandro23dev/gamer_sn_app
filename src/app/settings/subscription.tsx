// Ajustes > Suscripción
import { View } from 'react-native';

import { SettingsScreen } from '@/components/SettingsScreen';
import { Subscription } from '@/components/Subscription';
import { tr } from '@/lib/i18n';

export default function SubscriptionScreen() {
  return (
    <SettingsScreen title={tr('Suscripción')}>
      {(profile) => <View className="pt-2"><Subscription profile={profile} /></View>}
    </SettingsScreen>
  );
}
