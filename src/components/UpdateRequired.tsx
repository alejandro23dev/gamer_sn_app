// Aviso que no se puede cerrar: hay una versión más nueva y hay que actualizar desde la tienda (hooks/useRequiredUpdate.ts).
// Va por encima de la app, que se ve desenfocada detrás.
import { BlurView } from 'expo-blur';
import { Download } from 'lucide-react-native';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { showDialog } from './Dialog';
import { Text } from './Text';
import { Button } from './ui';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

const STORE = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
// Android anterior a 12 no desenfoca: el velo es más oscuro para que el aviso se lea bien
const VEIL = Platform.OS === 'android' && Platform.Version < 31 ? 'e6' : '99';

export function UpdateRequired({ storeUrl }: { storeUrl: string }) {
  const open = () =>
    Linking.openURL(storeUrl).catch(() =>
      showDialog({ title: tr('No se pudo abrir la tienda'), message: tr('Abre {store} y busca Players.', { store: STORE }) }));

  return (
    <View className="items-center justify-center px-8" style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      {/* en Android el desenfoque lo pone la propia vista de detrás (app/_layout.tsx) */}
      {Platform.OS === 'ios' && <BlurView tint="dark" intensity={40} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `${colors.night}${VEIL}` }]} />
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
    </View>
  );
}
