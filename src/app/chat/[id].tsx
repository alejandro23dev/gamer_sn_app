import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MessageCircle, Pencil, Reply, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, FlatList, KeyboardAvoidingView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { ChatNotice } from '@/components/ChatNotice';
import { ChatRow } from '@/components/ChatRow';
import { MessageInput } from '@/components/MessageInput';
import { MessageSheet } from '@/components/MessageSheet';
import type { Quote } from '@/components/ReplyQuote';
import { PlatformBadge } from '@/components/platforms';
import { SafetyActions } from '@/components/SafetyActions';
import { usePlayerStatus } from '@/components/PlayerRow';
import { Bone, ChatSkeleton } from '@/components/Skeleton';
import { Background, Empty, ErrorNote, Header, Pressy } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { useChatSounds } from '@/lib/chatSounds';
import { enqueue, getMessage, getMessages, getOutbox, markChatRead } from '@/lib/local';
import { newId } from '@/lib/id';
import { dismissFrom, isActiveChat, setActiveChat } from '@/lib/notifications';
import { overlayMessages, type Bubble } from '@/lib/overlay';
import { deleteMessage, editMessage, syncNow } from '@/lib/sync';
import { tr } from '@/lib/i18n';
import { inviteGame, parseInvite } from '@/lib/invite';
import { localizeContent } from '@/lib/serverText';

