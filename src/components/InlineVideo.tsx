// El video de una publicación dentro del muro: se reproduce solo y sin sonido cuando es el que está a la vista. Al acabar se para.
// Un toque lo para o lo sigue, y dejarlo pulsado lo abre a pantalla completa. Mientras no le toca (o no ha cargado) se ve la portada.
// Solo se reproduce uno a la vez; los dos siguientes esperan con su principio ya cargado (lib/videoPool.ts).
import { Image } from 'expo-image';
import { useEventListener } from 'expo';
import { useIsFocused } from 'expo-router';
import { VideoView } from 'expo-video';
import { RotateCcw, Volume2, VolumeX, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { PlayLoader } from './PlayLoader';
import { Text } from './Text';
import { PlayBadge } from './VideoViewer';
import { useFeedVideo } from '@/hooks/usePostVideo';
import { setFeedSound, useAppActive, useAutoplay, useCovered, useFeedSound } from '@/lib/autoplay';
import { longPress, tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import type { Trim } from '@/lib/trim';

type Props = {
  url: string;
  cover: string;
  /** el trozo que se reproduce, si no es entero */
  trim?: Trim;
  /** al dejarlo pulsado */
  onOpen: () => void;
  openHint: string;
  /** va entre el video y el botón del sonido, y se ve siempre */
  children?: ReactNode;
};

/** Toda la superficie del video, que recibe los toques */
function Touch({ label, hint, onPress, onOpen }: { label: string; hint: string; onPress: () => void; onOpen: () => void }) {
  return (
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={`${tr('Video de la publicación')}. ${label}`}
      accessibilityHint={hint} onPress={() => { tap(); onPress(); }} onLongPress={() => { longPress(); onOpen(); }} />
  );
}

/** Mientras carga o espera datos: el triángulo. Tarda un momento en salir, que con buena conexión sería un parpadeo */
function Loading() {
  return (
    <Animated.View entering={FadeIn.delay(300).duration(150)} exiting={FadeOut.duration(140)} style={[StyleSheet.absoluteFill, styles.center]}
      pointerEvents="none" accessible accessibilityRole="progressbar" accessibilityLabel={tr('Cargando el video…')}>
      <View style={styles.loader}><PlayLoader size={50} /></View>
    </Animated.View>
  );
}

/** Un botón en medio del video, a oscuras: volver a verlo o a intentarlo */
function Middle({ text, icon: Icon, onPress }: { text: string; icon: LucideIcon; onPress: () => void }) {
  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} style={[StyleSheet.absoluteFill, styles.center, styles.dark]}
      pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={text} hitSlop={12} style={styles.middle} onPress={() => { tap(); onPress(); }}>
        <Icon size={19} color="#fff" strokeWidth={2.5} />
        <Text className="text-base font-bold text-white">{text}</Text>
      </Pressable>
    </Animated.View>
  );
}

function Playing({ url, cover, trim, onOpen, openHint, children, onRetry }: Props & { onRetry: () => void }) {
  const sound = useFeedSound();
  const front = useAppActive();
  const covered = useCovered();
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const { player, failed, loading, ended, replay } = useFeedVideo(url, { playing: front && !covered && !paused, muted: !sound, trim });

  // por si el teléfono no avisa del primer fotograma de uno que ya estaba cargado: si avanza, se está viendo
  const last = useRef<number>(undefined);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (started || !player.playing) return;
    if (last.current !== undefined && currentTime > last.current) setStarted(true);
    last.current = currentTime;
  });

  function toggle() {
    if (ended) return replay();
    // el teléfono también lo para por su cuenta, por ejemplo al entrar una llamada
    if (!paused && started && !player.playing && player.status === 'readyToPlay') return player.play();
    setPaused(!paused);
  }

  if (failed) {
    // se queda la portada
    return (
      <>
        {children}
        <Touch label={tr('Reintentar')} hint={openHint} onPress={onRetry} onOpen={onOpen} />
        <Middle text={tr('Reintentar')} icon={RotateCcw} onPress={onRetry} />
      </>
    );
  }
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false}
          // en Android, para que lo demás pueda ir por encima
          surfaceType="textureView"
          fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} allowsVideoFrameAnalysis={false} playsInline
          onFirstFrameRender={() => setStarted(true)} />
        {!started && (
          <Animated.View exiting={FadeOut.duration(120)} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Animated.View>
        )}
      </View>
      {children}
      {loading && <Loading />}
      {paused && !ended && (
        <Animated.View entering={ZoomIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill} pointerEvents="none">
          <PlayBadge size={60} />
        </Animated.View>
      )}
      <Touch label={ended ? tr('Volver a ver') : paused ? tr('Reproducir') : tr('Pausar')} hint={openHint} onPress={toggle} onOpen={onOpen} />
      {ended && <Middle text={tr('Volver a ver')} icon={RotateCcw} onPress={replay} />}
      <Pressable accessibilityRole="button" accessibilityLabel={sound ? tr('Quitar el sonido') : tr('Activar el sonido')}
        hitSlop={10} style={styles.sound} onPress={() => { tap(); setFeedSound(!sound); }}>
        {sound ? <Volume2 size={17} color="#fff" /> : <VolumeX size={17} color="#fff" />}
      </Pressable>
    </>
  );
}

/** Va encima de la portada `cover`, que es quien da el tamaño. `enabled`: se puede reproducir */
export function InlineVideo({ enabled = true, ...video }: Props & { enabled?: boolean }) {
  const view = useRef<ComponentRef<typeof View>>(null);
  const [attempt, setAttempt] = useState(0); // al reintentar se empieza con otro reproductor
  const { active, play } = useAutoplay(view, useIsFocused() && enabled, video.url);
  return (
    <View ref={view} collapsable={false} style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents={enabled ? 'box-none' : 'none'}>
      {active ? <Playing key={`${attempt} ${video.url}`} {...video} onRetry={() => setAttempt(attempt + 1)} /> : (
        <>
          {video.children}
          <Touch label={tr('Reproducir')} hint={video.openHint} onPress={play} onOpen={video.onOpen} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  dark: { backgroundColor: '#05060f73' },
  loader: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: '#05060fa6' },
  middle: {
    flexDirection: 'row', alignItems: 'center', gap: 9, height: 48, paddingHorizontal: 20, borderRadius: 24,
    backgroundColor: '#05060fb3', borderWidth: 1, borderColor: '#ffffff40',
  },
  sound: {
    position: 'absolute', right: 12, bottom: 12, width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#05060f8c',
  },
});
