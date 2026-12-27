// Una fila del chat. Está memorizada: solo se vuelve a pintar si cambia su mensaje o su cita
import { router } from 'expo-router';
import { Ban } from 'lucide-react-native';
import { memo } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';

import { GameInviteCard } from './GameInviteCard';
import { InviteCard } from './InviteCard';
import { PostShareCard } from './PostShareCard';
import { ProCrown } from './ProCrown';
import { Ticks } from './MessageSheet';
import { ReplyQuote, type Quote } from './ReplyQuote';
import { SwipeToReply } from './SwipeToReply';
import { Text } from './Text';
import { Pressy } from './ui';
import { MentionText } from './UserMentions';
import { clock } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { parseInvite } from '@/lib/invite';
import type { Bubble } from '@/lib/overlay';
import { localizeContent } from '@/lib/serverText';
import type { Mention } from '@/lib/userMentions';

type Props = {
  item: Bubble;
  quote: Quote | null;
  canReply: boolean;
  /** el mensaje más nuevo aparece con una animación */
  newest: boolean;
  /** en el chat de sala: poner el nombre de quien escribe */
  showAuthor?: boolean;
  /** y su corona, si es PRO */
  authorPro?: boolean;
  onReply: (message: Bubble) => void;
  onSelect: (message: Bubble) => void;
  onJump: (key: string | null) => void;
};

function Row({ item, quote, canReply, newest, showAuthor, authorPro, onReply, onSelect, onJump }: Props) {
  const invite = item.deleted ? null : parseInvite(item.content);
  const bubble = (
    <View className={`rounded-3xl px-4 py-2.5 ${item.mine ? 'rounded-br-md bg-indigo-500' : 'rounded-bl-md bg-white/10'} ${item.pending ? 'opacity-60' : ''}`}>
      {showAuthor && item.author && (
        <Pressy label={tr('Ver perfil')} onPress={() => router.push(`/player/${item.author!.id}`)}>
          <View className="mb-0.5 flex-row items-center gap-1.5">
            <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.author.avatar_color }} />
            <Text className="shrink text-xs font-bold text-cyan-300" numberOfLines={1}>{item.author.alias}</Text>
            {authorPro && <ProCrown size={15} border={0} />}
          </View>
        </Pressy>
      )}
      {item.deleted ? (
        <View className="flex-row items-center gap-2">
          <Ban size={14} color={item.mine ? '#c7d2fe' : '#94a3b8'} />
          <Text className={`text-base italic ${item.mine ? 'text-indigo-200' : 'text-slate-400'}`}>
            {item.mine ? tr('Eliminaste este mensaje') : tr('Se eliminó este mensaje')}
          </Text>
        </View>
      ) : (
        <>
          {quote && <ReplyQuote quote={quote} onPress={() => onJump(quote.key)} />}
          {invite?.kind === 'game' ? (
            <GameInviteCard gameId={invite.id} title={invite.title} mine={item.mine} />
          ) : invite?.kind === 'post' ? (
            <PostShareCard postId={invite.id} author={invite.title} mine={item.mine} />
          ) : invite ? (
            <InviteCard roomId={invite.id} title={invite.title} mine={item.mine} />
          ) : (
            <MentionText content={localizeContent(item.content)} mentions={item.mentions} className="text-base text-white"
              // sobre el morado de los tuyos, un azul más claro: el otro no se leería
              nameClassName={item.mine ? 'text-blue-200' : undefined} />
          )}
        </>
      )}
      <View className="flex-row items-center gap-1 self-end">
        <Text className={`text-[10px] ${item.mine ? 'text-indigo-200' : 'text-slate-400'}`}>
          {item.edited ? tr('Editado · ') : ''}
          {clock(item.at)}
        </Text>
        {item.mine && !item.deleted && <Ticks message={item} />}
      </View>
    </View>
  );

  return (
    <Animated.View entering={newest ? FadeInUp.duration(220) : undefined}>
      {/* deslizar para responder: los del otro hacia la derecha, los tuyos hacia la izquierda */}
      <SwipeToReply direction={item.mine ? 'left' : 'right'} enabled={canReply && !item.deleted} onReply={() => onReply(item)}>
        <View style={{ alignItems: item.mine ? 'flex-end' : 'flex-start' }}>
          {item.mine ? (
            <Pressy style={{ maxWidth: '80%' }} label={tr('Ver estado: {text}', { text: localizeContent(item.content) || tr('mensaje eliminado') })}
              onPress={() => onSelect(item)}>
              {bubble}
            </Pressy>
          ) : (
            <View style={{ maxWidth: '80%' }}>{bubble}</View>
          )}
        </View>
      </SwipeToReply>
    </Animated.View>
  );
}

const sameMentions = (a: Mention[] = [], b: Mention[] = []) =>
  a.length === b.length && a.every((m, i) => m.id === b[i].id && m.name === b[i].name);

const sameBubble = (a: Bubble, b: Bubble) =>
  a === b || (a.key === b.key && a.id === b.id && a.queueId === b.queueId && a.mine === b.mine
    && a.content === b.content && a.at === b.at && a.pending === b.pending && a.deleted === b.deleted
    && a.edited === b.edited && a.deliveredAt === b.deliveredAt && a.readAt === b.readAt
    && a.replyTo === b.replyTo && a.replyToClient === b.replyToClient && a.author?.alias === b.author?.alias
    && sameMentions(a.mentions, b.mentions));

const sameQuote = (a: Quote | null, b: Quote | null) =>
  a === b || (!!a && !!b && a.name === b.name && a.content === b.content && a.deleted === b.deleted
    && a.key === b.key && a.mine === b.mine);

export const ChatRow = memo(Row, (a, b) =>
  sameBubble(a.item, b.item) && sameQuote(a.quote, b.quote) && a.canReply === b.canReply
  && a.newest === b.newest && a.showAuthor === b.showAuthor && a.authorPro === b.authorPro
  && a.onReply === b.onReply && a.onSelect === b.onSelect && a.onJump === b.onJump);
