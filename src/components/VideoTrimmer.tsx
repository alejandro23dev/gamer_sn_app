// Recortar un video antes de publicarlo: se ve en bucle el trozo elegido y debajo, sobre sus imágenes, se arrastran el principio, el
// final o el trozo entero. Aquí no se corta nada: el corte se hace al comprimirlo para subirlo (lib/video.ts).
import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { VideoView, type VideoThumbnail } from 'expo-video';
import { Check, Play, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { Pressy } from './ui';
import { usePostVideo } from '@/hooks/usePostVideo';
import { useAppActive } from '@/lib/autoplay';
import { tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import { dragTrim, type Trim } from '@/lib/trim';
import { MAX_VIDEO_SECONDS } from '@/lib/video';
import { TICK } from '@/lib/videoPool';
import { useWindow } from '@/lib/windows';

const SIDE = 28;
const STRIP = 58;
/** El ancho de los tiradores y lo cerca que hay que tocar para cogerlos */
const HANDLE = 16;
const REACH = 26;
const IMAGES = 8;
/** Mientras se arrastra, cada cuánto se mueve el video, en milisegundos */
const SEEK_EVERY = 120;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${(Math.floor(seconds * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`;

export function VideoTrimmer({ url, cover, duration, trim, onDone, onClose }: {
  url: string;
  cover: string;
  duration: number;
  trim?: Trim;
  onDone: (trim: Trim) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const front = useAppActive();
  const [range, setRange] = useState<Trim>(trim ?? { start: 0, end: Math.min(duration, MAX_VIDEO_SECONDS) });
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const [width, setWidth] = useState(0);
  const [images, setImages] = useState<VideoThumbnail[]>([]);
  const [part, setPart] = useState<'start' | 'end' | 'all' | null>(null);
  const grabbed = useRef({ x: 0, range, part: 'all' as 'start' | 'end' | 'all' });
  const lastSeek = useRef(0);
  const head = useSharedValue(range.start / duration);
  useWindow(true);

  const { player, loading, seek } = usePostVideo(url, { playing: front && !paused && !part, muted: false, trim: range });

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (part) return;
    const next = Math.min(currentTime / duration, 1);
    head.set(next < head.get() ? next : withTiming(next, { duration: TICK * 1000, easing: Easing.linear }));
  });

  // las imágenes de la tira. Si el teléfono no puede sacarlas, se recorta igual sobre la portada
  useEffect(() => {
    if (!started) return;
    let gone = false;
    const times = Array.from({ length: IMAGES }, (_, i) => ((i + 0.5) / IMAGES) * duration);
    (async () => {
      const list = await player.generateThumbnailsAsync(times, { maxWidth: 160, maxHeight: 160 });
      if (!gone) setImages(list);
    })().catch((e) => { if (__DEV__) console.warn('[recortar] sin imágenes:', e); });
    return () => {
      gone = true;
    };
  }, [player, started, duration]);

  const xOf = (seconds: number) => (seconds / duration) * width;

  function grab(e: GestureResponderEvent) {
    const x = e.nativeEvent.pageX;
    const toStart = Math.abs(x - SIDE - xOf(range.start));
    const toEnd = Math.abs(x - SIDE - xOf(range.end));
    const next = Math.min(toStart, toEnd) > REACH ? 'all' : toStart < toEnd ? 'start' : 'end';
    grabbed.current = { x, range, part: next };
    setPart(next);
    tap();
  }

  function drag(e: GestureResponderEvent) {
    const from = grabbed.current;
    const delta = ((e.nativeEvent.pageX - from.x) / (width || 1)) * duration;
    const next = dragTrim(from.range, from.part, delta, duration, MAX_VIDEO_SECONDS);
    setRange(next);
    if (Date.now() - lastSeek.current < SEEK_EVERY) return;
    lastSeek.current = Date.now();
    // se ve por dónde se está cortando
    seek(from.part === 'end' ? next.end : next.start);
  }

  function release() {
    head.set(range.start / duration);
    seek(range.start);
    setPart(null);
  }

  /** Para los lectores de pantalla: medio segundo adelante o atrás */
  const nudge = (which: 'start' | 'end', action: string) =>
    setRange(dragTrim(range, which, action === 'increment' ? 0.5 : -0.5, duration, MAX_VIDEO_SECONDS));

  const left = xOf(range.start);
  const right = xOf(range.end);
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: head.get() * width }] }));

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }]}>
        <View className="flex-row items-center justify-between px-4 pb-3">
          <Pressy label={tr('Cancelar')} onPress={onClose}>
            <View className="h-10 w-10 items-center justify-center rounded-full bg-white/10"><X size={21} color="#fff" /></View>
          </Pressy>
          <Text className="text-lg font-black text-white">{tr('Recortar el video')}</Text>
          <Pressy label={tr('Listo')} onPress={() => onDone(range)}>
            <View className="h-10 flex-row items-center gap-1.5 rounded-full bg-indigo-500 px-4">
              <Check size={18} color="#fff" strokeWidth={3} />
              <Text className="text-base font-bold text-white">{tr('Listo')}</Text>
            </View>
          </Pressy>
        </View>

        <Pressable style={{ flex: 1, overflow: 'hidden' }} onPress={() => setPaused(!paused)} accessibilityRole="button"
          accessibilityLabel={paused ? tr('Reproducir') : tr('Pausar')}>
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} surfaceType="textureView"
              fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} allowsVideoFrameAnalysis={false} playsInline
              onFirstFrameRender={() => setStarted(true)} />
            {!started && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="contain" />}
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              {paused && !part ? (
                <View style={styles.play}><Play size={26} color="#fff" fill="#fff" style={{ marginLeft: 4 }} /></View>
              ) : loading && !part && <ActivityIndicator size="large" color="#fff" />}
            </View>
          </View>
        </Pressable>

        <View className="flex-row items-center justify-between pb-2 pt-4" style={{ paddingHorizontal: SIDE }}>
          <Text style={styles.time}>{clock(range.start)}</Text>
          <Text className="text-sm font-black text-cyan-300">{tr('{n} s', { n: (range.end - range.start).toFixed(1) })}</Text>
          <Text style={styles.time}>{clock(range.end)}</Text>
        </View>

        <View style={styles.touch} onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
          onResponderGrant={grab} onResponderMove={drag} onResponderRelease={release} onResponderTerminate={release}>
          <View style={styles.strip} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="none">
            <View style={styles.images}>
              {Array.from({ length: IMAGES }, (_, i) => (
                <Image key={i} source={images[i] ?? { uri: cover }} style={{ flex: 1, height: STRIP }} contentFit="cover" />
              ))}
              {/* lo que se quita, a oscuras */}
              <View style={[styles.out, { left: 0, width: left }]} />
              <View style={[styles.out, { left: right, right: 0 }]} />
            </View>
            <Animated.View style={[styles.head, line]} />
            <View style={[styles.frame, { left: left - HANDLE, width: right - left + HANDLE * 2 }]} />
          </View>
          {(['start', 'end'] as const).map((which) => (
            <View key={which} style={[styles.handle, which === 'start' ? styles.first : styles.last,
              { left: SIDE + (which === 'start' ? left - HANDLE : right) }]}
              accessible accessibilityRole="adjustable" accessibilityLabel={which === 'start' ? tr('Principio del video') : tr('Final del video')}
              accessibilityValue={{ text: clock(range[which]) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => nudge(which, e.nativeEvent.actionName)}>
              <View style={styles.grip} />
            </View>
          ))}
        </View>
        <Text className="px-6 pt-3 text-center text-xs text-slate-400">
          {duration > MAX_VIDEO_SECONDS
            ? tr('Elige el trozo que quieres publicar: hasta {n} segundos.', { n: MAX_VIDEO_SECONDS })
            : tr('Arrastra los extremos para quitar lo que sobre.')}
        </Text>
      </View>
    </Modal>
  );
}

const WHITE = '#f8fafc';
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060f' },
  center: { alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#05060f8c', borderWidth: 1, borderColor: '#ffffff2e',
  },
  time: { color: '#cbd5e1', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  // más alta que la tira, para acertar con el dedo
  touch: { paddingHorizontal: SIDE, paddingVertical: 8 },
  strip: { height: STRIP },
  images: { flexDirection: 'row', height: STRIP, borderRadius: 6, overflow: 'hidden', backgroundColor: '#ffffff14' },
  out: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#05060fb8' },
  frame: { position: 'absolute', top: -3, bottom: -3, borderRadius: 12, borderWidth: 3, borderColor: WHITE },
  handle: { position: 'absolute', top: 5, width: HANDLE, height: STRIP + 6, alignItems: 'center', justifyContent: 'center', backgroundColor: WHITE },
  first: { borderTopLeftRadius: 12, borderBottomLeftRadius: 12 },
  last: { borderTopRightRadius: 12, borderBottomRightRadius: 12 },
  grip: { width: 3, height: 20, borderRadius: 2, backgroundColor: '#6366f1' },
  head: { position: 'absolute', top: 0, bottom: 0, left: -1, width: 2, backgroundColor: '#22d3ee' },
});
