import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Bell, BellOff, ChevronLeft, DoorOpen, Globe, Lock, LogOut, MessageCircle, RefreshCw, Settings, Share2, Trash2, UserMinus,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showDialog } from '@/components/Dialog';
import { FavoriteButton } from '@/components/FavoriteButton';
import { InviteSheet } from '@/components/InviteSheet';
import { PlayerRow } from '@/components/PlayerRow';
import { ReportRoom } from '@/components/ReportRoom';
import { RoomCard } from '@/components/RoomCard';
import { RoomForm } from '@/components/RoomForm';
import { RoomSkeleton, RowsSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Button, Empty, ErrorNote, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useOnline } from '@/hooks/useNetwork';
import { daysUntil } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { readCache, writeCache } from '@/lib/local';
import { muteRoom } from '@/lib/roomChat';
import {
  RENEW_DAYS, ROOM_DAYS, canRenew, deleteRoom, genreNames, getRoom, inviteToRoom, joinRoom, leaveRoom, removeRoomMember,
  ROOM_ICONS, renewRoom,
} from '@/lib/rooms';
import { checkSessionError } from '@/lib/session';
import { colors } from '@/lib/theme';
import type { Player, RoomDetail } from '@/lib/types';
import { locale, tr } from '@/lib/i18n';

const day = (value: string) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'long' });

