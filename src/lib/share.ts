import * as Clipboard from 'expo-clipboard';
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

/** El alias es único: con él basta para encontrar a alguien. Se copia y se abre el menú de compartir */
export async function shareProfile(alias: string) {
  await Clipboard.setStringAsync(alias).catch(() => {}); // si no deja, queda el menú de compartir
  await shareText(alias);
}
