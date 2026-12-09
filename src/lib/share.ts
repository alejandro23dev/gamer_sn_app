import * as Linking from 'expo-linking';
import { Share } from 'react-native';

import { showDialog } from '@/components/Dialog';

/** Abre el menú de compartir del teléfono (desde él también se puede copiar) */
export async function shareText(message: string) {
  try {
    await Share.share({ message });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return; // en web: lo ha cerrado
    // algunos navegadores no tienen menú de compartir
    await showDialog({ title: 'Cópialo y envíalo', message });
  }
}

export function shareProfile(id: string, alias: string) {
  return shareText(
    `¡Agrégame en Nexo Gamer! 🎮\nBusca mi alias «${alias}» en Social > Buscar o abre mi perfil:\n${Linking.createURL(`player/${id}`)}`,
  );
}
