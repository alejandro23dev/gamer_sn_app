// Enlace a la política de privacidad: Google Play exige que esté también dentro de la app
import * as Linking from 'expo-linking';
import { Text } from 'react-native';

import { tap } from '@/lib/haptics';
import { PRIVACY_URL } from '@/lib/legal';

export function PrivacyLink() {
  return (
    <Text accessibilityRole="link" className="py-2 text-center text-sm font-bold text-cyan-300"
      onPress={() => {
        tap();
        Linking.openURL(PRIVACY_URL).catch(() => {});
      }}>
      Política de privacidad
    </Text>
  );
}
