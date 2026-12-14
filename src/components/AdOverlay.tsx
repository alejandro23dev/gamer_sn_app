// Anuncios internos a pantalla completa, solo video: los crea el administrador (tabla ads).
// El usuario no puede cerrarlos: se van solos al terminar su tiempo (15 s como máximo).
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { AppState, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOnline } from '@/hooks/useNetwork';
import { videoSource } from '@/lib/adVideo';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

type Ad = { id: number; video: string; time: number };

/** Mismo tope que la tabla ads de db.sql */
const MAX_SECONDS = 15;
/** Si la conexión tarda más que esto, ya no se interrumpe al usuario */
const TOO_LATE = 15000;
/** Si el video no se ha descargado en este tiempo, se salta; sigue bajando para la próxima vez */
const DOWNLOAD_WAIT = 12000;
/** Si el reproductor no está listo en este tiempo, se salta */
const VIDEO_WAIT = 8000;

async function prepare(ad: Ad): Promise<Ad | null> {
  const video = await Promise.race([
    videoSource(ad.video).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), DOWNLOAD_WAIT)),
  ]);
  return video ? { ...ad, video } : null;
}

/**
 * El anuncio sale cuando el video ya puede reproducirse: así los segundos en pantalla
 * son solo los suyos. Termina al acabar el video o al cumplir su tiempo.
 */
function VideoAd({ ad, onDone }: { ad: Ad; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const seconds = Math.min(ad.time, MAX_SECONDS);
  const [left, setLeft] = useState(seconds);
  const [ready, setReady] = useState(false);
  const progress = useSharedValue(0);

  const player = useVideoPlayer(ad.video, (p) => {
    // el navegador no deja que un video con sonido arranque solo
    p.muted = Platform.OS === 'web';
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') setReady(true);
    if (status === 'error') onDone();
  });
  useEventListener(player, 'playToEnd', onDone);

  useEffect(() => {
    if (ready) return;
    const timeout = setTimeout(onDone, VIDEO_WAIT);
    return () => clearTimeout(timeout);
  }, [ready, onDone]);

  useEffect(() => {
    if (!ready) return;
    player.play();
    supabase.rpc('mark_ad_viewed', { p_id: ad.id }).then(() => {});
    progress.value = withTiming(1, { duration: seconds * 1000, easing: Easing.linear });
    const tick = setInterval(() => setLeft((n) => n - 1), 1000);
    // al volver a la app, el video sigue
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') player.play();
    });
    return () => {
      clearInterval(tick);
      appState.remove();
    };
  }, [ready, ad.id, seconds, progress, player]);

  useEffect(() => {
    if (left <= 0) onDone();
  }, [left, onDone]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  // en el navegador el video solo se carga si ya está en pantalla
  if (!ready && Platform.OS !== 'web') return null;

  // el botón "atrás" de Android tampoco lo cierra
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent navigationBarTranslucent
      onRequestClose={() => {}}>
      <Animated.View entering={FadeIn.duration(250)} style={styles.screen}>
        <View style={StyleSheet.absoluteFill} accessible accessibilityLabel={tr('Video del anuncio')}>
          <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false}
            fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} playsInline
            // en Android, para que la barra de tiempo pueda ir por encima
            surfaceType="textureView" />
        </View>

        <View style={[styles.top, { top: insets.top + 10 }]}>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, bar]} />
          </View>
          <Text style={styles.countdown}>{tr('Se cierra en {n} s', { n: Math.max(left, 0) })}</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

/** Se monta una vez al abrir la app (o al iniciar sesión) y enseña los anuncios vigentes */
export function AdOverlay() {
  const online = useOnline();
  const [openedAt] = useState(() => Date.now());
  const [queue, setQueue] = useState<Ad[] | null>(null);

  useEffect(() => {
    if (!online || queue || Date.now() - openedAt > TOO_LATE) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.rpc('active_video_ads');
      if (!data) return;
      const ads = (await Promise.all((data as Ad[]).map(prepare))).filter((ad): ad is Ad => !!ad);
      if (!cancelled && Date.now() - openedAt <= TOO_LATE) setQueue(ads);
    })();
    return () => {
      cancelled = true;
    };
  }, [online, queue, openedAt]);

  const ad = queue?.[0];
  if (!ad) return null;
  const next = () => setQueue((list) => list?.filter((a) => a.id !== ad.id) ?? null);

  return <VideoAd key={ad.id} ad={ad} onDone={next} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night },
  top: { position: 'absolute', left: 16, right: 16, gap: 8, alignItems: 'flex-end' },
  track: { alignSelf: 'stretch', height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: '#ffffff40' },
  fill: { height: 4, backgroundColor: colors.cyan },
  countdown: {
    color: '#fff', fontSize: 12, fontWeight: '700', backgroundColor: '#000000a6',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden',
  },
});
