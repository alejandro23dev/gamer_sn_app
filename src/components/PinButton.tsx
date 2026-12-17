// Chincheta para anclar o desanclar un amigo o una conversación (máximo MAX_PINNED de cada)
import { Pin, PinOff } from 'lucide-react-native';

import { showDialog } from './Dialog';
import { Pressy } from './ui';
import { MAX_PINNED, type PinKind } from '@/lib/pins';
import { tr } from '@/lib/i18n';

export function PinButton({ kind, pinned, name, toggle, small }: {
  kind: PinKind;
  pinned: boolean;
  /** alias del amigo o de con quien es la conversación */
  name: string;
  toggle: () => 'pinned' | 'unpinned' | 'full';
  /** más pequeña, para la esquina de una fila */
  small?: boolean;
}) {
  async function press() {
    if (toggle() !== 'full') return;
    await showDialog({
      title: tr('Máximo de anclados'),
      message: kind === 'friends'
        ? tr('Solo puedes anclar hasta {n} amigos. Quita uno para anclar otro.', { n: MAX_PINNED })
        : tr('Solo puedes anclar hasta {n} conversaciones. Quita una para anclar otra.', { n: MAX_PINNED }),
      confirmText: tr('Aceptar'),
      icon: Pin,
    });
  }
  return (
    <Pressy label={tr(pinned ? 'Desanclar a {name}' : 'Anclar a {name}', { name })} onPress={press}
      className={`items-center justify-center rounded-full ${small ? 'h-7 w-7' : 'h-10 w-10'} ${pinned ? 'bg-amber-500/30' : 'bg-white/10'}`}>
      {pinned ? <PinOff size={small ? 14 : 18} color="#fbbf24" /> : <Pin size={small ? 14 : 18} color="#fff" />}
    </Pressy>
  );
}
