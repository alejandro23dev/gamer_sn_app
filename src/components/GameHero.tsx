// Cabecera del juego: la foto mientras carga y, encima de su sitio, el trailer oficial en bucle
import { useEventListener } from 'expo';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

import { GameArt } from './GameArt';
import { useOnline } from '@/hooks/useNetwork';
import type { Game } from '@/lib/types';

/** Solo el video: sin controles, sin sonido y sin responder a toques */
function Trailer({ url, onPlaying, onError }: { url: string; onPlaying: () => void; onError: () => void }) {
  const focused = useIsFocused();
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers'; // no corta la música que esté sonando
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError();
  });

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
  const show = !!url && online && failed !== url;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {show && <Trailer key={url} url={url} onPlaying={() => setPlaying(url)} onError={() => setFailed(url)} />}
      {/* la foto tapa el video hasta que hay imagen; si falla o no hay conexión, se queda */}
      {(!show || playing !== url) && (
        <Animated.View exiting={FadeOut.duration(400)} style={StyleSheet.absoluteFill}>
          <GameArt game={game} wide radius={0} />
        </Animated.View>
      )}
    </View>
  );
}
