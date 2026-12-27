// Un comentario: quién lo escribe, cuándo, el botón de responder y, si es tuyo o de tu publicación, el de borrarlo. Las respuestas van más a la
// derecha, unidas por una línea al comentario del que cuelgan (lib/threads.ts).
import { CornerDownRight, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { Avatar } from './Avatar';
import { Text } from './Text';
import { Pressy } from './ui';
import { MentionText } from './UserMentions';
import { ago } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import type { ThreadRow } from '@/lib/threads';

const AVATAR = 34;
const REPLY_AVATAR = 26;
/** Lo que se mete hacia dentro una respuesta: queda debajo del texto al que contesta */
const INDENT = AVATAR + 10;
/** El hueco hasta el siguiente. Va dentro de la fila para que la línea no se corte */
const GAP = 8;

export function CommentRow({ row: { comment: c, reply, to, more, answered }, online, removable, confirming, onAuthor, onLeave, onReply, onRemove }: {
  row: ThreadRow;
  online?: boolean;
  removable: boolean;
  /** ya se ha tocado una vez: falta confirmarlo */
  confirming?: boolean;
  onAuthor: () => void;
  /** se va al perfil de alguien a quien menciona */
  onLeave?: () => void;
  onReply: () => void;
  onRemove: () => void;
}) {
  return (
    <View className="mx-4 flex-row gap-2.5" style={{ paddingLeft: reply ? INDENT : 0, paddingBottom: GAP }}>
      {reply && <View style={styles.elbow} />}
      {more && <View style={[styles.line, { top: reply ? 0 : AVATAR + 4 }]} />}
      <Pressy label={c.author.alias} onPress={onAuthor}>
        <Avatar icon={c.author.avatar_icon} color={c.author.avatar_color} size={reply ? REPLY_AVATAR : AVATAR} online={online} player={c.author} />
      </Pressy>
      <View className="flex-1">
        <Pressy label={`${c.author.alias}. ${c.content}`} disabled={!removable} onLongPress={onRemove}>
          <View className="rounded-2xl bg-white/5 px-3 py-2">
            <View className="flex-row items-center gap-2">
              <Text className="shrink text-sm font-bold text-white" numberOfLines={1}>{c.author.alias}</Text>
              <Text className="text-xs text-slate-500">{ago(c.created_at)}</Text>
            </View>
            {!!to && (
              <View className="flex-row items-center gap-1">
                <CornerDownRight size={12} color="#67e8f9" />
                <Text className="shrink text-xs font-bold text-cyan-300" numberOfLines={1}>{to}</Text>
              </View>
            )}
            <MentionText content={c.content} mentions={c.mentions} className="text-sm leading-5 text-slate-200" onLeave={onLeave} />
          </View>
        </Pressy>
        <Pressy label={tr('Responder a {name}', { name: c.author.alias })} onPress={onReply} style={{ alignSelf: 'flex-start' }}>
          <Text className="px-3 py-1.5 text-xs font-bold text-slate-400">{tr('Responder')}</Text>
        </Pressy>
        {confirming && answered && <Text className="px-3 text-xs text-red-300">{tr('También se eliminarán sus respuestas.')}</Text>}
      </View>
      {removable && (confirming ? (
        <Pressy label={tr('Eliminar el comentario')} onPress={onRemove} className="h-9 items-center justify-center rounded-full bg-red-500 px-3">
          <Text className="text-xs font-bold text-white">{tr('Eliminar')}</Text>
        </Pressy>
      ) : (
        <Pressy label={tr('Eliminar el comentario')} onPress={onRemove} className="h-9 w-9 items-center justify-center">
          <Trash2 size={16} color="#64748b" />
        </Pressy>
      ))}
    </View>
  );
}

const LINE = '#ffffff24';
const styles = StyleSheet.create({
  // baja por el centro del avatar del primero
  line: { position: 'absolute', left: AVATAR / 2 - 1, bottom: 0, width: 2, backgroundColor: LINE },
  elbow: {
    position: 'absolute', left: AVATAR / 2 - 1, top: 0, width: INDENT - AVATAR / 2 - 4, height: REPLY_AVATAR / 2 + 1,
    borderLeftWidth: 2, borderBottomWidth: 2, borderBottomLeftRadius: 10, borderColor: LINE,
  },
});
