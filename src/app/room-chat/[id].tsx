// El chat interno de una sala: funciona como el de amigos, pero lo ven y escriben solo sus miembros
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Bell, BellOff, MessageCircle, Pencil, Reply, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, FlatList, KeyboardAvoidingView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatNotice } from '@/components/ChatNotice';
import { ChatRow } from '@/components/ChatRow';
import { MAX_MESSAGE, MessageInput } from '@/components/MessageInput';
import { MessageSheet } from '@/components/MessageSheet';
import type { Quote } from '@/components/ReplyQuote';
import { ReportRoom } from '@/components/ReportRoom';
import { RoomArt } from '@/components/RoomArt';
import { ChatSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Background, Empty, ErrorNote, Header, Pressy } from '@/components/ui';
import { MentionList } from '@/components/UserMentions';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useFriendList } from '@/hooks/useFriendList';
import { useLocal } from '@/hooks/useLocal';
import { useMentions } from '@/hooks/useMentions';
import { useOnline } from '@/hooks/useNetwork';
import { useChatSounds } from '@/lib/chatSounds';
import { friendlyError } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import { newId } from '@/lib/id';
import { enqueue } from '@/lib/local';
import { dismissRoom, isActiveChat, setActiveChat } from '@/lib/notifications';
import type { Bubble } from '@/lib/overlay';
import { isPro } from '@/lib/pro';
import {
  ROOM_MAX, ROOM_PAGE, fetchRoomChat, markRoomRead, muteRoom, overlayRoomMessages,
} from '@/lib/roomChat';
import { roomChatKey, savedMessages, type SavedRoomChat } from '@/lib/roomStore';
import { getRoom } from '@/lib/rooms';
import { localizeContent } from '@/lib/serverText';
import { supabase } from '@/lib/supabase';
import { deleteRoomMessage, editRoomMessage, syncNow } from '@/lib/sync';
import type { RoomDetail } from '@/lib/types';

/** Plazo para editar o eliminar (lo comprueba también el servidor) */
const EDIT_WINDOW = 60 * 60 * 1000;
/** Lo que dura la animación de abrir el chat: hasta entonces no se descarga ni se escribe nada */
const OPEN_MS = 350;
/** Un mensaje más viejo que esto no suena al aparecer: llegó mientras no mirabas el chat */
const FRESH = 2 * 60 * 1000;

