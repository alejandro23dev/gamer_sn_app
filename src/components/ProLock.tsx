// Candado de lo que solo ve un PRO Player: filas de muestra apagadas (sin ningún dato real detrás) y encima qué se
// desbloquea y el botón para ir a la suscripción
import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from './Text';
import { Pressy } from './ui';
import { tr } from '@/lib/i18n';

const GOLD = '#fbbf24';

/** Filas grises que sugieren una lista */
function Placeholder() {
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} className="flex-row items-center gap-3">
          <View className="h-12 w-12 rounded-2xl bg-white/20" />
          <View className="flex-1 gap-2">
            <View className="h-3 w-3/4 rounded-full bg-white/20" />
            <View className="h-3 w-1/2 rounded-full bg-white/20" />
          </View>
        </View>
      ))}
    </>
  );
}

export function ProLock({ text, children }: {
  /** qué se desbloquea, ya traducido */
  text: string;
  /** las filas de muestra; por defecto, unas genéricas */
  children?: ReactNode;
}) {
  return (
    <View className="overflow-hidden rounded-3xl border border-amber-400/30 bg-white/5">
      <View className="gap-3 p-4 opacity-30" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {children ?? <Placeholder />}
      </View>
      <View className="absolute inset-0 items-center justify-center gap-3 bg-black/50 px-8">
        <Lock size={36} color={GOLD} />
        <Text className="text-center text-lg font-black text-white">{tr('Solo para PRO Players')}</Text>
        <Text className="text-center text-sm leading-5 text-slate-300">{text}</Text>
        <Pressy label={tr('Ver suscripción')}
          onPress={() => router.navigate({ pathname: '/profile', params: { tab: 'Suscripción' } })}
          className="rounded-full bg-amber-400 px-5 py-2.5">
          <Text className="text-sm font-black text-black">{tr('Ver suscripción')}</Text>
        </Pressy>
      </View>
    </View>
  );
}
