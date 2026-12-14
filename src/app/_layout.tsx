import '../../global.css';

import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ShieldAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AdOverlay } from '@/components/AdOverlay';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { DialogHost, showDialog } from '@/components/Dialog';
import { PlatformGate } from '@/components/PlatformGate';
import { Tour, useTour } from '@/components/Tour';
import { UpdateRequired } from '@/components/UpdateRequired';
import { AppDataProvider } from '@/context/AppData';
import { AuthProvider, useAuth } from '@/context/Auth';
import { NetworkProvider } from '@/hooks/useNetwork';
import { useNotifications } from '@/hooks/useNotifications';
import { useRequiredUpdate } from '@/hooks/useRequiredUpdate';
import { SESSION_REPLACED, suspensionText } from '@/lib/errors';
import { isPro } from '@/lib/pro';
import { onSessionReplacedNotice } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { tr } from '@/lib/i18n';

SplashScreen.preventAutoHideAsync();

function SetupRequired() {
  return (
    <View className="flex-1 justify-center gap-4 bg-night px-8">
      <Text className="text-2xl font-black text-white">Falta conectar Supabase</Text>
      <Text className="text-base leading-6 text-slate-300">
        1. Ejecuta database/db.sql en el SQL Editor de Supabase.{'\n'}
        2. Escribe la URL y la clave publicable en el archivo .env.{'\n'}
        3. Reinicia con: npx expo start -c
      </Text>
    </View>
  );
}

function Navigator() {
  const { session, profile } = useAuth();
  const [splash, setSplash] = useState(true);
  useNotifications();
  const tour = useTour(!splash);
  const storeUrl = useRequiredUpdate();

  // Otro dispositivo ha tomado la cuenta o está suspendida: la sesión de este ya se cerró, aquí se explica por qué
  useEffect(() => {
    onSessionReplacedNotice((suspension) => {
      showDialog({
        title: suspension ? tr('Cuenta suspendida') : tr('Sesión cerrada'),
        message: suspension ? suspensionText(suspension) : SESSION_REPLACED,
        icon: ShieldAlert,
        danger: true,
      });
    });
  }, []);

  // versión antigua: no se monta nada más, así ningún otro diálogo queda por encima
  if (!splash && storeUrl) return <UpdateRequired storeUrl={storeUrl} />;

  return (
    <View className="flex-1 bg-night">
      {!isConfigured && <SetupRequired />}
      {isConfigured && (
        // durante el recorrido, los lectores de pantalla tampoco llegan a lo de debajo
        <View style={{ flex: 1 }} accessibilityElementsHidden={tour.active}
          importantForAccessibility={tour.active ? 'no-hide-descendants' : 'auto'}>
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: '#05060f' } }}>
            <Stack.Protected guard={!!session}>
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="game/[id]" options={{ animation: 'fade_from_bottom' }} />
              <Stack.Screen name="player/[id]" />
              <Stack.Screen name="chat/[id]" />
            </Stack.Protected>
            <Stack.Protected guard={!session}>
              <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
            </Stack.Protected>
          </Stack>
        </View>
      )}
      {/* quien aún no tenga plataforma principal la elige antes de seguir */}
      {!splash && session && <PlatformGate />}
      {/* recorrido de bienvenida: la primera vez, y no se puede omitir */}
      {tour.active && <Tour userId={tour.userId} step={tour.step} />}
      {/* anuncios: tras el splash, con sesión iniciada y sin el recorrido a medias; los PRO no los ven */}
      {!splash && session && !!profile && !isPro(profile) && !tour.pending && <AdOverlay key={session.user.id} />}
      <DialogHost />
      {splash && <AnimatedSplash ready onDone={() => setSplash(false)} />}
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NetworkProvider>
          <AuthProvider>
            <AppDataProvider>
              <StatusBar style="light" />
              <Navigator />
            </AppDataProvider>
          </AuthProvider>
        </NetworkProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
