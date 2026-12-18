// Salas: las crean los jugadores pagando GP. Quien manda es el servidor (db.sql, sección SALAS);
// aquí están las opciones que se pueden elegir y las llamadas.
import {
  Car, Crown, Flame, Gamepad2, Ghost, Heart, Music, Rocket, Shield, Skull, Star, Swords, Target, Trophy,
  Users, Zap, type LucideIcon,
} from 'lucide-react-native';

import { unwrap } from './api';
import { daysUntil } from './dates';
import { tr } from './i18n';
import { supabase } from './supabase';
import type { Room, RoomDetail, RoomInput, RoomRanking } from './types';

/** Cuánto dura cada pago */
export const ROOM_DAYS = 30;
/** Días suspendida antes de eliminarse */
export const GRACE_DAYS = 7;
/** Desde cuántos días antes de caducar se puede renovar (igual que renew_room) */
export const RENEW_DAYS = 7;
/** Precio mientras no llega el del servidor */
export const ROOM_PRICE = 100;
export const MAX_GENRES = 5;
/** Lo que se puede sumar a la promoción en cada pago (igual que promote_room) */
export const PROMO_AMOUNTS = [50, 100, 500];

/** Tipos de juegos. Las mismas claves que la restricción rooms_genres_check de db.sql */
export const ROOM_GENRES = [
  { key: 'shooter', name: tr('Disparos') },
  { key: 'battle_royale', name: 'Battle royale' },
  { key: 'rpg', name: tr('Rol (RPG)') },
  { key: 'action', name: tr('Acción') },
  { key: 'adventure', name: tr('Aventura') },
  { key: 'strategy', name: tr('Estrategia') },
  { key: 'moba', name: 'MOBA' },
  { key: 'sports', name: tr('Deportes') },
  { key: 'racing', name: tr('Carreras') },
  { key: 'fighting', name: tr('Lucha') },
  { key: 'survival', name: tr('Supervivencia') },
  { key: 'sandbox', name: 'Sandbox' },
  { key: 'horror', name: tr('Terror') },
  { key: 'simulation', name: tr('Simulación') },
  { key: 'party', name: tr('Fiesta') },
  { key: 'coop', name: tr('Cooperativo') },
];

export const genreNames = (keys: string[]) =>
  keys.flatMap((key) => ROOM_GENRES.find((g) => g.key === key)?.name ?? []);

/** Los tipos cuyo nombre contiene el texto buscado */
const genreKeys = (term: string) =>
  term ? ROOM_GENRES.filter((g) => g.name.toLowerCase().includes(term)).map((g) => g.key) : [];

/** ¿Sale esta sala al buscar `term` (en minúsculas)? */
export const matchesRoom = (room: Room, term: string) =>
  `${room.title} ${room.description} ${genreNames(room.genres).join(' ')}`.toLowerCase().includes(term);

/** Colores de fondo que puede elegir el administrador */
export const ROOM_COLORS = [
  '#6366f1', '#2563eb', '#0891b2', '#0d9488', '#16a34a', '#ca8a04',
  '#ea580c', '#dc2626', '#db2777', '#9333ea', '#475569', '#0d1030',
];

export const ROOM_ICONS: Record<string, LucideIcon> = {
  users: Users, gamepad: Gamepad2, swords: Swords, target: Target, shield: Shield, skull: Skull,
  ghost: Ghost, rocket: Rocket, car: Car, trophy: Trophy, crown: Crown, flame: Flame,
  zap: Zap, star: Star, heart: Heart, music: Music,
};

export const canRenew = (room: Room) => room.suspended || daysUntil(room.paid_until) <= RENEW_DAYS;

type Balance = { gp: number };

export const listRooms = async (search: string) =>
  unwrap(await supabase.rpc('list_rooms', { p_search: search, p_genres: genreKeys(search) })) as
    { price: number; rooms: Room[] };

/** Las 5 con más promoción, en orden */
export const promotedRooms = async () => unwrap(await supabase.rpc('promoted_rooms')) as Room[];

/** Puestos y presupuestos; null si no administras la sala */
export const roomRanking = async (id: string) =>
  unwrap(await supabase.rpc('room_ranking', { p_id: id })) as RoomRanking | null;

export const promoteRoom = async (id: string, amount: number, payment: string) =>
  unwrap(await supabase.rpc('promote_room', { p_id: id, p_amount: amount, p_payment: payment })) as
    Balance & { result: 'ok' | 'not_enough' | 'unavailable' };

/** null: ya no existe o no la puedes ver */
export const getRoom = async (id: string) =>
  unwrap(await supabase.rpc('get_room', { p_room: id })) as RoomDetail | null;

export const createRoom = async (id: string, room: RoomInput) =>
  unwrap(await supabase.rpc('create_room', { p_id: id, p_room: room })) as
    Balance & { result: 'ok' | 'not_enough' | 'invalid' | 'title_taken' };

export const updateRoom = async (id: string, room: RoomInput) =>
  unwrap(await supabase.rpc('update_room', { p_id: id, p_room: room })) as 'ok' | 'suspended' | 'title_taken';

export const renewRoom = async (id: string) =>
  unwrap(await supabase.rpc('renew_room', { p_id: id })) as
    Balance & { result: 'ok' | 'not_enough' | 'too_early' | 'gone' };

/** Sin avisos de su chat; cada miembro lo decide para sí */
export const setRoomMuted = async (id: string, muted: boolean) =>
  void unwrap(await supabase.rpc('set_room_muted', { p_room: id, p_muted: muted }));

export const deleteRoom = async (id: string) => void unwrap(await supabase.rpc('delete_room', { p_id: id }));

export const joinRoom = async (id: string) =>
  unwrap(await supabase.rpc('join_room', { p_id: id })) as 'ok' | 'unavailable';

/** Salir de la sala o rechazar su invitación */
export const leaveRoom = async (id: string) => void unwrap(await supabase.rpc('leave_room', { p_id: id }));

export const removeRoomMember = async (id: string, user: string) =>
  void unwrap(await supabase.rpc('remove_room_member', { p_id: id, p_user: user }));

export const inviteToRoom = async (friend: string, room: string) =>
  void unwrap(await supabase.rpc('invite_to_room', { p_friend: friend, p_room: room }));
