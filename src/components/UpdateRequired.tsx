// Aviso que no se puede cerrar: esta versión ya no sirve y hay que actualizar desde la tienda
import { LinearGradient } from 'expo-linear-gradient';
import { Download } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { showDialog, DialogHost } from './Dialog';
import { Button } from './ui';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

const STORE = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

export function UpdateRequired({ storeUrl }: { storeUrl: string }) {
  const open = () =>
    Linking.openURL(storeUrl).catch(() =>
      showDialog({ title: tr('No se pudo abrir la tienda'), message: tr('Abre {store} y busca Players.', { store: STORE }) }));

  return (
    <View className="flex-1 items-center justify-center px-8">
      <LinearGradient colors={['#2a1649', '#141845', colors.night]} style={StyleSheet.absoluteFill} />
      <Animated.View entering={ZoomIn.duration(250)} style={{ width: '100%', maxWidth: 380 }}>
        <View accessibilityRole="alert"
          className="items-center gap-3 rounded-[28px] border border-white/10 bg-panel p-6">
          <View className="h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: '#22d3ee22' }}>
            <Download size={30} color={colors.cyan} />
          </View>
          <Text className="text-center text-xl font-black text-white">{tr('Actualiza la app')}</Text>
          <Text className="text-center text-base leading-6 text-slate-300">
            {tr('Hay una nueva versión de Players. Para seguir usándola tienes que actualizarla en {store}.', { store: STORE })}
          </Text>
          <View className="mt-2 self-stretch">
            <Button title={tr('Actualizar ahora')} icon={Download} onPress={open} />
          </View>
        </View>
      </Animated.View>
      <DialogHost />
    </View>
  );
}
