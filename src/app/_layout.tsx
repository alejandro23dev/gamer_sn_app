import '../../global.css';

import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ShieldAlert } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AdOverlay } from '@/components/AdOverlay';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { DialogHost, showDialog } from '@/components/Dialog';
import { EdgeLoaderHost } from '@/components/EdgeLoader';
import { useFirstPermissions } from '@/components/Permissions';
import { PlatformGate } from '@/components/PlatformGate';
import { Text } from '@/components/Text';
import { ToastHost } from '@/components/Toast';
import { PublishedAlert } from '@/components/PublishedAlert';
import { Tour, useTour } from '@/components/Tour';
import { UpdateRequired } from '@/components/UpdateRequired';
import { AppDataProvider } from '@/context/AppData';
import { AuthProvider, useAuth } from '@/context/Auth';
import { NetworkProvider, useOnline } from '@/hooks/useNetwork';
import { useNotifications } from '@/hooks/useNotifications';
import { useProGift } from '@/hooks/useProGift';
import { useRequiredUpdate } from '@/hooks/useRequiredUpdate';
import { SESSION_REPLACED, suspensionText } from '@/lib/errors';
import { useFirstPosts } from '@/lib/firstPosts';
import { useFontReady } from '@/lib/font';
import { registerPreload } from '@/lib/preloadTask';
import { isPro } from '@/lib/pro';
import { restorePublishing } from '@/lib/publishing';
import { onSessionReplacedNotice } from '@/lib/session';
import { isConfigured } from '@/lib/supabase';
import { tr } from '@/lib/i18n';
import { flushViews } from '@/lib/views';
import { startAhead } from '@/lib/clipStore';
import { useCurtain } from '@/lib/windows';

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
  const hideSplash = useCallback(() => setSplash(false), []);
  useNotifications();
  useProGift();
  const storeUrl = useRequiredUpdate();
  const tour = useTour(!splash && !storeUrl);
  // versión antigua: la app se queda detrás, desenfocada y sin poder tocarla, con el aviso delante
  const blocked = !splash && !!storeUrl;
  const signedIn = !!session;
  // los clips suenan: que no empiecen por detrás de lo que tapa la app
  useCurtain(splash || !!storeUrl || (signedIn && profile?.platform === ''));

  // Los anuncios no retrasan nada: se piden cuando ya han llegado las primeras publicaciones, y ahí se decide, una vez por
  // apertura. Si entonces no toca (PRO, recorrido o plataforma pendientes) no hay anuncio hasta la próxima vez
  const userId = session?.user.id ?? null;
  const pro = !!profile && isPro(profile);
  const postsReady = useFirstPosts(userId);
  const [ads, setAds] = useState<{ user: string | null; on: boolean }>({ user: null, on: false });
  if (postsReady && profile && ads.user !== userId) {
    setAds({ user: userId, on: !storeUrl && !tour.pending && !pro && profile.platform !== '' });
  }
  const adsDone = useCallback(() => setAds((a) => ({ ...a, on: false })), []);

  // los permisos se piden con la app ya a la vista: sin splash, recorrido ni nada por elegir. Con un anuncio delante, esperan
  // a que se vaya (Dialog.tsx)
  useFirstPermissions(!!userId && !!profile?.platform && !splash && !storeUrl && !tour.pending);

  // lo que se quedó a medio publicar y la descarga de contenido por adelantado
  useEffect(() => {
    if (!userId) return;
    restorePublishing(userId);
    registerPreload();
  }, [userId]);

  // las visualizaciones que se quedaron sin mandar, al abrir y al volver la conexión
  const online = useOnline();
  useEffect(() => {
    if (userId && online) flushViews(userId);
  }, [userId, online]);

  // los clips y las publicaciones siguientes se van descargando poco a poco, en cualquier pantalla
  useEffect(() => {
    if (userId && online) return startAhead(userId);
  }, [userId, online]);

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
              <Stack.Screen name="listing/new" options={{ animation: 'fade_from_bottom' }} />
              <Stack.Screen name="listing/[id]" />
              <Stack.Screen name="post/[id]" />
              <Stack.Screen name="notifications" />
              <Stack.Screen name="ranking" />
              <Stack.Screen name="settings/index" />
              <Stack.Screen name="settings/info" />
              <Stack.Screen name="settings/stats" />
              <Stack.Screen name="settings/security" />
              <Stack.Screen name="settings/subscription" />
              <Stack.Screen name="settings/affiliates" />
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
      {/* la cinta de carga, por el borde de la pantalla: encima de la app y debajo de lo que la tapa */}
      <EdgeLoaderHost />
      {/* quien aún no tenga plataforma principal la elige antes de seguir */}
      {!splash && session && !storeUrl && <PlatformGate />}
      {/* recorrido de bienvenida: la primera vez, y no se puede omitir */}
      {tour.active && <Tour userId={tour.userId} step={tour.step} />}
      {/* el anuncio se descarga por detrás y sale cuando está entero. Para un PRO ni se busca; si se hace PRO entre medias, se deja */}
      {!!userId && !storeUrl && !pro && ads.on && ads.user === userId && (
        <AdOverlay key={userId} free={!splash && !tour.active} onDone={adsDone} />
      )}
      {blocked && <UpdateRequired storeUrl={storeUrl} />}
      <PublishedAlert />
      <ToastHost />
      <DialogHost />
      {splash && <AnimatedSplash onDone={hideSplash} />}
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
