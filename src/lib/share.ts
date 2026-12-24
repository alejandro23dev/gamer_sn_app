import { Share } from 'react-native';

import { showDialog } from '@/components/Dialog';
import { tr } from './i18n';
import { openWindow } from './windows';

/** Abre el menú de compartir del teléfono (desde él también se puede copiar) */
export async function shareText(message: string) {
  const closed = openWindow();
  try {
    await Share.share({ message });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return; // en web: lo ha cerrado
    // algunos navegadores no tienen menú de compartir
    await showDialog({ title: tr('Cópialo y envíalo'), message });
  } finally {
    closed();
  }
}
