// Sonidos dentro del chat: una burbuja que revienta al recibir y algo que se va al enviar.
// Son distintos de los de las notificaciones (sounds.ts), que se eligen y suenan con la app cerrada.
// expo-video también reproduce audio: no hace falta otra librería (igual que en SoundSetting).
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useCallback } from 'react';

const RECEIVED = require('../../assets/chat/recibido.wav');
const SENT = require('../../assets/chat/enviado.wav');

/** Lo común a los sonidos cortos de la app (también el de Toast.tsx) */
export function prepare(player: VideoPlayer) {
  // no corta la música ni el podcast que el jugador tenga puesto; con el móvil en silencio no suena
  player.audioMixingMode = 'mixWithOthers';
  player.volume = 0.8;
}

export function useChatSounds() {
  const received = useVideoPlayer(RECEIVED, prepare);
  const sent = useVideoPlayer(SENT, prepare);

  const playReceived = useCallback(() => {
    try { received.replay(); } catch (e) { console.log('Sonido del chat:', e); }
  }, [received]);
  const playSent = useCallback(() => {
    try { sent.replay(); } catch (e) { console.log('Sonido del chat:', e); }
  }, [sent]);

  return { playReceived, playSent };
}