export default function RoomChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { syncError } = useAppData();
  const me = session!.user.id;
  const [text, setText] = useState('');
  const [limit, setLimit] = useState(ROOM_PAGE);

  const { data, error, reload } = useCached<SavedRoomChat>(
    roomChatKey(id),
    () => fetchRoomChat(id, limit),
    { deps: String(limit), every: 8000 },
  );
  const info = useCached(`room:${id}`, async () => ({ room: await getRoom(id) }));
  const room: RoomDetail | null = info.data?.room ?? null;
  // los mensajes no dicen quién es PRO: sale de los miembros de la sala
  const pros = useMemo(() => new Set(room?.people.filter(isPro).map((p) => p.id)), [room]);
  const online = useOnline();
  const [muting, setMuting] = useState(false);
  const [muteError, setMuteError] = useState<string | null>(null);

  async function toggleMute(current: RoomDetail) {
    setMuting(true);
    setMuteError(null);
    try {
      await muteRoom(me, id, !current.muted);
      await info.reload();
    } catch (e) {
      setMuteError(friendlyError(e));
    }
    setMuting(false);
  }

  const { bubbles, hasMore } = useLocal(() => ({
    bubbles: overlayRoomMessages(me, id, savedMessages(me, id)),
    hasMore: savedMessages(me, id).length >= limit && limit < ROOM_MAX,
  }), `${me}|${id}|${limit}`);
  const outside = data?.chat === null; // ya no eres miembro, o la sala no existe
  const canWrite = !!data?.chat?.can_write;

  const [selected, setSelected] = useState<{ key: string; editable: boolean } | null>(null);
  const [editing, setEditing] = useState<Bubble | null>(null);
  // el mensaje al que se está respondiendo
  const [replying, setReplying] = useState<Bubble | null>(null);
  const list = useRef<FlatList<Bubble>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // solo se puede mencionar a los amigos que están en la sala (lo comprueba también el servidor)
  const inside = new Set(room?.people.map((p) => p.id));
  const mentions = useMentions({ input, text, setText, friends: useFriendList().filter((f) => inside.has(f.id)), max: MAX_MESSAGE });
  const chosen = bubbles.find((b) => b.key === selected?.key) ?? null;

  const [focused, setFocused] = useState(false);
  const { playReceived, playSent } = useChatSounds();

  // Lo nuevo, las ediciones y los borrados entran al momento (la base de datos solo avisa a los miembros)
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useFocusEffect(
    useCallback(() => {
      const channel = supabase
        .channel(`room-chat-${id}-${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'room_messages', filter: `room_id=eq.${id}` },
          () => latest.current())
        .subscribe();
      return () => {
        supabase.removeChannel(channel);
      };
    }, [id]),
  );

  // Suena al llegar un mensaje nuevo de otro con el chat a la vista
  const lastIncoming = useRef<{ chat: string; key: string | null } | null>(null);
  useEffect(() => {
    const newest = bubbles.find((b) => !b.mine && !b.deleted); // del más nuevo al más antiguo
    const key = newest?.key ?? null;
    const before = lastIncoming.current;
    lastIncoming.current = { chat: id, key };
    if (!before || before.chat !== id || !newest || key === before.key) return;
    if (focused && AppState.currentState === 'active' && Date.now() - newest.at < FRESH) playReceived();
  }, [bubbles, id, focused, playReceived]);

  const markRead = useCallback(() => {
    // Solo cuenta como leído si el chat está a la vista
    if (!isActiveChat(id) || AppState.currentState === 'background') return;
    if (!markRoomRead(me, id)) return;
    dismissRoom(id);
    syncNow(me);
  }, [id, me]);

  // Al ver el chat (o volver a la app con él abierto) se quitan sus avisos
  useFocusEffect(
    useCallback(() => {
      setActiveChat(id);
      const opened = setTimeout(() => {
        setFocused(true);
        dismissRoom(id);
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
    }, [id, markRead]),
  );

  useEffect(() => {
    if (focused) markRead();
  }, [focused, bubbles, markRead]);

  function send() {
    const content = text.trim();
    if (!content) return;
    setText('');
    input.current?.clear();
    if (editing) {
      setEditing(null);
      if (content !== editing.content) editRoomMessage(me, id, editing, content).then(reload);
      return;
    }
    // Se guarda en el teléfono y sale ahora o cuando vuelva la conexión
    // (si el mensaje citado aún no salió, se cita por su clientId y se resuelve al enviar)
    const reply = replying
      ? (replying.id ? { replyTo: replying.id } : replying.clientId ? { replyToClient: replying.clientId } : {})
      : {};
    setReplying(null);
    enqueue(me, { type: 'room-message', payload: { to: id, content, clientId: newId(), ...reply } });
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

  /** Lo que se cita de cada respuesta: de quién era y qué decía */
  const quotes = useMemo(() => {
    const found = new Map<string, Quote>();
    for (const item of bubbles) {
      if (item.deleted || (!item.replyTo && !item.replyToClient)) continue;
      const live = bubbles.find((b) => (item.replyTo ? b.id === item.replyTo : b.clientId === item.replyToClient));
      // si el citado queda más arriba de lo descargado, vale lo que el servidor mandó con la respuesta
      const old = item.quoted;
      const target = live
        ? { mine: live.mine, name: live.author?.alias, content: live.content, deleted: live.deleted, key: live.key }
        : old
          ? { mine: old.sender_id === me, name: old.alias, content: old.content, deleted: old.deleted, key: old.key }
          : null;
      found.set(item.key, target
        ? {
          name: target.mine ? tr('Tú') : (target.name ?? ''),
          content: localizeContent(target.content), deleted: target.deleted, key: target.key, mine: target.mine,
        }
        : { name: '', content: tr('Mensaje no disponible'), deleted: false, key: null, mine: false });
    }
    return found;
  }, [bubbles, me]);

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
    deleteRoomMessage(me, id, chosen).then(reload);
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
    <Background tint={room ? `${room.color}55` : '#2a1649'}>
      <Header title={room?.title ?? tr('Chat de la sala')} back
        subtitle={room ? [
          tr(room.members === 1 ? '1 miembro' : '{n} miembros', { n: room.members }),
          tr('{n} en línea', { n: room.online }),
        ].join(' · ') : undefined}
        right={room && !outside ? (
          <View className="flex-row items-center gap-2">
            <Pressy label={room.muted ? tr('Activar notificaciones de la sala') : tr('Silenciar notificaciones de la sala')}
              disabled={muting || !online} onPress={() => toggleMute(room)}
              className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
              {room.muted ? <BellOff size={18} color="#94a3b8" /> : <Bell size={18} color="#fff" />}
            </Pressy>
            {/* se reporta la sala, no a quien la administra */}
            {room.owner_id !== me && <ReportRoom room={room} compact />}
            <Pressy label={tr('Ver sala')}
              onPress={() => (router.canGoBack() ? router.back() : router.replace(`/room/${id}`))}>
              <View style={{ width: 40, height: 40 }}>
                <RoomArt room={room} radius={20} iconSize={20} />
              </View>
            </Pressy>
          </View>
        ) : null} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {!outside && <ChatNotice />}
        <ErrorNote message={muteError ?? syncError ?? error} />
        {outside ? (
          <View className="flex-1 justify-center">
            <Empty icon={MessageCircle} text={tr('Solo los miembros de la sala pueden ver su chat.')} />
          </View>
        ) : bubbles.length === 0 && !data && !error ? (
          <ChatSkeleton />
        ) : bubbles.length === 0 ? (
          <View className="flex-1 justify-center">
            <Empty icon={MessageCircle} text={tr('Aún no hay mensajes. ¡Saluda a la sala!')} />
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
            onEndReached={() => hasMore && setLimit((n) => Math.min(n + ROOM_PAGE, ROOM_MAX))}
            onEndReachedThreshold={0.4}
            contentContainerStyle={{ padding: 16, gap: 6 }}
            renderItem={({ item, index }) => (
              <ChatRow item={item} quote={quotes.get(item.key) ?? null} newest={index === 0}
                // el nombre solo en el primero de cada tanda (la lista va del más nuevo al más antiguo)
                showAuthor={!item.mine && bubbles[index + 1]?.author?.id !== item.author?.id}
                authorPro={!!item.author && pros.has(item.author.id)}
                canReply={canWrite} onReply={onReply} onSelect={onSelect} onJump={onJump} />
            )}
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
                {tr('Respondiendo a {name}', { name: replying.mine ? tr('ti mismo') : (replying.author?.alias ?? '') })}
              </Text>
              <Text className="text-sm text-slate-400" numberOfLines={1}>{localizeContent(replying.content)}</Text>
            </View>
            <Pressy label={tr('Cancelar respuesta')} onPress={() => setReplying(null)}
              className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
              <X size={16} color="#fff" />
            </Pressy>
          </View>
        )}
        {!outside && (canWrite || !data) && <MentionList friends={mentions.found} onPick={mentions.pick} />}
        {!outside && (
          <View className="flex-row items-end gap-2 border-t border-white/10 px-3 pt-2" style={{ paddingBottom: insets.bottom + 8 }}>
            {/* sin datos todavía se deja escribir: el servidor decide al enviar */}
            {canWrite || !data ? (
              <MessageInput ref={input} value={text} onChangeText={setText} onSend={send} onCaret={mentions.onCaret} editing={!!editing} />
            ) : (
              <Text className="flex-1 py-3 text-center text-slate-400">{tr('La sala está suspendida: no se puede escribir.')}</Text>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
      <MessageSheet message={chosen} group editable={!!selected?.editable} canEdit={canWrite || !data}
        onEdit={startEdit} onDelete={remove} onClose={() => setSelected(null)} />
    </Background>
  );
}
