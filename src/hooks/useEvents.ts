import { useCached } from './useCached';
import { EVENTS, eventList, listEvents } from '@/lib/events';

/** Tus eventos. Lo último descargado se ve también sin conexión */
export function useEvents(every?: number) {
  const cached = useCached(EVENTS, listEvents, { every });
  // lo guardado en el teléfono puede tener la forma antigua
  return { ...cached, data: cached.data == null ? cached.data : eventList(cached.data) };
}
