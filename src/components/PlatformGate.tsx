import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { PlatformPicker } from './platforms';
import { Text } from './Text';
import { Background, Button } from './ui';
import { useAuth } from '@/context/Auth';
import { setPending } from '@/lib/local';
import { tr } from '@/lib/i18n';

/** Pide la plataforma principal a quien creó su cuenta antes de que existiera */
export function PlatformGate() {
  const { session, profile, refreshProfile } = useAuth();
  const [choice, setChoice] = useState('');
  // '' = el servidor dice que no la tiene (undefined = aún no se sabe)
  if (!session || profile?.platform !== '') return null;

  function save() {
    // se guarda en el teléfono al instante y se sube cuando haya conexión
    setPending(session!.user.id, 'platform', choice);
    refreshProfile();
  }

  return (
    <Animated.View entering={FadeIn.duration(300)} style={StyleSheet.absoluteFill}>
      <Background>
        <View className="flex-1 justify-center gap-5 px-6">
          <View className="gap-2">
            <Text className="text-center text-3xl font-black text-white">{tr('¿Dónde juegas?')}</Text>
            <Text className="text-center text-slate-300">
              {tr('Elige tu plataforma principal. Su logo se verá junto a tu nombre.')}
            </Text>
          </View>
          <PlatformPicker value={choice} onChange={setChoice} />
          <Button title={tr('Continuar')} icon={Check} disabled={!choice} onPress={save} />
        </View>
      </Background>
    </Animated.View>
  );
}