/** Botón redondo, solo con icono */
function Action({ icon: Icon, label, onPress, tone = 'plain', loading, disabled, badge }: {
  icon: LucideIcon;
  /** lo que lee el lector de pantalla */
  label: string;
  onPress: () => void;
  tone?: 'plain' | 'primary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  /** cuántos sin leer */
  badge?: number;
}) {
  const background = { plain: 'bg-white/10', primary: 'bg-indigo-500', danger: 'bg-red-500/15' }[tone];
  return (
    <Pressy label={label} onPress={onPress} disabled={loading || disabled}
      className={`h-11 w-11 items-center justify-center rounded-full ${background} ${disabled ? 'opacity-50' : ''}`}>
      {loading ? <ActivityIndicator color="#fff" /> : <Icon size={20} color={tone === 'danger' ? '#fca5a5' : '#fff'} />}
      {!!badge && (
        <View className="absolute -right-1 -top-1 min-w-5 items-center rounded-full bg-rose-500 px-1.5 py-0.5">
          <Text className="text-[11px] font-bold text-white">{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </Pressy>
  );
}

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { session, profile, refreshProfile } = useAuth();
  const online = useOnline();
  const me = session!.user.id;
  const { roomUnread, refresh } = useAppData();
  const unread = roomUnread[id] ?? 0;
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState(false);

  const { data, error, reload } = useCached(
    `room:${id}`,
    async () => ({ room: await getRoom(id) }),
    { every: 10000 },
  );
  const room: RoomDetail | null = data?.room ?? null;
  const mine = room?.owner_id === me;
  const Icon = ROOM_ICONS[room?.icon ?? 'users'] ?? ROOM_ICONS.users;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function act(name: string, action: () => Promise<unknown>) {
    setBusy(name);
    setActionError(null);
    try {
      await action();
      await reload();
    } catch (e) {
      checkSessionError(e);
      setActionError(friendlyError(e));
    }
    setBusy(null);
  }

  const join = () => act('join', async () => {
    if ((await joinRoom(id)) !== 'ok') setActionError(tr('Esta sala no está disponible.'));
  });

  async function renew(current: RoomDetail) {
    const accepted = await showDialog({
      title: tr('¿Renovar la sala?'),
      message: tr('Se descontarán {price} GP de tu saldo y sumará {days} días.', { price: current.price, days: ROOM_DAYS }),
      confirmText: tr('Pagar {price} GP', { price: current.price }),
      cancelText: tr('Cancelar'),
      icon: RefreshCw,
    });
    if (!accepted) return;
    await act('renew', async () => {
      const { result, gp } = await renewRoom(id);
      writeCache(me, 'profile', { ...readCache<Player>(me, 'profile'), gp });
      refreshProfile();
      if (result === 'not_enough') setActionError(tr('No tienes GP suficientes.'));
      if (result === 'gone') setActionError(tr('Esta sala no está disponible.'));
    });
  }

  async function remove() {
    const accepted = await showDialog({
      title: tr('¿Eliminar la sala?'),
      message: tr('Se eliminará para todos sus miembros y no se devuelven los GP.'),
      confirmText: tr('Eliminar'),
      cancelText: tr('Cancelar'),
      danger: true,
      icon: Trash2,
    });
    if (!accepted) return;
    await act('delete', async () => {
      await deleteRoom(id);
      back();
    });
  }

  async function leave(current: RoomDetail) {
    const accepted = await showDialog({
      title: tr('¿Salir de la sala?'),
      message: current.is_public
        ? tr('Podrás volver a unirte cuando quieras.')
        : tr('Es privada: para volver necesitarás otra invitación.'),
      confirmText: tr('Salir'),
      cancelText: tr('Cancelar'),
      danger: true,
      icon: LogOut,
    });
    if (!accepted) return;
    await act('leave', async () => {
      await leaveRoom(id);
      if (!current.is_public) back();
    });
  }

  /** Cada miembro decide si el chat de la sala le avisa; el icono dice cómo está */
  const muteAction = (current: RoomDetail) => (
    <Action icon={current.muted ? BellOff : Bell} loading={busy === 'mute'} disabled={!online}
      label={current.muted ? tr('Activar notificaciones de la sala') : tr('Silenciar notificaciones de la sala')}
      onPress={() => act('mute', () => muteRoom(me, id, !current.muted))} />
  );

  async function expel(player: Player) {
    const accepted = await showDialog({
      title: tr('Expulsar de la sala'),
      message: tr('¿Quitar a {name} de la sala?', { name: player.alias }),
      confirmText: tr('Expulsar'),
      cancelText: tr('Cancelar'),
      danger: true,
      icon: UserMinus,
    });
    if (accepted) await act('expel', () => removeRoomMember(id, player.id));
  }

  return (
    <View className="flex-1 bg-night">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {room ? (
          <>
            {/* el fondo que eligió su administrador */}
            <View style={{ height: insets.top + 180, overflow: 'hidden' }}>
              <LinearGradient colors={[room.color, room.color_end]} style={StyleSheet.absoluteFill} />
              <View className="flex-1 items-center justify-center opacity-25" style={{ paddingTop: insets.top }}>
                <Icon size={120} color="#fff" />
              </View>
              <LinearGradient colors={['#05060f55', '#05060f00', colors.night]} style={StyleSheet.absoluteFill} />
            </View>
            <View className="-mt-16 flex-row items-end gap-4 px-5">
              <Animated.View entering={ZoomIn.duration(350)}>
                <RoomCard room={room} width={100} radius={16} />
              </Animated.View>
              <View className="flex-1 gap-1 pb-1">
                <Text className="text-2xl font-black text-white">{room.title}</Text>
                <View className="flex-row items-center gap-1.5">
                  {room.is_public ? <Globe size={13} color="#cbd5e1" /> : <Lock size={13} color="#cbd5e1" />}
                  <Text className="text-xs text-slate-300">
                    {[
                      room.is_public ? tr('Pública') : tr('Privada'),
                      tr(room.members === 1 ? '1 miembro' : '{n} miembros', { n: room.members }),
                      tr('{n} en línea', { n: room.online }),
                    ].join(' · ')}
                  </Text>
                </View>
              </View>
            </View>

            <Animated.View entering={FadeInDown.delay(100)} style={{ paddingHorizontal: 20, paddingTop: 16, gap: 14 }}>
              {!!room.genres.length && (
                <View className="flex-row flex-wrap gap-2">
                  {genreNames(room.genres).map((name) => (
                    <Text key={name} className="overflow-hidden rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200">
                      {name}
                    </Text>
                  ))}
                </View>
              )}
              {!!room.description && <Text className="leading-6 text-slate-300">{room.description}</Text>}

              {room.suspended ? (
                <View className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
                  <Text className="text-sm font-bold text-amber-200">{tr('Sala suspendida')}</Text>
                  <Text className="text-sm leading-5 text-amber-100">
                    {mine
                      ? tr('Renuévala antes del {date} o se eliminará.', { date: day(room.delete_at) })
                      : tr('Si su administrador no la renueva, se eliminará el {date}.', { date: day(room.delete_at) })}
                  </Text>
                </View>
              ) : mine && (
                <Text className={`text-xs ${canRenew(room) ? 'text-amber-300' : 'text-slate-400'}`}>
                  {tr('Activa hasta el {date}.', { date: day(room.paid_until) })}{' '}
                  {canRenew(room)
                    ? tr(daysUntil(room.paid_until) === 1 ? 'Queda 1 día.' : 'Quedan {n} días.', { n: daysUntil(room.paid_until) })
                    : tr('Podrás renovar cuando queden {n} días o menos.', { n: RENEW_DAYS })}
                </Text>
              )}

              <ErrorNote message={actionError} />
              {!mine && room.is_member && (
                <Button title={unread ? tr('Chat de la sala ({n})', { n: unread }) : tr('Chat de la sala')} icon={MessageCircle}
                  onPress={() => router.push(`/room-chat/${id}`)} />
              )}
              {!room.is_member && !room.suspended && (
                <Button title={tr('Unirme a la sala')} icon={DoorOpen} loading={busy === 'join'} disabled={!online} onPress={join} />
              )}
              {!room.is_member && room.invited && (
                <Button title={tr('Rechazar invitación')} icon={X} variant="ghost" loading={busy === 'leave'} disabled={!online}
                  onPress={() => act('leave', async () => { await leaveRoom(id); back(); })} />
              )}
              {mine && (
                <View className="flex-row flex-wrap justify-center gap-2.5">
                  {/* suspendida también se puede abrir: se lee, pero no se escribe */}
                  <Action icon={MessageCircle} label={unread ? tr('Chat de la sala ({n})', { n: unread }) : tr('Chat de la sala')}
                    tone="primary" badge={unread} onPress={() => router.push(`/room-chat/${id}`)} />
                  {muteAction(room)}
                  {!room.suspended && (
                    <Action icon={Share2} label={tr('Invitar a un amigo')} disabled={!online}
                      onPress={() => setInviting(true)} />
                  )}
                  {canRenew(room) && (
                    <Action icon={RefreshCw} label={tr('Renovar por {price} GP', { price: room.price })} loading={busy === 'renew'}
                      disabled={!online || (profile?.gp ?? 0) < room.price} onPress={() => renew(room)} />
                  )}
                  {!room.suspended && (
                    <Action icon={Settings} label={tr('Configurar sala')} disabled={!online} onPress={() => setEditing(true)} />
                  )}
                  <Action icon={Trash2} label={tr('Eliminar sala')} tone="danger" loading={busy === 'delete'} disabled={!online}
                    onPress={remove} />
                </View>
              )}
              {mine && canRenew(room) && (profile?.gp ?? 0) < room.price && (
                <Text className="text-center text-xs text-slate-400">
                  {tr('Te faltan {n} GP. Reclama tu racha cada día para conseguirlos.', { n: room.price - (profile?.gp ?? 0) })}
                </Text>
              )}
              {!mine && room.is_member && (
                <View className="flex-row justify-center gap-2.5">
                  {muteAction(room)}
                  {!room.suspended && room.is_public && (
                    <Action icon={Share2} label={tr('Invitar a un amigo')} disabled={!online} onPress={() => setInviting(true)} />
                  )}
                  <Action icon={LogOut} label={tr('Salir de la sala')} tone="danger" loading={busy === 'leave'} disabled={!online}
                    onPress={() => leave(room)} />
                </View>
              )}
            </Animated.View>

            <Section title={tr('Miembros ({n})', { n: room.members })} />
            {room.people.map((p, i) => (
              <PlayerRow key={p.id} player={p} index={i}
                preview={p.id === room.owner_id
                  ? <Text className="text-xs font-bold text-amber-300">{tr('Administrador')}</Text>
                  : undefined}
                right={mine && p.id !== me ? (
                  <Pressy label={tr('Expulsar a {name}', { name: p.alias })} disabled={!!busy || !online} onPress={() => expel(p)}
                    className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
                    <UserMinus size={18} color="#fca5a5" />
                  </Pressy>
                ) : undefined} />
            ))}

            {/* contenido de otros usuarios: se puede reportar la sala */}
            {!mine && (
              <>
                <Section title={tr('¿Algo va mal con esta sala?')} />
                <View className="px-5">
                  <ReportRoom room={room} />
                </View>
              </>
            )}
          </>
        ) : data || error ? (
          <View style={{ paddingTop: insets.top + 80 }}>
            <ErrorNote message={error} />
            {data && <Empty icon={DoorOpen} text={tr('Esta sala no está disponible.')} />}
          </View>
        ) : (
          <>
            <RoomSkeleton />
            <RowsSkeleton count={3} />
          </>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 16, top: insets.top + 8 }}>
        <Pressy label={tr('Volver')} onPress={back}
          className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
          <ChevronLeft color="#fff" size={22} />
        </Pressy>
      </View>
      {room && (
        <View style={{ position: 'absolute', right: 16, top: insets.top + 8 }}>
          <FavoriteButton item={room} size={40} />
        </View>
      )}
      {room && inviting && (
        <InviteSheet visible onClose={() => setInviting(false)}
          intro={tr('Le llegará un mensaje para entrar en')} name={room.title}
          exclude={room.people.map((p) => p.id)}
          empty={tr('No tienes amigos fuera de esta sala a los que invitar.')}
          send={async (friend) => {
            await inviteToRoom(friend, room.id);
            refresh(); // la invitación llega como mensaje: se descarga para verla en el chat
          }} />
      )}
      {room && editing && (
        <RoomForm room={room} price={room.price} onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            reload();
          }} />
      )}
    </View>
  );
}
