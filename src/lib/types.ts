import type { Mention } from './userMentions';

/** Un juego del catálogo (tabla games, db.sql) */
export type Game = {
  id: string;
  title: string;
  genre: string;
  platforms: string[];
  description: string;
  /** la misma en inglés; vacía si no se ha escrito */
  description_en: string;
  release_year: number | null;
  accent_color: string;
  play_mode: '' | 'solo' | 'coop' | 'both' | 'versus';
  /** null: sin confirmar */
  crossplay: boolean | null;
  is_goty?: boolean;
};

/** Una sala tal como llega de db.sql (room_json) */
export type Room = {
  id: string;
  /** su administrador */
  owner_id: string;
  title: string;
  description: string;
  /** tipos de juegos (ver ROOM_GENRES en lib/rooms.ts) */
  genres: string[];
  is_public: boolean;
  /** fondo: colores de arriba y de abajo */
  color: string;
  color_end: string;
  icon: string;
  /** pasada esta fecha queda suspendida */
  paid_until: string;
  suspended: boolean;
  /** cuándo se elimina si no se renueva */
  delete_at: string;
  is_member: boolean;
  invited: boolean;
  /** tienes silenciado su chat */
  muted?: boolean;
  members: number;
  online: number;
};

export type RoomInput = Pick<Room, 'title' | 'description' | 'genres' | 'is_public' | 'color' | 'color_end' | 'icon'>;

/** La promoción, tal como la ve quien administra una sala */
export type RoomRanking = {
  /** GP que ha puesto la suya */
  promo_gp: number;
  /** puesto de la suya; null si aún no ha puesto nada */
  place: number | null;
  /** las 5 primeras */
  top: { id: string; title: string; color: string; promo_gp: number; place: number }[];
};

export type RoomMessage = {
  id: number;
  room_id: string;
  sender_id: string;
  content: string;
  client_id: string | null;
  reply_to: number | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  alias: string;
  avatar_icon: string;
  avatar_color: string;
  /** los amigos de quien lo escribe que menciona. No viene si falta actualizar db.sql */
  mentions?: Mention[];
  /** en las respuestas, lo citado (si aún puedes verlo) */
  quote?: { sender_id: string; alias: string; content: string; deleted: boolean; key: string };
  /** solo en los tuyos: a cuántos iba, a cuántos ha llegado y cuántos lo han leído */
  total?: number;
  delivered?: number;
  read?: number;
};

export type RoomChat = {
  /** false: la sala está suspendida */
  can_write: boolean;
  /** del más nuevo al más antiguo */
  messages: RoomMessage[];
};

/** Con sus miembros y lo que cuesta renovarla */
export type RoomDetail = Room & { price: number; people: Player[] };

export type Player = {
  id: string;
  alias: string;
  avatar_icon: string;
  avatar_color: string;
  bio: string;
  is_online: boolean;
  gp: number;
  country: string;
  lang_primary: string;
  lang_secondary: string;
  /** plataforma principal; vacía si aún no la ha elegido */
  platform?: string;
  /** solo llega en tu propio perfil */
  show_online?: boolean | null;
  /** salas favoritas; solo llega en tu propio perfil */
  favorite_rooms?: string[] | null;
  /** juegos favoritos; solo llega en tu propio perfil */
  favorite_games?: string[] | null;
  /** a qué juega ahora; vacío si a nada o si no quiere mostrarse */
  current_game_id?: string | null;
  /** última vez en línea; vacía si no quiere mostrarse */
  last_online_at?: string | null;
  /** hasta cuándo no puedes volver a cambiar el alias; solo llega en tu propio perfil */
  alias_locked_until?: string | null;
  /** PRO Player hasta esta fecha (ver lib/pro.ts) */
  pro_until?: string | null;
};

export type BlockedUser = Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'platform' | 'pro_until'>;

/** Amigo, solicitud o contacto guardado en el teléfono */
export type KnownPlayer = Player & {
  /** fecha del último cambio de su perfil; vacía si aún no se ha descargado entero */
  version: string;
  accounts: LinkedAccount[];
};

/** Lo que cambia a cada momento, aparte del perfil guardado */
export type Presence = Record<string, {
  is_online: boolean;
  current_game_id?: string | null;
  last_online_at?: string | null;
}>;

export type RankedPlayer = Pick<Player,
  'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'platform' | 'country' | 'pro_until' | 'is_online'
> & { points: number; place: number };

/** Un jugador y en qué quedó la solicitud de afiliado entre los dos (db.sql: my_affiliates) */
export type Affiliate = Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'platform' | 'pro_until'> & {
  status: 'pending' | 'accepted' | 'rejected';
};

/** referrer: a quien pusiste al registrarte. affiliates: quienes te pusieron a ti. reward: GP para cada uno */
export type Affiliates = { reward: number; referrer: Affiliate | null; affiliates: Affiliate[] };

/** Un aviso del historial (pestaña Notificaciones), con quién lo provocó */
export type AppNotification = {
  id: number;
  type: 'message' | 'friend_request' | 'friend_accept' | 'friend_playing' | 'room_message'
    | 'event_invite' | 'event_accept' | 'event_reminder' | 'event_cancel' | 'post_like' | 'post_tag'
    | 'comment_mention'
    /** el administrador te regala PRO (from eres tú) */
    | 'pro_gift';
  /** en los avisos del chat de una sala, cuál es */
  room?: string | null;
  /** en los avisos de un evento, cuál es */
  event?: string | null;
  /** en los de Me gusta, las etiquetas y las menciones, la publicación */
  post?: string | null;
  title: string;
  body: string;
  created_at: string;
  from: Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'pro_until'>;
};

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted';
};

export type Message = {
  id: number;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
  client_id: string | null;
  /** el mensaje al que responde, si es una respuesta */
  reply_to: number | null;
  delivered_at: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  updated_at: string;
};

export type Provider = 'steam' | 'xbox' | 'psn';

export type LinkedAccount = {
  user_id: string;
  provider: Provider;
  external_id: string;
  external_name: string;
  verified: boolean;
};
