import { useCached } from './useCached';
import { EVENTS, HISTORY, eventList, listEvents, pastEvents, type GameEvent } from '@/lib/events';

/** Tus eventos. Lo último descargado se ve también sin conexión. Sin `enabled` no se piden */
export function useEvents(every?: number, enabled = true) {
  const cached = useCached(EVENTS, listEvents, { every, enabled });
  // lo guardado en el teléfono puede tener la forma antigua
  return { ...cached, data: cached.data == null ? cached.data : eventList(cached.data) };
}

/** Los que ya pasaron. Casi no cambian: solo se piden con `enabled` y cada 5 minutos */
export const useEventHistory = (enabled: boolean) => useCached<GameEvent[]>(HISTORY, pastEvents, { every: 300000, enabled });
