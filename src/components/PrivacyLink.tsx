// Enlace a la política de privacidad: Google Play exige que esté también dentro de la app
import * as Linking from 'expo-linking';
import { Check } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { tap } from '@/lib/haptics';
import { PRIVACY_URL } from '@/lib/legal';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

function open() {
  tap();
  Linking.openURL(PRIVACY_URL).catch(() => {});
}

export function PrivacyLink() {
  return (
    <Text accessibilityRole="link" className="py-2 text-center text-sm font-bold text-cyan-300" onPress={open}>
      {tr('Política de privacidad')}
    </Text>
  );
}

/** Casilla del registro. Empieza sin marcar: la tiene que marcar el propio usuario */
export function PrivacyCheck({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const toggle = () => {
    tap();
    onChange(!checked);
  };
  return (
    <View className="flex-row items-center justify-center gap-3 py-1">
      <Pressable onPress={toggle} hitSlop={12} accessibilityRole="checkbox" accessibilityState={{ checked }}
        accessibilityLabel={tr('He leído la política de privacidad')}>
        <View className={`h-6 w-6 items-center justify-center rounded-md border-2 ${checked ? 'border-cyan-400 bg-cyan-400' : 'border-slate-500'}`}>
          {checked && <Check size={16} color={colors.night} strokeWidth={4} />}
        </View>
      </Pressable>
      <Text className="shrink text-sm text-slate-300">
        <Text onPress={toggle}>{tr('He leído la')} </Text>
        <Text accessibilityRole="link" className="font-bold text-cyan-300" onPress={open}>{tr('política de privacidad')}</Text>
      </Text>
    </View>
  );
}
