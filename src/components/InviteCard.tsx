// Invitación a una sala dentro del chat: su fondo, el texto y un botón que la abre
import { router } from 'expo-router';
import { DoorOpen } from 'lucide-react-native';
import { View } from 'react-native';

import { RoomArt } from './RoomArt';
import { Text } from './Text';
import { Pressy } from './ui';
import { useCached } from '@/hooks/useCached';
import { getRoom, ROOM_COLORS } from '@/lib/rooms';
import { tr } from '@/lib/i18n';

/** Mientras no se conoce la sala (sin conexión, eliminada...) */
const PLAIN = { color: ROOM_COLORS[0], color_end: '#0d1030', icon: 'users' };

export function InviteCard({ roomId, title, mine }: { roomId: string; title: string; mine: boolean }) {
  const { data } = useCached(`room:${roomId}`, async () => ({ room: await getRoom(roomId) }), { every: 60000 });
  return (
    <View style={{ width: 232 }} className="gap-2.5">
      <View style={{ width: 232, height: 110 }}>
        <RoomArt room={data?.room ?? PLAIN} radius={18} />
      </View>
      <Text className="text-base font-bold text-white">{tr('¡Te invito a la sala «{room}»!', { room: title })}</Text>
      <Pressy label={tr('Ir a {room}', { room: title })} onPress={() => router.push(`/room/${roomId}`)}
        className={`h-10 flex-row items-center justify-center gap-2 rounded-full ${mine ? 'bg-white/20' : 'bg-indigo-500'}`}>
        <DoorOpen size={16} color="#fff" />
        <View>
          <Text className="text-sm font-bold text-white">{mine ? tr('Ver la sala') : tr('Entrar en la sala')}</Text>
        </View>
      </Pressy>
    </View>
  );
}
