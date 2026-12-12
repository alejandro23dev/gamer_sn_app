// Sonidos de notificación que el jugador puede elegir. Cada .wav de assets/sounds tiene que estar
// también en app.json (plugin expo-notifications): así va dentro de la app instalada.
export const SOUNDS = [
  { id: 'players', name: 'Players', detail: 'El sonido de la app', file: require('../../assets/sounds/players.wav') },
  { id: 'cristal', name: 'Cristal', detail: 'Campana limpia y brillante', file: require('../../assets/sounds/cristal.wav') },
  { id: 'nivel', name: 'Subida de nivel', detail: 'Arpegio de victoria', file: require('../../assets/sounds/nivel.wav') },
  { id: 'pulso', name: 'Pulso', detail: 'Suave y discreto', file: require('../../assets/sounds/pulso.wav') },
  { id: 'retro', name: 'Retro', detail: 'Consola de 8 bits', file: require('../../assets/sounds/retro.wav') },
  { id: 'radar', name: 'Radar', detail: 'Ping con eco', file: require('../../assets/sounds/radar.wav') },
  { id: 'default', name: 'Del sistema', detail: 'El que usa tu teléfono', file: null },
] as const;

export type SoundId = (typeof SOUNDS)[number]['id'];

const KEY = 'notification-sound';

/** La elección es de este teléfono */
export function readSound(): SoundId {
  const saved = localStorage.getItem(KEY);
  return SOUNDS.find((s) => s.id === saved)?.id ?? 'players';
}

export function saveSound(id: SoundId) {
  localStorage.setItem(KEY, id);
}
