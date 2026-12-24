// Anuncios internos a pantalla completa, solo video: los crea el administrador (tabla ads).
// No retrasan nada: con la app ya abierta y las publicaciones a la vista se pregunta si hay alguno, se descarga ENTERO por
// detrás y solo entonces sale, uno por cada apertura de la app (rotan; ver active_video_ads en db.sql).
// El usuario no puede cerrarlo: se va solo a los 5 segundos. Si sale de la app, el video, el contador y la barra se paran
// hasta que vuelva. Nunca sale encima de otra ventana, ni mientras se escribe, ni con la app en segundo plano.
// Si el anuncio tiene enlace para este teléfono (iOS o Android), tocar en cualquier parte (o en «Visitar») lo abre.
import { useEventListener } from 'expo';
import * as Linking from 'expo-linking';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { ExternalLink } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Keyboard, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { videoSource } from '@/lib/adVideo';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';
import { onWindows, setAdShowing, windowOpen } from '@/lib/windows';

/** link_ios / link_android: vacíos si en ese sistema el anuncio no lleva a ningún sitio */
type Ad = { id: number; video: string; time: number; link_ios?: string; link_android?: string };

const WEB = Platform.OS === 'web';
/** Lo que dura en pantalla, como máximo. El mismo tope que la tabla ads de db.sql */
const MAX_SECONDS = 5;
/** Si el reproductor no está listo en este tiempo, no hay anuncio */
const VIDEO_WAIT = 8000;
/** Si el teléfono no llega a poner la ventana en este tiempo, tampoco */
const WINDOW_WAIT = 3000;
/** Si el video se queda parado a medias este rato, se cierra: no se puede cerrar a mano */
const STALL = 5000;
/** Lo que tiene que llevar despejada la pantalla para que salga; también lo que tarda iOS en quitar del todo una ventana */
const CALM = 600;
/** Cada cuántos segundos avisa el reproductor de por dónde va */
const TICK = 0.25;
/** Lo que tarda en aparecer y en irse */
const FADE = 450;

/** Lo que se ve del anuncio. `playing`: la ventana ya está puesta y el video, cargado */
function Playback({ ad, player, playing, onDone }: {
  ad: Ad;
  player: VideoPlayer;
  playing: boolean;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const seconds = Math.min(ad.time, MAX_SECONDS);
  const [left, setLeft] = useState(seconds);
  const [away, setAway] = useState(false);
  const progress = useSharedValue(0);

  useEventListener(player, 'playToEnd', onDone);
  // el contador y la barra salen de la posición del video: si este se para, ellos también
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    setLeft(Math.ceil(seconds - currentTime));
    progress.value = withTiming(Math.min(currentTime / seconds, 1), { duration: TICK * 1000, easing: Easing.linear });
  });

  useEffect(() => {
    if (!playing) return;
    supabase.rpc('mark_ad_viewed', { p_id: ad.id }).then(() => {});
    // fuera del anuncio (tienda, navegador u otra app) se para; al volver, sigue donde estaba
    const follow = (state: typeof AppState.currentState) => {
      const out = state === 'background' || state === 'inactive';
      if (out) player.pause();
      else player.play();
      setAway(out);
    };
    follow(AppState.currentState);
    const appState = AppState.addEventListener('change', follow);
    return () => appState.remove();
  }, [playing, ad.id, player]);

  useEffect(() => {
    if (left <= 0) onDone();
  }, [left, onDone]);

  // se vuelve a contar con cada segundo que avanza
  useEffect(() => {
    if (!playing || away) return;
    const timeout = setTimeout(onDone, STALL);
    return () => clearTimeout(timeout);
  }, [playing, away, left, onDone]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  // cada tienda tiene su dirección; en el navegador no hay enlace
  const link = Platform.select({ ios: ad.link_ios, android: ad.link_android });
  // el anuncio sigue abierto y en pausa: al volver a la app termina su tiempo
  const visit = link ? () => { Linking.openURL(link).catch(() => {}); } : undefined;

  return (
    <View style={StyleSheet.absoluteFill}>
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
    </View>
  );
}

/**
 * Pasa a true, y ahí se queda, cuando se puede poner el anuncio: `ready`, y la pantalla lleva un momento despejada
 * (sin otra ventana, sin el teclado y con la app a la vista). Desde entonces lo demás espera a que el anuncio se vaya.
 */
