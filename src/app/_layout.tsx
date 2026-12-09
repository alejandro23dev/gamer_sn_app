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
import { AppDataProvider } from '@/context/AppData';
import { AuthProvider, useAuth } from '@/context/Auth';
import { NetworkProvider } from '@/hooks/useNetwork';
import { useNotifications } from '@/hooks/useNotifications';
import { SESSION_REPLACED } from '@/lib/errors';
import { onSessionReplacedNotice } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';

SplashScreen.preventAutoHideAsync();

function SetupRequired() {
  return (
    <View className="flex-1 justify-center gap-4 bg-night px-8">
      <Text className="text-2xl font-black text-white">Falta conectar Supabase</Text>
      <Text className="text-base leading-6 text-slate-300">
        1. Ejecuta db.sql en el SQL Editor de Supabase.{'\n'}
        2. Escribe la URL y la clave publicable en el archivo .env.{'\n'}
        3. Reinicia con: npx expo start -c
      </Text>
    </View>
  );
}

function Navigator() {
  const { session } = useAuth();
  const [splash, setSplash] = useState(true);
  useNotifications();

  // Otro dispositivo ha tomado la cuenta: la sesión de este ya se cerró, aquí se explica por qué
  useEffect(() => {
    onSessionReplacedNotice(() => {
      showDialog({ title: 'Sesión cerrada', message: SESSION_REPLACED, icon: ShieldAlert, danger: true });
    });
  }, []);

  return (
    <View className="flex-1 bg-night">
      {!isConfigured && <SetupRequired />}
      {isConfigured && (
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
      )}
      {/* quien aún no tenga plataforma principal la elige antes de seguir */}
      {!splash && session && <PlatformGate />}
      {/* anuncios: tras el splash y solo con sesión iniciada */}
      {!splash && session && <AdOverlay key={session.user.id} />}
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
