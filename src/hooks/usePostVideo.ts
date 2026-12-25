// El reproductor del video de una publicación, el mismo en el muro (InlineVideo.tsx) y a pantalla completa (VideoViewer.tsx).
// Sigue por donde iba: al abrirlo grande, al cerrarlo y al volver a pasar por él.
import { useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';

import { videoSource } from '@/lib/adVideo';
import type { Trim } from '@/lib/trim';

/** Por dónde va cada video, en segundos */
const positions = new Map<string, number>();
/** Cada cuántos segundos avisa el reproductor de por dónde va */
export const TICK = 0.25;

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

/** `playing`: tiene que estar en marcha. `inline`: en el muro, donde gasta menos datos y deja que la pantalla se apague. `trim`: solo ese trozo, en bucle */
export function usePostVideo(url: string, { playing, muted, inline = false, trim }: {
  playing: boolean;
  muted: boolean;
  inline?: boolean;
  trim?: Trim;
}) {
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const retried = useRef(false);
  const alive = useRef(true);
  const wanted = useRef(playing);
  const range = useRef(trim);
  const remote = url.startsWith('http');

  const player = useVideoPlayer({ uri: url, useCaching: remote }, (p) => {
    p.loop = true;
    p.timeUpdateEventInterval = TICK;
    p.keepScreenOnWhilePlaying = !inline;
    if (inline) p.bufferOptions = { preferredForwardBufferDuration: 10 };
    mute(p, muted);
    const at = resumeAt(url, trim);
    if (at) p.currentTime = at;
  });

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
    const at = resumeAt(url, range.current);
    if (at !== undefined && Math.abs(player.currentTime - at) > 1) jump(player, at);
    player.play();
  }, [player, playing, url]);

  /** Ir a otro momento del video */
  function seek(seconds: number) {
    positions.set(url, seconds);
    jump(player, seconds);
  }

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!wanted.current) return;
    if (trim && (currentTime >= trim.end || currentTime < trim.start - 0.5)) return seek(trim.start);
    positions.set(url, currentTime);
  });

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setLoading(false);
  });

  useEventListener(player, 'statusChange', async ({ status }) => {
    setLoading(status === 'loading');
    if (status !== 'error') return;
    if (retried.current || !remote) return setFailed(true);
    // iOS solo reproduce desde internet si el servidor sabe enviarlo a trozos: si no puede, se descarga entero y se vuelve a probar
    retried.current = true;
    try {
      const file = await videoSource(url);
      if (!alive.current) return;
      await player.replaceAsync(file);
      if (alive.current && wanted.current) player.play();
    } catch {
      if (alive.current) setFailed(true);
    }
  });

  return { player, failed, loading, seek };
}