function useTurn(ready: boolean) {
  const [turn, setTurn] = useState(false);

  useEffect(() => {
    if (!ready || turn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      if (AppState.currentState !== 'active' || Keyboard.isVisible() || windowOpen()) return;
      timer = setTimeout(() => {
        setAdShowing(true); // antes de dibujar nada: que no se abra otra ventana entre medias
        setTurn(true);
      }, CALM);
    };
    check();
    const stop = onWindows(check);
    const events = [
      AppState.addEventListener('change', check),
      Keyboard.addListener('keyboardDidShow', check),
      Keyboard.addListener('keyboardDidHide', check),
    ];
    return () => {
      clearTimeout(timer);
      stop();
      events.forEach((event) => event.remove());
    };
  }, [ready, turn]);

  // las ventanas que esperaban salen cuando la del anuncio ya se ha quitado del todo
  useEffect(() => {
    if (!turn) return;
    return () => {
      setTimeout(() => setAdShowing(false), CALM);
    };
  }, [turn]);

  return turn;
}

/** La ventana del anuncio. El reproductor carga antes de que se vea: al aparecer, el video ya está en marcha */
function AdWindow({ ad, free, onDone }: { ad: Ad; free: boolean; onDone: () => void }) {
  const [loaded, setLoaded] = useState(false);
  const [shown, setShown] = useState(false);
  const [closing, setClosing] = useState(false);
  // en el navegador el video solo se carga si ya está en pantalla: no se espera
  const visible = useTurn(free && (loaded || WEB));
  const close = useCallback(() => setClosing(true), []);

  const player = useVideoPlayer(ad.video, (p) => {
    // el navegador no deja que un video con sonido arranque solo
    p.muted = WEB;
    p.timeUpdateEventInterval = TICK;
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') setLoaded(true);
    if (status === 'error') close();
  });

  useEffect(() => {
    if (loaded || (WEB && !visible)) return;
    const timeout = setTimeout(close, VIDEO_WAIT);
    return () => clearTimeout(timeout);
  }, [loaded, visible, close]);

  useEffect(() => {
    if (!visible || shown) return;
    const timeout = setTimeout(close, WINDOW_WAIT);
    return () => clearTimeout(timeout);
  }, [visible, shown, close]);

  // al cerrarse, primero se desvanece y luego se quita
  const opacity = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  useEffect(() => {
    if (shown) opacity.set(withTiming(closing ? 0 : 1, { duration: FADE }));
    if (!closing) return;
    const timeout = setTimeout(onDone, shown ? FADE : 0);
    return () => clearTimeout(timeout);
  }, [shown, closing, onDone, opacity]);

  // el botón "atrás" de Android tampoco lo cierra
  return (
    <Modal transparent visible={visible} animationType="none" statusBarTranslucent navigationBarTranslucent
      onShow={() => setShown(true)} onRequestClose={() => {}}>
      <Animated.View style={[styles.screen, fade]}>
        <Playback ad={ad} player={player} playing={loaded && shown && !closing} onDone={close} />
      </Animated.View>
    </Modal>
  );
}

/**
 * Se monta cuando ya se ven las publicaciones, y solo si el jugador no es PRO: a un PRO no se le buscan anuncios. `free`: no hay nada de la app por delante (splash, recorrido…).
 * `onDone`: se acabó, haya habido anuncio o no.
 */
export function AdOverlay({ free, onDone }: { free: boolean; onDone: () => void }) {
  const [ad, setAd] = useState<Ad | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.rpc('active_video_ads');
      if (cancelled) return; // se ha hecho PRO o ha salido: no se descarga nada
      const next = (data as Ad[] | null)?.[0];
      // sin límite de tiempo: nadie está esperando. Si falla, no hay anuncio hasta la próxima vez
      const ready = next && { ...next, video: await videoSource(next.video) };
      if (cancelled) return;
      if (ready) setAd(ready);
      else onDone();
    })().catch(() => {
      if (!cancelled) onDone();
    });
    return () => {
      cancelled = true;
    };
  }, [onDone]);

  return ad && <AdWindow ad={ad} free={free} onDone={onDone} />;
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
