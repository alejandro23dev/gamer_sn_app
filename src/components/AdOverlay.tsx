// Anuncios internos a pantalla completa, solo video: los crea el administrador (tabla ads).
// El usuario no puede cerrarlos: se van solos al terminar su tiempo (15 s como máximo).
// Si sale de la app, el video, el contador y la barra se paran hasta que vuelva.
// El servidor entrega uno por cada apertura de la app (rotan; ver active_video_ads en db.sql).
// Se preparan durante el splash y aparecen fundiéndose sobre él, sin pasar por el inicio.
// Si el anuncio tiene enlace para este teléfono (iOS o Android), tocar en cualquier parte
// (o en «Visitar») lo abre.
import { useEventListener } from 'expo';
import * as Linking from 'expo-linking';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { ExternalLink } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { savedVideo, videoSource } from '@/lib/adVideo';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

/** link_ios / link_android: vacíos si en ese sistema el anuncio no lleva a ningún sitio */
type Ad = { id: number; video: string; time: number; link_ios?: string; link_android?: string };

/** Mismo tope que la tabla ads de db.sql */
const MAX_SECONDS = 15;
/** Lo que no se haya descargado en este tiempo se salta (nadie espera en el splash); sigue bajando para la próxima vez */
const DOWNLOAD_WAIT = 1200;
/** Si el reproductor no está listo en este tiempo, se salta */
const VIDEO_WAIT = 8000;
/** Cada cuántos segundos avisa el reproductor de por dónde va */
const TICK = 0.25;
/** Lo que tarda en aparecer y en irse */
const FADE = 450;

/**
 * Los que se pueden enseñar ahora, en su orden. Los que faltan se descargan de uno en uno:
 * repartiendo la conexión entre todos, con una lenta no llegaba a tiempo ninguno.
 */
async function prepare(ads: Ad[]): Promise<Ad[]> {
  const videos = new Map<number, string>();
  const missing = ads.filter((ad) => {
    const video = savedVideo(ad.video);
    if (video) videos.set(ad.id, video);
    return !video;
  });
  const downloads = (async () => {
    for (const ad of missing) {
      const video = await videoSource(ad.video).catch(() => null);
      if (video) videos.set(ad.id, video);
    }
  })();
  await Promise.race([downloads, new Promise((resolve) => setTimeout(resolve, DOWNLOAD_WAIT))]);
  return ads.flatMap((ad) => {
    const video = videos.get(ad.id);
    return video ? [{ ...ad, video }] : [];
  });
}

/** Lo que se ve de un anuncio. El contador empieza de cero con cada uno */
function Playback({ ad, player, loaded, leaving, onDone }: {
  ad: Ad;
  player: VideoPlayer;
  loaded: boolean;
  /** se desvanece para dar paso al siguiente */
  leaving: boolean;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const seconds = Math.min(ad.time, MAX_SECONDS);
  const [left, setLeft] = useState(seconds);
  const progress = useSharedValue(0);
  const opacity = useSharedValue(loaded ? 1 : 0);

  useEffect(() => {
    opacity.set(withTiming(loaded && !leaving ? 1 : 0, { duration: FADE }));
  }, [loaded, leaving, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEventListener(player, 'playToEnd', onDone);
  // el contador y la barra salen de la posición del video: si este se para, ellos también
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    setLeft(Math.ceil(seconds - currentTime));
    progress.value = withTiming(Math.min(currentTime / seconds, 1), { duration: TICK * 1000, easing: Easing.linear });
  });

  useEffect(() => {
    if (!loaded) return;
    supabase.rpc('mark_ad_viewed', { p_id: ad.id }).then(() => {});
    // fuera del anuncio (tienda, navegador u otra app) se para; al volver, sigue donde estaba
    const follow = (state: typeof AppState.currentState) => {
      if (state === 'background' || state === 'inactive') player.pause();
      else player.play();
    };
    follow(AppState.currentState);
    const appState = AppState.addEventListener('change', follow);
    return () => appState.remove();
  }, [loaded, ad.id, player]);

  useEffect(() => {
    if (left <= 0) onDone();
  }, [left, onDone]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  // cada tienda tiene su dirección; en el navegador no hay enlace
  const link = Platform.select({ ios: ad.link_ios, android: ad.link_android });
  // el anuncio sigue abierto y en pausa: al volver a la app termina su tiempo
  const visit = link ? () => { Linking.openURL(link).catch(() => {}); } : undefined;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, fade]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible
        accessibilityLabel={tr('Video del anuncio')}>
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false}
          fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} playsInline
          // en Android, para que la barra de tiempo pueda ir por encima
          surfaceType="textureView" />
      </View>

      {/* capa aparte por encima del video: el reproductor nativo no recibe los toques */}
      {visit && <Pressable style={StyleSheet.absoluteFill} onPress={visit} accessible={false} />}

      <View style={[styles.top, { top: insets.top + 10 }]} pointerEvents="none">
        <View style={styles.track}>
          <Animated.View style={[styles.fill, bar]} />
        </View>
        <Text style={styles.countdown}>{tr('Se cierra en {n} s', { n: Math.max(left, 0) })}</Text>
      </View>

      {visit && (
        <Pressable style={[styles.visit, { bottom: insets.bottom + 24 }]} onPress={visit} accessibilityRole="link">
          <Text style={styles.visitText}>{tr('Visitar')}</Text>
          <ExternalLink color={colors.night} size={18} />
        </Pressable>
      )}
    </Animated.View>
  );
}

