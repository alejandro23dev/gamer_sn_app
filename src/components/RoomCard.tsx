// Tarjeta vertical de una sala, con cuántos jugadores tiene, cuántos hay en línea y lo que conviene saber de ella
import { Crown, Lock, Users } from 'lucide-react-native';
import { View } from 'react-native';

import { RoomArt } from './RoomArt';
import { Text } from './Text';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { CARD_RATIO, cardShadow } from '@/lib/theme';
import type { Room } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function RoomCard({ room, width, radius = 14 }: { room: Room; width: number; radius?: number }) {
  const { session } = useAuth();
  const mine = room.owner_id === session?.user.id;
  const unread = useAppData().roomUnread[room.id] ?? 0;
  const note = room.suspended ? tr('Suspendida') : room.invited && !room.is_member ? tr('Invitación') : null;
  return (
    <View style={{
      width, height: width * CARD_RATIO, borderRadius: radius, backgroundColor: '#0d1030',
      boxShadow: cardShadow(room.color),
    }}>
      <RoomArt room={room} radius={radius} iconSize={width * 0.4} />
      {unread > 0 && (
        <View accessible accessibilityLabel={tr('{n} mensajes sin leer', { n: unread })}
          className="absolute -bottom-1.5 -right-1.5 min-w-5 items-center rounded-full bg-rose-500 px-1.5 py-0.5">
          <Text className="text-[11px] font-bold text-white">{unread > 99 ? '99+' : unread}</Text>
        </View>
      )}
      {/* jugadores en total y en línea: uno bajo otro, para dejar sitio a la estrella de favorita */}
      <View className="absolute left-1.5 top-1.5 items-start gap-1">
        <View accessible accessibilityLabel={tr(room.members === 1 ? '1 miembro' : '{n} miembros', { n: room.members })}
          className="flex-row items-center gap-1 rounded-full bg-black/75 px-2 py-0.5">
          <Users size={10} color="#fff" />
          <Text className="text-[11px] font-bold text-white">{room.members}</Text>
        </View>
        <View accessible accessibilityLabel={tr('{n} en línea', { n: room.online })}
          className="flex-row items-center gap-1 rounded-full bg-black/75 px-2 py-0.5">
          <View className={`h-2 w-2 rounded-full ${room.online > 0 ? 'bg-emerald-400' : 'bg-slate-500'}`} />
          <Text className="text-[11px] font-bold text-white">{room.online}</Text>
        </View>
      </View>
      <View className="absolute bottom-1.5 left-1.5 right-1.5 flex-row items-center gap-1">
        {mine && (
          <View accessible accessibilityLabel={tr('Eres el administrador')} className="rounded-full bg-black/70 p-1">
            <Crown size={12} color="#fbbf24" />
          </View>
        )}
        {!room.is_public && (
          <View accessible accessibilityLabel={tr('Sala privada')} className="rounded-full bg-black/70 p-1">
            <Lock size={12} color="#fff" />
          </View>
        )}
        {note && (
          <Text numberOfLines={1}
            className={`shrink overflow-hidden rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold ${room.suspended ? 'text-amber-300' : 'text-cyan-300'}`}>
            {note}
          </Text>
        )}
      </View>
    </View>
  );
}
