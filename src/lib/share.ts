import { Share } from 'react-native';

import { showDialog } from '@/components/Dialog';
import { tr } from './i18n';

/** Abre el menú de compartir del teléfono (desde él también se puede copiar) */
export async function shareText(message: string) {
  try {
    await Share.share({ message });
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return; // en web: lo ha cerrado
    // algunos navegadores no tienen menú de compartir
    await showDialog({ title: tr('Cópialo y envíalo'), message });
  }
}
