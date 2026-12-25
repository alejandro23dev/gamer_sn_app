// El video de una publicación dentro del muro: se reproduce solo, en bucle y sin sonido, cuando es el que está a la vista.
// Un toque lo para o lo sigue, y dejarlo pulsado lo abre a pantalla completa. Mientras no le toca (o no ha cargado) se ve la portada.
// Solo hay un reproductor a la vez: los demás no gastan datos ni batería.
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { VideoView } from 'expo-video';
import { Volume2, VolumeX } from 'lucide-react-native';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';

import { PlayBadge } from './VideoViewer';
import { usePostVideo } from '@/hooks/usePostVideo';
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

function Playing({ url, cover, trim, onOpen, openHint, children }: Props) {
  const sound = useFeedSound();
  const front = useAppActive();
  const covered = useCovered();
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const { player, failed } = usePostVideo(url, { playing: front && !covered && !paused, muted: !sound, inline: true, trim });

  function toggle() {
    // el teléfono también lo para por su cuenta, por ejemplo al entrar una llamada
    if (!paused && started && !player.playing && player.status === 'readyToPlay') return player.play();
    setPaused(!paused);
  }

  if (failed) {
    // se queda la portada; a pantalla completa se explica
    return <>{children}<Touch label={tr('Reproducir')} hint={openHint} onPress={onOpen} onOpen={onOpen} /></>;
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
          <Animated.View exiting={FadeOut.duration(200)} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Animated.View>
        )}
      </View>
      {children}
      {paused && (
        <Animated.View entering={ZoomIn.duration(160)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill} pointerEvents="none">
          <PlayBadge size={60} />
        </Animated.View>
      )}
      <Touch label={paused ? tr('Reproducir') : tr('Pausar')} hint={openHint} onPress={toggle} onOpen={onOpen} />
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
  const { active, play } = useAutoplay(view, useIsFocused() && enabled);
  return (
    <View ref={view} collapsable={false} style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents={enabled ? 'box-none' : 'none'}>
      {active ? <Playing key={video.url} {...video} /> : (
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
  sound: {
    position: 'absolute', right: 12, bottom: 12, width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#05060f8c',
  },
});