/** Plazo para editar o eliminar (lo comprueba también el servidor) */
const EDIT_WINDOW = 60 * 60 * 1000;
/** Mensajes que se pintan de golpe; al subir se cargan más de la copia local */
const PAGE = 40;
/** Lo que dura la animación de abrir el chat: hasta entonces no se descarga ni se escribe nada */
const OPEN_MS = 350;
/** Un mensaje más viejo que esto no suena al aparecer: llegó mientras no mirabas el chat */
const FRESH = 2 * 60 * 1000;

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { friendships, people, games, gameById, ready, syncError, refresh } = useAppData();
  const statusOf = usePlayerStatus();
  const online = useOnline();
  const me = session!.user.id;
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const isFriend = friendships.some(
    (f) => f.status === 'accepted' && (f.requester_id === id || f.addressee_id === id),
  );

  const partner = people.get(id);

  const { bubbles, hasMore } = useLocal(() => {
    const saved = getMessages(me, id, limit);
    return { bubbles: overlayMessages(me, id, saved, getOutbox(me)), hasMore: saved.length === limit };
  }, `${me}|${id}|${limit}`);
  const [selected, setSelected] = useState<{ key: string; editable: boolean } | null>(null);
  const [editing, setEditing] = useState<Bubble | null>(null);
  // el mensaje al que se está respondiendo
  const [replying, setReplying] = useState<Bubble | null>(null);
  const list = useRef<FlatList<Bubble>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const chosen = bubbles.find((b) => b.key === selected?.key) ?? null;

  const [focused, setFocused] = useState(false);
  const { playReceived, playSent } = useChatSounds();

  // Suena al llegar un mensaje nuevo del otro con el chat a la vista. Lo que ya había al abrir
  // (y lo que llegó hace rato, como lo traído al volver a la app) no suena.
  const lastIncoming = useRef<{ chat: string; key: string | null } | null>(null);
  useEffect(() => {
    const latest = bubbles.find((b) => !b.mine && !b.deleted); // del más nuevo al más antiguo
    const key = latest?.key ?? null;
    const before = lastIncoming.current;
    lastIncoming.current = { chat: id, key };
    if (!before || before.chat !== id || !latest || key === before.key) return;
    if (focused && AppState.currentState === 'active' && Date.now() - latest.at < FRESH) playReceived();
  }, [bubbles, id, focused, playReceived]);

  const markRead = useCallback(() => {
    // Solo cuenta como leído si el chat está a la vista
    if (!isActiveChat(id) || AppState.currentState === 'background') return;
    // Se anota ya en el teléfono; el servidor se entera ahora o cuando haya conexión
    const upTo = markChatRead(me, id);
    if (!upTo) return;
    dismissFrom(id, 'message');
    enqueue(me, { type: 'read', payload: { to: id, upTo } });
    syncNow(me);
  }, [id, me]);

  // Al ver el chat (o volver a la app con él abierto) se pone al día y se quitan sus avisos
  useFocusEffect(
    useCallback(() => {
      setActiveChat(id);
      // la descarga y las escrituras esperan a que acabe la animación de abrir: así el chat aparece antes
      const opened = setTimeout(() => {
        setFocused(true);
        dismissFrom(id, 'message');
        refresh();
      }, OPEN_MS);
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'active') markRead();
      });
      return () => {
        clearTimeout(opened);
        appState.remove();
        setActiveChat(null);
        setFocused(false);
      };
    }, [id, refresh, markRead]),
  );

  // Los mensajes llegan a la copia local (ver AppData): aquí solo se marcan como leídos
  // También al volver a esta pantalla: pueden haber llegado mientras estaba tapada
  useEffect(() => {
    if (focused) markRead();
  }, [focused, bubbles, markRead]);

  function send() {
    const content = text.trim();
    if (!content) return;
    // la caja se vacía siempre al enviar (también en el campo nativo, no solo en el estado)
    setText('');
    input.current?.clear();
    if (editing) {
      setEditing(null);
      if (content !== editing.content) editMessage(me, id, editing, content);
      return;
    }
    // Se guarda en el teléfono y sale ahora o cuando vuelva la conexión
    // (si el mensaje citado aún no salió, se cita por su clientId y se resuelve al enviar)
    const reply = replying
      ? (replying.id ? { replyTo: replying.id } : replying.clientId ? { replyToClient: replying.clientId } : {})
      : {};
    setReplying(null);
    enqueue(me, { type: 'message', payload: { to: id, content, clientId: newId(), ...reply } });
    playSent();
    syncNow(me);
    scrollToEnd();
  }

  /** Lleva el chat hasta lo más nuevo (la lista va del revés: lo último está en el desplazamiento 0) */
  function scrollToEnd() {
    list.current?.scrollToOffset({ offset: 0, animated: true });
    // el mensaje nuevo aparece en la lista un instante después
    setTimeout(() => list.current?.scrollToOffset({ offset: 0, animated: true }), 120);
  }

  function cancelEdit() {
    setEditing(null);
    setText('');
  }

  function startReply(message: Bubble) {
    if (editing) cancelEdit();
    setReplying(message);
    setTimeout(() => input.current?.focus(), 50);
  }

  /** Lo que se cita de cada respuesta: de quién era y qué decía, aunque ya no esté en la página que se ve */
  const quotes = useMemo(() => {
    const found = new Map<string, Quote>();
    for (const item of bubbles) {
      if (item.deleted || (!item.replyTo && !item.replyToClient)) continue;
      const live = bubbles.find((b) => (item.replyTo ? b.id === item.replyTo : b.clientId === item.replyToClient));
      let target: { mine: boolean; content: string; deleted: boolean; key: string } | null = live
        ? { mine: live.mine, content: live.content, deleted: live.deleted, key: live.key }
        : null;
      if (!target && item.replyTo) {
        const saved = getMessage(me, item.replyTo);
        if (saved) {
          target = {
            mine: saved.sender_id === me, content: saved.content, deleted: !!saved.deleted_at,
            key: saved.client_id ?? String(saved.id),
          };
        }
      }
      found.set(item.key, target
        ? {
          name: target.mine ? tr('Tú') : (partner?.alias ?? tr('Chat')),
          content: localizeContent(target.content), deleted: target.deleted, key: target.key, mine: target.mine,
        }
        : { name: '', content: tr('Mensaje no disponible'), deleted: false, key: null, mine: false });
    }
    return found;
  }, [bubbles, me, partner?.alias]);

  /** Lleva la lista hasta el mensaje citado */
  function jumpTo(key: string | null) {
    const index = bubbles.findIndex((b) => b.key === key);
    if (index >= 0) list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
  }

  function startEdit() {
    if (!chosen) return;
    setReplying(null);
    setEditing(chosen);
    setText(chosen.content);
    setSelected(null);
    setTimeout(() => input.current?.focus(), 350); // cuando el panel ya se ha cerrado
  }

  function remove() {
    if (!chosen) return;
    if (editing?.key === chosen.key) cancelEdit();
    setSelected(null);
    deleteMessage(me, id, chosen);
  }

  // Las filas están memorizadas: sus manejadores no pueden cambiar en cada pintado
  const actions = useRef({ reply: (_: Bubble) => {}, select: (_: Bubble) => {}, jump: (_: string | null) => {} });
  useEffect(() => {
    actions.current = {
      reply: startReply,
      select: (b) => setSelected({ key: b.key, editable: b.pending || Date.now() - b.at < EDIT_WINDOW }),
      jump: jumpTo,
    };
  });
  const onReply = useCallback((b: Bubble) => actions.current.reply(b), []);
  const onSelect = useCallback((b: Bubble) => actions.current.select(b), []);
  const onJump = useCallback((key: string | null) => actions.current.jump(key), []);

  return (
    <Background tint="#2a1649">
      <Header title={partner?.alias ?? tr('Chat')} badge={<PlatformBadge platform={partner?.platform} size={22} />}
        subtitle={partner ? statusOf(partner).text : undefined} back
        right={partner ? (
          <View className="flex-row items-center gap-3">
            {/* reportar y bloquear sin salir del chat */}
            <SafetyActions player={partner} compact />
            <Pressy label={tr('Ver perfil')} onPress={() => router.push(`/player/${id}`)}>
              <Avatar icon={partner.avatar_icon} color={partner.avatar_color} size={40} online={online && partner.is_online} player={partner} />
            </Pressy>
          </View>
        ) : null} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ChatNotice />
        <ErrorNote message={syncError} />
        {bubbles.length === 0 && !ready && !syncError ? (
          <ChatSkeleton />
        ) : bubbles.length === 0 ? (
          <View className="flex-1 justify-center">
            <Empty icon={MessageCircle} text={tr('Rompe el hielo: envía el primer mensaje.')} />
          </View>
        ) : (
          <FlatList ref={list} showsVerticalScrollIndicator={false}
            inverted
            onScrollToIndexFailed={(info) =>
              list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })}
            data={bubbles}
            keyExtractor={(m) => m.key}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={9}
            onEndReached={() => hasMore && setLimit((n) => n + PAGE)}
            onEndReachedThreshold={0.4}
            contentContainerStyle={{ padding: 16, gap: 6 }}
            renderItem={({ item, index }) => {
              const invite = item.deleted ? null : parseInvite(item.content);
              return (
                <ChatRow item={item} quote={quotes.get(item.key) ?? null} newest={index === 0}
                  game={invite ? inviteGame(invite, games, gameById) : undefined}
                  canReply={isFriend} onReply={onReply} onSelect={onSelect} onJump={onJump} />
              );
            }}
          />
        )}
        {editing && (
          <View className="flex-row items-center gap-3 border-t border-white/10 px-4 py-2">
            <Pencil size={16} color="#22d3ee" />
            <View className="flex-1">
              <Text className="text-xs font-bold text-cyan-300">{tr('Editando mensaje')}</Text>
              <Text className="text-sm text-slate-400" numberOfLines={1}>{localizeContent(editing.content)}</Text>
            </View>
            <Pressy label={tr('Cancelar edición')} onPress={cancelEdit}
              className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
              <X size={16} color="#fff" />
            </Pressy>
          </View>
        )}
        {replying && (
          <View className="flex-row items-center gap-3 border-t border-white/10 px-4 py-2">
            <Reply size={16} color="#22d3ee" />
            <View className="flex-1">
              <Text className="text-xs font-bold text-cyan-300" numberOfLines={1}>
                {tr('Respondiendo a {name}', { name: replying.mine ? tr('ti mismo') : (partner?.alias ?? tr('Chat')) })}
              </Text>
              <Text className="text-sm text-slate-400" numberOfLines={1}>{localizeContent(replying.content)}</Text>
            </View>
            <Pressy label={tr('Cancelar respuesta')} onPress={() => setReplying(null)}
              className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
              <X size={16} color="#fff" />
            </Pressy>
          </View>
        )}
        <View className="flex-row items-end gap-2 border-t border-white/10 px-3 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
          {isFriend ? (
            <MessageInput ref={input} value={text} onChangeText={setText} onSend={send} editing={!!editing} />
          ) : !ready ? (
            <Bone h={48} r={24} style={{ flex: 1 }} />
          ) : (
            <Text className="flex-1 py-3 text-center text-slate-400">{tr('Solo puedes chatear con tus amigos.')}</Text>
          )}
        </View>
      </KeyboardAvoidingView>
      <MessageSheet message={chosen} editable={!!selected?.editable} onEdit={startEdit} onDelete={remove}
        onClose={() => setSelected(null)} />
    </Background>
  );
}
