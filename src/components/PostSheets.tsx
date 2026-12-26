// Las ventanas de una publicación, para el muro y para Clips: el menú de los tres puntos (eliminarla si es tuya; reportarla o bloquear a su
// autor si no), quién ha dado Me gusta y enviarla a un amigo. Solo se abre una a la vez.
import { Ban, Flag, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';

import { showDialog } from './Dialog';
import { InviteSheet } from './InviteSheet';
import { LikersSheet } from './LikersSheet';
import { ReportSheet } from './ReportSheet';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { showToast } from './Toast';
import { Pressy } from './ui';
import { useAuth } from '@/context/Auth';
import { friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import { POST_REPORT_REASONS, blockUser, reportPost } from '@/lib/moderation';
import { deletePost, sharePost, type Post } from '@/lib/posts';

export type PostSheet = 'menu' | 'report' | 'share' | 'likers' | null;

function MenuRow({ icon: Icon, text, danger, onPress }: {
  icon: typeof Flag;
  text: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressy label={text} onPress={onPress}>
      <View className="flex-row items-center gap-3 rounded-2xl bg-white/5 px-4 py-3.5">
        <Icon size={20} color={danger ? '#fca5a5' : '#cbd5e1'} />
        <Text className={`flex-1 text-base font-semibold ${danger ? 'text-red-300' : 'text-white'}`}>{text}</Text>
      </View>
    </Pressy>
  );
}

export function PostSheets({ post, open, onOpen, onDeleted, onBlocked }: {
  post: Post;
  open: PostSheet;
  onOpen: (sheet: PostSheet) => void;
  onDeleted: (id: string) => void;
  /** se ha bloqueado a su autor */
  onBlocked: (user: string) => void;
}) {
  const me = useAuth().session!.user.id;
  const close = () => onOpen(null);

  async function remove() {
    close();
    const accepted = await showDialog({
      title: tr('¿Eliminar la publicación?'),
      message: tr('Se borrará para siempre, con sus comentarios y su foto o video.'),
      confirmText: tr('Eliminar'), cancelText: tr('Cancelar'), danger: true, icon: Trash2,
    });
    if (!accepted) return;
    try {
      await deletePost(post.id);
      onDeleted(post.id);
      showToast({ text: tr('Publicación eliminada'), icon: Trash2 });
    } catch (e) {
      showDialog({ title: tr('No se pudo eliminar'), message: friendlyError(e), danger: true });
    }
  }

  async function block() {
    close();
    const accepted = await showDialog({
      title: tr('¿Bloquear a {name}?', { name: post.author.alias }),
      message: tr('No podrá escribirte, enviarte solicitudes ni verte, dejaréis de ser amigos y el chat desaparecerá. ')
        + tr('Puedes desbloquearlo en Ajustes > Seguridad.'),
      confirmText: tr('Bloquear'), cancelText: tr('Cancelar'), danger: true, icon: Ban,
    });
    if (!accepted) return;
    try {
      await blockUser(me, post.author);
      onBlocked(post.author.id);
    } catch (e) {
      showDialog({ title: tr('No se pudo bloquear'), message: friendlyError(e), danger: true });
    }
  }

  return (
    <>
      <Sheet visible={open === 'menu'} title={tr('Publicación')} onClose={close}>
        <View className="gap-2 px-5 pb-2">
          {post.mine ? (
            <MenuRow icon={Trash2} danger text={tr('Eliminar publicación')} onPress={remove} />
          ) : (
            <>
              <MenuRow icon={Flag} text={tr('Reportar publicación')} onPress={() => onOpen('report')} />
              <MenuRow icon={Ban} danger text={tr('Bloquear a {name}', { name: post.author.alias })} onPress={block} />
            </>
          )}
        </View>
      </Sheet>
      {open === 'likers' && <LikersSheet post={post.id} onClose={close} />}
      {/* se envía dentro de la app, al chat de un amigo */}
      <InviteSheet visible={open === 'share'} onClose={close} title={tr('Enviar a un amigo')}
        action={tr('Enviar')} intro={tr('Vas a enviarle en un mensaje la publicación de')} name={post.author.alias}
        empty={tr('Aún no tienes amigos a quienes enviársela.')}
        send={(friend) => sharePost(friend, post.id)} />
      {open === 'report' && (
        <ReportSheet title={tr('Reportar la publicación')} reasons={POST_REPORT_REASONS}
          hint={tr('Se enviará una copia del texto y de la foto o el video para poder revisarla.')}
          send={(reason, details) => reportPost(post.id, reason, details)}
          onClose={close}
          onSent={() => showDialog({ title: tr('Reporte enviado'), message: tr('Lo revisaremos.'), icon: Flag })} />
      )}
    </>
  );
}
