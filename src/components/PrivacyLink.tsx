// Enlace a la política de privacidad: Google Play exige que esté también dentro de la app
import * as Linking from 'expo-linking';
import { Check, FileText, ShieldCheck } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { tap } from '@/lib/haptics';
import { PRIVACY_URL, TERMS_URL } from '@/lib/legal';
import { colors } from '@/lib/theme';
import { lang, tr } from '@/lib/i18n';
import { Text } from './Text';
import { ActionRow } from './ui';

// las páginas están en español e inglés en el mismo archivo: con la app en inglés se abre ya en esa parte
const open = (url: string) => () => {
  Linking.openURL(lang === 'en' ? `${url}#english` : url).catch(() => {});
};

export function PrivacyLink() {
  return (
    <ActionRow icon={ShieldCheck} title={tr('Política de privacidad')} subtitle={tr('Qué datos guardamos y para qué')}
      onPress={open(PRIVACY_URL)} />
  );
}

export function TermsLink() {
  return (
    <ActionRow icon={FileText} title={tr('Términos de uso')} subtitle={tr('Normas de la comunidad y cómo moderamos')}
      onPress={open(TERMS_URL)} />
  );
}

/** Casilla del registro (términos y privacidad). Empieza sin marcar: la tiene que marcar el propio usuario */
export function PrivacyCheck({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const toggle = () => {
    tap();
    onChange(!checked);
  };
  return (
    <View className="flex-row items-center justify-center gap-3 py-1">
      <Pressable onPress={toggle} hitSlop={12} accessibilityRole="checkbox" accessibilityState={{ checked }}
        accessibilityLabel={tr('Acepto los términos de uso y la política de privacidad')}>
        <View className={`h-6 w-6 items-center justify-center rounded-md border-2 ${checked ? 'border-cyan-400 bg-cyan-400' : 'border-slate-500'}`}>
          {checked && <Check size={16} color={colors.night} strokeWidth={4} />}
        </View>
      </Pressable>
      <Text className="shrink text-sm text-slate-300">
        <Text onPress={toggle}>{tr('Acepto los')} </Text>
        <Text accessibilityRole="link" className="font-bold text-cyan-300" onPress={() => { tap(); open(TERMS_URL)(); }}>{tr('términos de uso')}</Text>
        <Text onPress={toggle}> {tr('y la')} </Text>
        <Text accessibilityRole="link" className="font-bold text-cyan-300" onPress={() => { tap(); open(PRIVACY_URL)(); }}>{tr('política de privacidad')}</Text>
      </Text>
    </View>
  );
}
