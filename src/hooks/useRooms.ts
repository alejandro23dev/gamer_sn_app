import { useCached } from './useCached';
import { listRooms } from '@/lib/rooms';

/**
 * Las tuyas y las públicas más concurridas; con `search` (en minúsculas), además las que coincidan.
 * Lo último descargado se ve también sin conexión.
 */
export function useRooms(search = '') {
  return useCached(search ? 'rooms-search' : 'rooms', () => listRooms(search), { deps: search });
}
