// El reproductor del video de una publicación en el muro (useFeedVideo, en InlineVideo.tsx) y a pantalla completa (usePostVideo, en VideoViewer.tsx).
// Sigue por donde iba: al abrirlo grande, al cerrarlo y al volver a pasar por él.
import { useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';

import { videoSource } from '@/lib/adVideo';
import type { Trim } from '@/lib/trim';
import { TICK, holdPlayer, videoPlayer } from '@/lib/videoPool';

/** Por dónde va cada video, en segundos */
const positions = new Map<string, number>();

/** Por dónde seguir. undefined: desde el principio */
function resumeAt(url: string, trim?: Trim) {
  const at = positions.get(url);
  return trim && (at === undefined || at < trim.start || at >= trim.end) ? trim.start : at;
}

// el reproductor es un objeto nativo: se cambia aquí y no en los componentes
const jump = (player: VideoPlayer, seconds: number) => { player.currentTime = seconds; };
const mute = (player: VideoPlayer, muted: boolean) => {
  player.muted = muted;
  // sin sonido no corta la música que el jugador tenga puesta
  player.audioMixingMode = muted ? 'mixWithOthers' : 'auto';
};

type Options = {
  /** tiene que estar en marcha */
  playing: boolean;
  muted: boolean;
  /** solo ese trozo */
  trim?: Trim;
};

/** Con mala conexión, lo que se espera antes de volver a pedirlo */
const RETRY_WAIT = 1500;

/** En el muro: con el reproductor que ya estaba cargando ese video, si lo había. Al acabar se para (`ended`). `url` no puede cambiar (InlineVideo lleva `key`) */
export function useFeedVideo(url: string, options: Options) {
  const [player] = useState(() => videoPlayer(url, resumeAt(url, options.trim)));
  useEffect(() => holdPlayer(url), [url]);
  return usePlayback(player, url, options, true);
}

/** A pantalla completa, con uno propio y en bucle. No deja que la pantalla se apague */
export function usePostVideo(url: string, options: Options) {
  const player = useVideoPlayer({ uri: url, useCaching: url.startsWith('http') }, (p) => {
    p.loop = true;
    p.timeUpdateEventInterval = TICK;
    p.bufferOptions = { minBufferForPlayback: 0.5 }; // en segundos: lo que ya se vio en el muro está en la caché
    mute(p, options.muted);
    const at = resumeAt(url, options.trim);
    if (at) p.currentTime = at;
  });
  return usePlayback(player, url, options);
}

/** `once`: al acabar se para, en vez de volver a empezar */
function usePlayback(player: VideoPlayer, url: string, { playing: asked, muted, trim }: Options, once = false) {
  const [ended, setEnded] = useState(false);
  const playing = asked && !ended;
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const tries = useRef(0);
  const alive = useRef(true);
  const wanted = useRef(playing);
  const range = useRef(trim);
  const remote = url.startsWith('http');

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    range.current = trim;
  }, [trim]);

  useEffect(() => mute(player, muted), [player, muted]);

  useEffect(() => {
    wanted.current = playing;
    if (!playing) return player.pause();
    // al cerrar la pantalla completa, el del muro sigue por donde iba el grande
    const at = resumeAt(url, range.current) ?? 0;
    const over = player.duration > 0 && player.currentTime >= player.duration - 0.2; // se quedó al final: si no se mueve, no arranca
    if (over || Math.abs(player.currentTime - at) > 1) jump(player, at);
    player.play();
  }, [player, playing, url]);

  /** Ir a otro momento del video */
  function seek(seconds: number) {
    positions.set(url, seconds);
    jump(player, seconds);
  }

  function finish() {
    if (!once || !wanted.current) return;
    wanted.current = false;
    positions.delete(url); // la próxima vez, desde el principio
    setEnded(true);
  }

  /** Volver a verlo desde el principio */
  function replay() {
    positions.delete(url);
    jump(player, trim?.start ?? 0);
    setEnded(false);
  }

  useEventListener(player, 'playToEnd', finish);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!wanted.current) return;
    if (once && trim && currentTime >= trim.end) return finish();
    if (trim && (currentTime >= trim.end || currentTime < trim.start - 0.5)) return seek(trim.start);
    positions.set(url, currentTime);
  });

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setLoading(false);
  });

  useEventListener(player, 'statusChange', async ({ status }) => {
    setLoading(status === 'loading');
    if (status !== 'error') return;
    if (tries.current >= 2 || !remote) return setFailed(true);
    // Primero puede ser un corte: se espera un poco y se pide otra vez (lo ya descargado está en la caché). Si vuelve a fallar, se descarga
    // entero, que iOS solo reproduce desde internet si el servidor sabe enviarlo a trozos
    const first = tries.current++ === 0;
    const at = resumeAt(url, range.current);
    setLoading(true); // para quien lo mira sigue cargando
    try {
      if (first) await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT));
      const source = first ? { uri: url, useCaching: true } : await videoSource(url);
      if (!alive.current) return;
      await player.replaceAsync(source);
      if (!alive.current) return;
      if (at) jump(player, at);
      if (wanted.current) player.play();
    } catch {
      if (alive.current) setFailed(true);
    }
  });

  return {
    player, failed, seek, replay, ended,
    /** tendría que estar en marcha, pero le faltan datos */
    loading: loading && playing,
  };
}
