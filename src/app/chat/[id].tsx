import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ban, MessageCircle, Pencil, ShieldCheck, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, FlatList, KeyboardAvoidingView, Text, TextInput, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { MessageInput } from '@/components/MessageInput';
import { MessageSheet, Ticks } from '@/components/MessageSheet';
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
import { enqueue, getMessages, getOutbox, markChatRead } from '@/lib/local';
import { newId } from '@/lib/id';
import { dismissFrom, isActiveChat, setActiveChat } from '@/lib/notifications';
import { overlayMessages, type Bubble } from '@/lib/overlay';
import { deleteMessage, editMessage, syncNow } from '@/lib/sync';
import { locale, tr } from '@/lib/i18n';
import { localizeContent } from '@/lib/serverText';

/** Plazo para editar o eliminar (lo comprueba también el servidor) */
const EDIT_WINDOW = 60 * 60 * 1000;
/** Mensajes que se pintan de golpe; al subir se cargan más de la copia local */
const PAGE = 40;
/** Un mensaje más viejo que esto no suena al aparecer: llegó mientras no mirabas el chat */
const FRESH = 2 * 60 * 1000;

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { friendships, people, ready, syncError, refresh } = useAppData();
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
      setFocused(true);
      dismissFrom(id, 'message');
      refresh();
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'active') markRead();
      });
      return () => {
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
    setText('');
    if (editing) {
      setEditing(null);
      if (content !== editing.content) editMessage(me, id, editing, content);
      return;
    }
    // Se guarda en el teléfono y sale ahora o cuando vuelva la conexión
    enqueue(me, { type: 'message', payload: { to: id, content, clientId: newId() } });
    playSent();
    syncNow(me);
  }

  function cancelEdit() {
    setEditing(null);
    setText('');
  }

  function startEdit() {
    if (!chosen) return;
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

  const bubble = (item: Bubble) => (
    <View className={`rounded-3xl px-4 py-2.5 ${item.mine ? 'rounded-br-md bg-indigo-500' : 'rounded-bl-md bg-white/10'} ${item.pending ? 'opacity-60' : ''}`}>
      {item.deleted ? (
        <View className="flex-row items-center gap-2">
          <Ban size={14} color={item.mine ? '#c7d2fe' : '#94a3b8'} />
          <Text className={`text-base italic ${item.mine ? 'text-indigo-200' : 'text-slate-400'}`}>
            {item.mine ? tr('Eliminaste este mensaje') : tr('Se eliminó este mensaje')}
          </Text>
        </View>
      ) : (
        <Text className="text-base text-white">{localizeContent(item.content)}</Text>
      )}
      <View className="flex-row items-center gap-1 self-end">
        <Text className={`text-[10px] ${item.mine ? 'text-indigo-200' : 'text-slate-400'}`}>
          {item.edited ? tr('Editado · ') : ''}
          {new Date(item.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
        </Text>
        {item.mine && !item.deleted && <Ticks message={item} />}
      </View>
    </View>
  );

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
        <View className="mx-4 mb-1 flex-row items-start gap-2 rounded-2xl bg-amber-500/10 px-3 py-2">
          <ShieldCheck size={16} color="#fcd34d" />
          <View className="flex-1 gap-1">
            <Text className="text-xs leading-4 text-amber-100">
              {tr('Usa un lenguaje moderado y trata con respeto a los demás usuarios.')}
            </Text>
            <Text className="text-xs leading-4 text-amber-100">
              {tr('La app no permite enviar fotos, videos ni audio, solo texto, para evitar contenido inapropiado. Si recibes un archivo así, no lo abras y reporta la cuenta inmediatamente.')}
            </Text>
          </View>
        </View>
        <ErrorNote message={syncError} />
        {bubbles.length === 0 && !ready && !syncError ? (
          <ChatSkeleton />
        ) : bubbles.length === 0 ? (
          <View className="flex-1 justify-center">
            <Empty icon={MessageCircle} text={tr('Rompe el hielo: envía el primer mensaje.')} />
          </View>
        ) : (
          <FlatList showsVerticalScrollIndicator={false}
            inverted
            data={bubbles}
            keyExtractor={(m) => m.key}
            initialNumToRender={20}
            onEndReached={() => hasMore && setLimit((n) => n + PAGE)}
            onEndReachedThreshold={0.4}
            contentContainerStyle={{ padding: 16, gap: 6 }}
            renderItem={({ item, index }) => (
              <Animated.View entering={index === 0 ? FadeInUp.duration(220) : undefined}
                style={{ alignItems: item.mine ? 'flex-end' : 'flex-start' }}>
                {item.mine ? (
                  <Pressy style={{ maxWidth: '80%' }} label={tr('Ver estado: {text}', { text: localizeContent(item.content) || tr('mensaje eliminado') })}
                    onPress={() => setSelected({ key: item.key, editable: item.pending || Date.now() - item.at < EDIT_WINDOW })}>
                    {bubble(item)}
                  </Pressy>
                ) : (
                  <View style={{ maxWidth: '80%' }}>{bubble(item)}</View>
                )}
              </Animated.View>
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
