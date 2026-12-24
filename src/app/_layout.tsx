import '../../global.css';

import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ShieldAlert } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AdOverlay } from '@/components/AdOverlay';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { DialogHost, showDialog } from '@/components/Dialog';
import { useFirstPermissions } from '@/components/Permissions';
import { PlatformGate } from '@/components/PlatformGate';
import { Text } from '@/components/Text';
import { Tour, useTour } from '@/components/Tour';
import { UpdateRequired } from '@/components/UpdateRequired';
import { AppDataProvider } from '@/context/AppData';
import { AuthProvider, useAuth } from '@/context/Auth';
import { NetworkProvider } from '@/hooks/useNetwork';
import { useNotifications } from '@/hooks/useNotifications';
import { useProGift } from '@/hooks/useProGift';
import { useRequiredUpdate } from '@/hooks/useRequiredUpdate';
import { SESSION_REPLACED, suspensionText } from '@/lib/errors';
import { useFontReady } from '@/lib/font';
import { isPro } from '@/lib/pro';
import { onSessionReplacedNotice } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

/** Lo máximo que se espera al anuncio antes de entrar sin él: alarga el splash, así que es poco */
const AD_WAIT = 2500;

/** `user`: para quién se ha decidido si hay anuncio. Se decide al entrar, no más tarde */
type Entry = { user: string | null; ads: 'none' | 'loading' | 'ready' | 'shown' };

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
  // la animación del splash ha terminado; puede seguir puesto hasta que el anuncio lo tape
  const [splashDone, setSplashDone] = useState(false);
  useNotifications();
  useProGift();
  const storeUrl = useRequiredUpdate();
  const tour = useTour(!splash && !storeUrl);
  // versión antigua: la app se queda detrás, desenfocada y sin poder tocarla, con el aviso delante
  const blocked = !splash && !!storeUrl;
  const signedIn = !!session;

  // El anuncio se prepara antes de enseñar la app: tras el splash, o tras iniciar sesión.
  // Si al entrar no toca (PRO, recorrido o plataforma pendientes) ya no sale hasta la próxima vez
  const userId = session?.user.id ?? null;
  const noAds = !userId || !!storeUrl || tour.pending || (!!profile && (isPro(profile) || profile.platform === ''));
  const [entry, setEntry] = useState<Entry>({ user: null, ads: 'none' });
  if (entry.user !== userId && (noAds || !!profile)) setEntry({ user: userId, ads: noAds ? 'none' : 'loading' });
  const waitingAds = !!userId && !storeUrl && (entry.user !== userId || entry.ads === 'loading');
  // el anuncio está cargado pero aún se está fundiendo: lo de debajo no se quita todavía
  const adFading = !storeUrl && entry.user === userId && entry.ads === 'ready';
  if (splash && splashDone && !adFading) setSplash(false);
  const adsReady = useCallback((hasAd: boolean) => setEntry((e) => {
    if (hasAd) return e.ads === 'loading' ? { ...e, ads: 'ready' } : e;
    return e.ads === 'none' ? e : { ...e, ads: 'none' }; // no había, o ya se ha visto entero
  }), []);
  const adShown = useCallback(() => setEntry((e) => (e.ads === 'ready' ? { ...e, ads: 'shown' } : e)), []);

  // los permisos se piden con la app ya a la vista: sin splash, recorrido, anuncio ni nada por elegir
  useFirstPermissions(!!userId && !!profile?.platform && !splash && !storeUrl && !tour.pending
    && entry.user === userId && entry.ads === 'none');

  // si tarda demasiado se entra sin anuncio: nunca aparece de golpe más tarde
  useEffect(() => {
    if (!waitingAds) return;
    const timeout = setTimeout(() => setEntry({ user: userId, ads: 'none' }), AD_WAIT);
    return () => clearTimeout(timeout);
  }, [waitingAds, userId]);

  // detrás del aviso se ve el inicio
  useEffect(() => {
    if (!blocked || !signedIn) return;
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/');
  }, [blocked, signedIn]);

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

  return (
    <View className="flex-1 bg-night">
      {!isConfigured && <SetupRequired />}
      {isConfigured && (
        // durante el recorrido o el aviso de actualizar, los lectores de pantalla no llegan a lo de debajo
        <View style={[{ flex: 1 }, blocked && Platform.OS === 'android' && { filter: [{ blur: 10 }] }]}
          accessibilityElementsHidden={tour.active || blocked}
          importantForAccessibility={tour.active || blocked ? 'no-hide-descendants' : 'auto'}>
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: '#05060f' } }}>
            <Stack.Protected guard={!!session}>
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="game/[id]" options={{ animation: 'fade_from_bottom' }} />
              <Stack.Screen name="room/[id]" options={{ animation: 'fade_from_bottom' }} />
              <Stack.Screen name="event/[id]" options={{ animation: 'fade_from_bottom' }} />
              <Stack.Screen name="player/[id]" />
              <Stack.Screen name="post/[id]" />
              <Stack.Screen name="notifications" />
              {/* sin el gesto de volver: deslizar un mensaje para responderle no debe sacar del chat; se sale con el botón de atrás */}
              <Stack.Screen name="chat/[id]" options={{ gestureEnabled: false }} />
              <Stack.Screen name="room-chat/[id]" options={{ gestureEnabled: false }} />
            </Stack.Protected>
            <Stack.Protected guard={!session}>
              <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
            </Stack.Protected>
          </Stack>
        </View>
      )}
      {/* quien aún no tenga plataforma principal la elige antes de seguir */}
      {!splash && session && !storeUrl && <PlatformGate />}
      {/* recorrido de bienvenida: la primera vez, y no se puede omitir */}
      {tour.active && <Tour userId={tour.userId} step={tour.step} />}
      {/* al iniciar sesión no hay splash: esto tapa la app mientras llega el anuncio */}
      {!splash && (waitingAds || adFading) && (
        <View className="items-center justify-center bg-night" style={StyleSheet.absoluteFill}>
          <ActivityIndicator size="large" color={colors.cyan} />
        </View>
      )}
      {/* anuncios: con sesión iniciada y sin el recorrido a medias; los PRO no los ven */}
      {!!userId && !storeUrl && entry.user === userId && entry.ads !== 'none' && (
        <AdOverlay key={userId} hold={!splashDone} onReady={adsReady} onShown={adShown} />
      )}
      {blocked && <UpdateRequired storeUrl={storeUrl} />}
      <DialogHost />
      {splash && <AnimatedSplash ready={!waitingAds} onDone={() => setSplashDone(true)} />}
    </View>
  );
}

export default function RootLayout() {
  // mientras tanto sigue puesto el splash nativo; en la app compilada la letra ya viene lista y no se espera nada
  if (!useFontReady()) return null;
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
