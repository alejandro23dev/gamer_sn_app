export type Game = {
  id: string;
  slug: string;
  title: string;
  genre: string;
  platforms: string[];
  description: string;
  /** la misma en inglés; vacía o ausente si no se ha escrito */
  description_en?: string;
  release_year: number | null;
  cover_url: string | null;
  banner_url: string | null;
  /** trailer oficial: video directo (.m3u8 o .mp4) */
  trailer_url?: string | null;
  accent_color: string;
  steam_app_id: number | null;
  is_featured: boolean;
  // opcionales: las copias guardadas en el teléfono antes de existir no los traen
  /** compañía que lo creó */
  developer?: string;
  play_mode?: '' | 'solo' | 'coop' | 'both' | 'versus';
  /** null: sin confirmar */
  crossplay?: boolean | null;
  is_goty?: boolean;
};

export type Player = {
  id: string;
  alias: string;
  avatar_icon: string;
  avatar_color: string;
  bio: string;
  current_game_id: string | null;
  is_online: boolean;
  gp: number;
  country: string;
  lang_primary: string;
  lang_secondary: string;
  /** plataforma principal; vacía si aún no la ha elegido */
  platform?: string;
  /** solo llega en tu propio perfil */
  show_online?: boolean | null;
  /** juegos favoritos; solo llega en tu propio perfil */
  favorite_games?: string[] | null;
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
  current_game_id: string | null;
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
  type: 'message' | 'friend_request' | 'friend_accept' | 'friend_playing';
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
