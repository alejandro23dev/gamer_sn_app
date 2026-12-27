// La caja para comentar y, encima, a quién se está respondiendo y, al escribir «@», los amigos que se pueden mencionar
import { Reply, X } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';

import { MessageInput } from './MessageInput';
import { Text, type TextInput } from './Text';
import { Pressy } from './ui';
import { MentionList } from './UserMentions';
import type { useComments } from '@/hooks/useComments';
import { useFriendList } from '@/hooks/useFriendList';
import { useMentions } from '@/hooks/useMentions';
import { tr } from '@/lib/i18n';
import { MAX_COMMENT } from '@/lib/posts';

export function CommentBox({ thread: { text, setText, send, replying, setReplying }, bottom = 0 }: {
  thread: ReturnType<typeof useComments>;
  /** el hueco de debajo */
  bottom?: number;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const mentions = useMentions({ input, text, setText, friends: useFriendList(), max: MAX_COMMENT });
  const target = replying?.id;
  // al tocar «Responder», a escribir
  useEffect(() => {
    if (target) input.current?.focus();
  }, [target]);

  return (
    <View>
      {replying && (
        <View className="flex-row items-center gap-3 border-t border-white/10 px-4 py-2">
          <Reply size={16} color="#22d3ee" />
          <View className="flex-1">
            <Text className="text-xs font-bold text-cyan-300" numberOfLines={1}>
              {tr('Respondiendo a {name}', { name: replying.mine ? tr('ti mismo') : replying.author.alias })}
            </Text>
            <Text className="text-sm text-slate-400" numberOfLines={1}>{replying.content}</Text>
          </View>
          <Pressy label={tr('Cancelar respuesta')} onPress={() => setReplying(null)}
            className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
            <X size={16} color="#fff" />
          </Pressy>
        </View>
      )}
      <MentionList friends={mentions.found} onPick={mentions.pick} />
      <View className="flex-row items-end border-t border-white/10 px-3 pt-2" style={{ paddingBottom: bottom }}>
        <MessageInput ref={input} value={text} onChangeText={(t) => setText(t.slice(0, MAX_COMMENT))} onSend={send} onCaret={mentions.onCaret} editing={false}
          placeholder={replying ? tr('Escribe una respuesta') : tr('Escribe un comentario')} />
      </View>
    </View>
  );
}
