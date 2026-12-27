// Las menciones con «@» a un amigo, en los comentarios y en el chat de una sala: la lista para elegirlo al escribir y el texto ya publicado, donde su nombre lleva
// a su perfil. Qué es una mención está en lib/userMentions.ts.
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Avatar } from './Avatar';
import { Text } from './Text';
import { Pressy } from './ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { tap } from '@/lib/haptics';
import { tr } from '@/lib/i18n';
import type { Player } from '@/lib/types';
import { splitUsers, type Mention } from '@/lib/userMentions';

/** Va encima de la caja de texto. Se ven unos cuatro; los demás, deslizando */
export function MentionList({ friends, onPick }: { friends: Player[]; onPick: (friend: Player) => void }) {
  const online = useOnline();
  if (!friends.length) return null;
  return (
    <ScrollView style={{ flexGrow: 0, flexShrink: 0, maxHeight: 196 }} className="border-t border-white/10" keyboardShouldPersistTaps="always"
      showsVerticalScrollIndicator={false}>
      {friends.slice(0, 20).map((friend) => (
        <Pressy key={friend.id} label={tr('Mencionar a {name}', { name: friend.alias })} onPress={() => onPick(friend)}>
          <View className="h-12 flex-row items-center gap-3 px-4">
            <Avatar icon={friend.avatar_icon} color={friend.avatar_color} size={32} online={online && friend.is_online} player={friend} />
            <Text className="shrink text-base font-bold text-white" numberOfLines={1}>{friend.alias}</Text>
          </View>
        </Pressy>
      ))}
    </ScrollView>
  );
}

/** `onLeave`: antes de ir al perfil, por si hay que cerrar la ventana donde está */
export function MentionText({ content, mentions, className, nameClassName = 'text-blue-400', onLeave }: {
  content: string;
  mentions?: Mention[];
  className: string;
  nameClassName?: string;
  onLeave?: () => void;
}) {
  const me = useAuth().session?.user.id;
  return (
    <Text className={className}>
      {splitUsers(content, mentions).map((part, i) => (part.user ? (
        <Text key={i} className={`font-bold underline ${nameClassName}`} accessibilityRole="link" suppressHighlighting
          onPress={() => { tap(); onLeave?.(); router.push(part.user === me ? '/profile' : `/player/${part.user}`); }}>
          {part.text}
        </Text>
      ) : part.text))}
    </Text>
  );
}
