// El video de una publicación a pantalla completa, con los controles de la app: un toque lo para o lo sigue, la barra de abajo
// se arrastra para ir a otro momento, y arriba están el sonido y cerrar. Lo que no llena el video lo ocupa su portada borrosa. Uno apaisado se puede
// girar, para verlo grande con el teléfono tumbado: la app siempre está en vertical, así que se gira lo que se dibuja y no la pantalla.
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEventListener } from 'expo';
import { VideoView } from 'expo-video';
import { Play, RotateCwSquare, VideoOff, Volume2, VolumeX, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import Animated, {
  Easing, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { Pressy } from './ui';
import { usePostVideo } from '@/hooks/usePostVideo';
import { useAppActive } from '@/lib/autoplay';
import { tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { TICK } from '@/lib/videoPool';
import { useWindow } from '@/lib/windows';

/** Mientras se arrastra la barra, cada cuánto se mueve el video, en milisegundos */
const SCRUB_EVERY = 120;
/** Los márgenes de la barra */
const SIDE = 20;

/** La marca de que una miniatura es un video, donde no se reproduce solo (en el chat). Deja pasar los toques */
export function PlayBadge({ size = 44 }: { size?: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      <View style={[styles.glass, { width: size, height: size, borderRadius: size / 2 }]}>
        {/* el triángulo parece centrado un poco a la derecha */}
        <Play size={size * 0.42} color="#fff" fill="#fff" style={{ marginLeft: size * 0.06 }} />
      </View>
    </View>
  );
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function VideoViewer({ url, cover, muted: silent = false, turned: tilted = false, onViewed, onClose }: {
  url: string;
  cover: string;
  /** empieza sin sonido */
  muted?: boolean;
  /** empieza girado */
  turned?: boolean;
  /** se ha visto lo bastante para contar como visualización */
  onViewed?: () => void;
  onClose: () => void;
}) {
  const safe = useSafeAreaInsets();
  const [turned, setTurned] = useState(tilted);
  const [wide, setWide] = useState(tilted);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  // girado, la izquierda de lo que se dibuja es la parte de arriba del teléfono
  const insets = turned ? { top: safe.right, bottom: safe.left, left: safe.top, right: safe.bottom } : safe;
  const stage: ViewStyle = turned ? {
    position: 'absolute', width: room.height, height: room.width,
    left: (room.width - room.height) / 2, top: (room.height - room.width) / 2, transform: [{ rotate: '90deg' }],
  } : StyleSheet.absoluteFill;
  const front = useAppActive();
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(silent);
  const [started, setStarted] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const width = useRef(1);
  const lastSeek = useRef(0);
  const progress = useSharedValue(0);
  const grab = useSharedValue(0);
  useWindow(true);

  const { player, failed, loading, seek } = usePostVideo(url, { playing: front && !paused && !scrubbing, muted, onViewed });

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (scrubbing || !player.duration) return;
    const next = Math.min(currentTime / player.duration, 1);
    setTime(Math.floor(currentTime));
    setDuration(player.duration);
    // al volver a empezar, la barra salta al principio en vez de retroceder
    progress.set(next < progress.get() ? next : withTiming(next, { duration: TICK * 1000, easing: Easing.linear }));
  });

  function toggle() {
    tap();
    // el teléfono también lo para por su cuenta, por ejemplo al entrar una llamada: manda lo que esté pasando de verdad
    if (!paused && !player.playing && !loading) return player.play();
    setPaused(!paused);
  }

  function scrub(e: GestureResponderEvent, end = false) {
    if (!player.duration) return;
    const { pageX, pageY } = e.nativeEvent;
    const at = Math.min(1, Math.max(0, ((turned ? pageY : pageX) - insets.left - SIDE) / width.current));
    progress.set(at);
    const seconds = at * player.duration;
    setTime(Math.floor(seconds));
    if (!end && Date.now() - lastSeek.current < SCRUB_EVERY) return;
    lastSeek.current = Date.now();
    seek(seconds);
  }

  function release(e: GestureResponderEvent) {
    scrub(e, true);
    grab.set(withTiming(0, { duration: 150 }));
    setScrubbing(false);
  }

  /** Para los lectores de pantalla: cinco segundos adelante o atrás */
  const jump = (seconds: number) => seek(Math.min(Math.max(0, player.currentTime + seconds), player.duration));

  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  const track = useAnimatedStyle(() => ({ height: 4 + grab.get() * 4 }));
  const thumb = useAnimatedStyle(() => ({ left: `${progress.get() * 100}%`, transform: [{ scale: 1 + grab.get() * 0.5 }] }));

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.screen} onLayout={(e) => setRoom(e.nativeEvent.layout)}>
        <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={30}
          onLoad={(e) => setWide(e.source.width > e.source.height)} />
        <View style={[StyleSheet.absoluteFill, styles.veil]} />
        <View style={stage}>
          {failed ? (
            <View className="flex-1 items-center justify-center gap-2">
              <VideoOff size={32} color="#64748b" />
              <Text className="text-sm text-slate-400">{tr('No se pudo cargar el video')}</Text>
            </View>
          ) : (
            <>
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} surfaceType="textureView"
                  fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} allowsVideoFrameAnalysis={false} playsInline
                  onFirstFrameRender={() => setStarted(true)} />
                {!started && (
                  <Animated.View exiting={FadeOut.duration(200)} style={StyleSheet.absoluteFill}>
                    <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="contain" />
                  </Animated.View>
                )}
              </View>

              {/* un toque en cualquier parte lo para o lo sigue */}
              <Pressable style={[StyleSheet.absoluteFill, styles.center]} onPress={toggle} accessibilityRole="button"
                accessibilityLabel={`${tr('Video de la publicación')}. ${paused ? tr('Reproducir') : tr('Pausar')}`}>
                {paused && !scrubbing ? (
                  <Animated.View entering={ZoomIn.duration(160)} exiting={FadeOut.duration(140)} style={[styles.glass, styles.big]}>
                    <Play size={32} color="#fff" fill="#fff" style={{ marginLeft: 5 }} />
                  </Animated.View>
                ) : loading && !scrubbing && <ActivityIndicator size="large" color="#fff" />}
              </Pressable>

              <LinearGradient colors={['#00000000', '#000000b3']} style={[styles.shade, { height: insets.bottom + 120 }]} pointerEvents="none" />
              <View style={[styles.bottom, { paddingBottom: insets.bottom + 14, paddingLeft: insets.left + SIDE, paddingRight: insets.right + SIDE }]} pointerEvents="box-none">
                <View style={styles.times} pointerEvents="none">
                  <Text style={styles.time}>{clock(time)}</Text>
                  <Text style={[styles.time, styles.total]}>{duration ? clock(duration) : ''}</Text>
                </View>
                <View style={styles.bar} onLayout={(e) => { width.current = e.nativeEvent.layout.width; }}
                  accessible accessibilityRole="adjustable" accessibilityLabel={tr('Momento del video')}
                  accessibilityValue={{ min: 0, max: Math.floor(duration), now: time, text: clock(time) }}
                  accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                  onAccessibilityAction={(e) => jump(e.nativeEvent.actionName === 'increment' ? 5 : -5)}
                  onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
                  onResponderGrant={(e) => { setScrubbing(true); grab.set(withTiming(1, { duration: 150 })); scrub(e); }}
                  onResponderMove={scrub} onResponderRelease={release} onResponderTerminate={release}>
                  <Animated.View style={[styles.track, track]} pointerEvents="none">
                    <Animated.View style={[styles.fill, fill]}>
                      <LinearGradient colors={[colors.accent, colors.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                    </Animated.View>
                  </Animated.View>
                  <Animated.View style={[styles.thumb, thumb]} pointerEvents="none" />
                </View>
              </View>
            </>
          )}

          <View style={[styles.top, { top: insets.top + 12, left: insets.left + 16, right: insets.right + 16 }]} pointerEvents="box-none">
            <Pressy label={tr('Cerrar')} onPress={onClose}>
              <View style={[styles.glass, styles.small]}><X size={21} color="#fff" /></View>
            </Pressy>
            {!failed && (
              <View className="flex-row gap-3">
                {wide && (
                  <Pressy label={turned ? tr('Ver en vertical') : tr('Girar el video')} onPress={() => setTurned(!turned)}>
                    <View style={[styles.glass, styles.small]}><RotateCwSquare size={20} color="#fff" /></View>
                  </Pressy>
                )}
                <Pressy label={muted ? tr('Activar el sonido') : tr('Quitar el sonido')} onPress={() => setMuted(!muted)}>
                  <View style={[styles.glass, styles.small]}>
                    {muted ? <VolumeX size={20} color="#fff" /> : <Volume2 size={20} color="#fff" />}
                  </View>
                </Pressy>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: '#000' },
  veil: { backgroundColor: '#00000066' },
  center: { alignItems: 'center', justifyContent: 'center' },
  glass: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#05060f8c', borderWidth: 1, borderColor: '#ffffff2e' },
  big: { width: 76, height: 76, borderRadius: 38 },
  small: { width: 42, height: 42, borderRadius: 21 },
  top: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: '#fff', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  total: { color: '#ffffffa6' },
  // más alta que la línea que se ve, para acertar con el dedo
  bar: { height: 36, justifyContent: 'center' },
  track: { borderRadius: 4, overflow: 'hidden', backgroundColor: '#ffffff40' },
  fill: { height: '100%', borderRadius: 4, overflow: 'hidden' },
  thumb: { position: 'absolute', top: 11, width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: '#fff' },
});