/**
 * La ventana del anuncio. Es la misma para todos los de la cola: entre uno y otro
 * no se asoma la app. El reproductor carga aunque la ventana aún no se vea.
 */
function AdWindow({ ad, last, hold, onLoaded, onShown, onDone }: {
  ad: Ad;
  last: boolean;
  hold: boolean;
  onLoaded: () => void;
  onShown: () => void;
  onDone: () => void;
}) {
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const [closingId, setClosingId] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const loaded = loadedId === ad.id;
  const closing = closingId === ad.id;
  // en el navegador el video solo se carga si ya está en pantalla: no se espera
  const playable = loaded || Platform.OS === 'web';
  if (playable && !started) setStarted(true);
  const visible = !hold && started;

  const opacity = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const close = useCallback(() => setClosingId(ad.id), [ad.id]);

  const player = useVideoPlayer(ad.video, (p) => {
    // el navegador no deja que un video con sonido arranque solo
    p.muted = Platform.OS === 'web';
    p.timeUpdateEventInterval = TICK;
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') setLoadedId(ad.id);
    if (status === 'error') close();
  });

  useEffect(() => {
    // en el navegador aún no puede cargar mientras la ventana no se vea
    if (loaded || (hold && Platform.OS === 'web')) return;
    const timeout = setTimeout(close, VIDEO_WAIT);
    return () => clearTimeout(timeout);
  }, [loaded, hold, close]);

  useEffect(() => {
    if (playable) onLoaded();
  }, [playable, onLoaded]);

  useEffect(() => {
    if (!visible) return;
    opacity.set(withTiming(1, { duration: FADE }));
    const timeout = setTimeout(onShown, FADE);
    return () => clearTimeout(timeout);
  }, [visible, onShown, opacity]);

  // se quita cuando termina de desvanecerse; con el último se va la ventana entera
  useEffect(() => {
    if (!closing) return;
    if (last) opacity.set(withTiming(0, { duration: FADE }));
    const timeout = setTimeout(onDone, FADE);
    return () => clearTimeout(timeout);
  }, [closing, last, onDone, opacity]);

  // el botón "atrás" de Android tampoco lo cierra
  return (
    <Modal transparent visible={visible} animationType="none" statusBarTranslucent navigationBarTranslucent
      onRequestClose={() => {}}>
      <Animated.View style={[styles.screen, fade]}>
        <Playback key={ad.id} ad={ad} player={player} loaded={loaded} leaving={closing && !last} onDone={close} />
      </Animated.View>
    </Modal>
  );
}

/**
 * Se monta al abrir la app (o al iniciar sesión) y enseña los anuncios vigentes.
 * `hold`: el splash aún no ha terminado. `onReady`: ya se sabe si hay anuncio (con false, no hay o ya se han visto todos).
 * `onShown`: el anuncio ya tapa lo que hay debajo.
 */
export function AdOverlay({ hold, onReady, onShown }: {
  hold: boolean;
  onReady: (hasAd: boolean) => void;
  onShown: () => void;
}) {
  const [queue, setQueue] = useState<Ad[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.rpc('active_video_ads');
      const ads = await prepare((data ?? []) as Ad[]);
      if (!cancelled) setQueue(ads);
    })().catch(() => {
      if (!cancelled) setQueue([]);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // no hay ninguno (o sin conexión): no se hace esperar
  useEffect(() => {
    if (queue && !queue.length) onReady(false);
  }, [queue, onReady]);

  const ad = queue?.[0];
  const id = ad?.id;
  const loaded = useCallback(() => onReady(true), [onReady]);
  const next = useCallback(() => setQueue((list) => list?.filter((a) => a.id !== id) ?? null), [id]);

  if (!ad) return null;
  return <AdWindow ad={ad} last={queue?.length === 1} hold={hold} onLoaded={loaded} onShown={onShown} onDone={next} />;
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
  visit: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.cyan, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 28,
  },
  visitText: { color: colors.night, fontSize: 16, fontWeight: '800' },
});
