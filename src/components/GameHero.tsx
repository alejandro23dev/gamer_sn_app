// Cabecera del juego: la foto mientras carga y, encima de su sitio, el trailer oficial en bucle
import { useEventListener } from 'expo';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { Volume2, VolumeX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { GameArt } from './GameArt';
import { Pressy } from './ui';
import { useOnline } from '@/hooks/useNetwork';
import { colors } from '@/lib/theme';
import type { Game } from '@/lib/types';
import { tr } from '@/lib/i18n';

const MUTED_KEY = 'trailer-muted';

type TrailerProps = { url: string; muted: boolean; onPlaying: () => void; onError: () => void };

// el reproductor es un objeto nativo, no estado de React: se cambia fuera del componente
function setSound(player: VideoPlayer, muted: boolean) {
  player.muted = muted;
}

/** Solo el video, sin los controles del reproductor */
function Trailer({ url, muted, onPlaying, onError }: TrailerProps) {
  const focused = useIsFocused();
  // con sonido pausa la música que hubiera; silenciado la deja seguir (modo 'auto', el de siempre)
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = muted;
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError();
  });

  useEffect(() => {
    setSound(player, muted);
  }, [muted, player]);

  // se para al abrir otra pantalla encima y sigue al volver, también desde segundo plano
  useEffect(() => {
    if (!focused) {
      player.pause();
      return;
    }
    player.play();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') player.play();
    });
    return () => appState.remove();
  }, [focused, player]);

  return (
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false}
      fullscreenOptions={{ enable: false }} allowsPictureInPicture={false} playsInline
      // en Android, para que la foto y el degradado puedan ir por encima
      surfaceType="textureView" onFirstFrameRender={onPlaying} />
  );
}

export function GameHero({ game }: { game: Game }) {
  const online = useOnline();
  const url = game.trailer_url;
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // lo que elija vale para los demás juegos; la primera vez, con sonido
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTED_KEY) === '1');
  const show = !!url && online && failed !== url;
  const ready = show && playing === url;
  const Icon = muted ? VolumeX : Volume2;

  function toggleSound() {
    localStorage.setItem(MUTED_KEY, muted ? '0' : '1');
    setMuted(!muted);
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {show && (
          <Trailer key={url} url={url} muted={muted}
            onPlaying={() => setPlaying(url)} onError={() => setFailed(url)} />
        )}
        {/* la foto tapa el video hasta que hay imagen; si falla o no hay conexión, se queda */}
        {!ready && (
          <Animated.View exiting={FadeOut.duration(400)} style={StyleSheet.absoluteFill}>
            <GameArt game={game} wide radius={0} />
          </Animated.View>
        )}
        <LinearGradient colors={['#05060f55', '#05060f00', colors.night]} style={StyleSheet.absoluteFill} />
      </View>
      {/* por encima del degradado, para que no lo oscurezca */}
      {ready && (
        <Animated.View entering={FadeIn.duration(250)} style={{ position: 'absolute', right: 16, bottom: 12 }}>
          <Pressy label={muted ? tr('Activar sonido') : tr('Silenciar')} onPress={toggleSound}
            className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
            <Icon color="#fff" size={20} />
          </Pressy>
        </Animated.View>
      )}
    </View>
  );
}
