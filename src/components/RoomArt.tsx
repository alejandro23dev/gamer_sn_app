// El dibujo de una sala: su fondo de dos colores y su icono
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { ROOM_ICONS } from '@/lib/rooms';
import type { Room } from '@/lib/types';

export type RoomLook = Pick<Room, 'color' | 'color_end' | 'icon'>;

/** Ocupa todo su contenedor */
export function RoomArt({ room, radius = 16, iconSize = 40 }: { room: RoomLook; radius?: number; iconSize?: number }) {
  const Icon = ROOM_ICONS[room.icon] ?? ROOM_ICONS.users;
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <LinearGradient colors={[room.color, room.color_end]} style={StyleSheet.absoluteFill} />
      <View className="flex-1 items-center justify-center">
        <Icon size={iconSize} color="#ffffffe6" />
      </View>
    </View>
  );
}
