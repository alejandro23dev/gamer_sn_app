// Eventos: un jugador programa una partida a un juego e invita a sus amigos, que la aceptan o la rechazan. Quien manda es
// el servidor (db.sql, sección EVENTOS): aquí están los colores, las llamadas y cómo se escriben las fechas.
import { unwrap } from './api';
import { ago } from './dates';
import { locale, tr } from './i18n';
import { supabase } from './supabase';
import type { Game, Player } from './types';

/** La sección está oculta por ahora: en su sitio está la Tienda. Con `true` vuelve todo: la pestaña, lo de Inicio, el recorrido y las ventajas de PRO. Mientras
 *  tanto los avisos de eventos siguen abriendo cada uno (src/app/event/[id].tsx) */
export const EVENTS_ON: boolean = false;
/** Adónde se vuelve desde un evento */
export const EVENTS_HOME = EVENTS_ON ? '/events' : '/home';

/** Dónde se guarda la lista en el teléfono */
export const EVENTS = 'event-list';
export const HISTORY = 'event-history';
/** Lo que cuesta crear un evento mientras no llega el precio del servidor (gp_rules, fila 'event') */
export const EVENT_PRICE = 100;

/** Como en db.sql: como mucho 50 invitados, y la fecha entre 5 minutos y un año desde ahora */
export const MAX_GUESTS = 50;
export const MIN_LEAD_MS = 5 * 60000;
export const MAX_DAYS_AHEAD = 365;

export const EVENT_COLORS = [
  '#6366f1', '#2563eb', '#0891b2', '#0d9488', '#16a34a', '#ca8a04',
  '#ea580c', '#dc2626', '#db2777', '#9333ea', '#c026d3', '#475569',
];

export type EventStatus = 'pending' | 'accepted' | 'declined';
export type EventPerson = Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'pro_until'>;

export type GameEvent = {
  id: string;
  title: string;
  color: string;
  starts_at: string;
  /** a qué se juega; null si el juego se retiró del catálogo (el organizador elige otro al editarlo) */
  game: Pick<Game, 'id' | 'title' | 'genre' | 'accent_color' | 'is_goty'> | null;
  /** tu papel: lo organizas o tu respuesta a la invitación; open: es de otro jugador y no estás invitado (solo PRO) */
  status: 'owner' | EventStatus | 'open';
  owner: EventPerson;
  /** los invitados (el organizador no está: siempre va). En los de otros jugadores, vacío */
  members: (EventPerson & { status: EventStatus })[];
  /** cuántos van, contando al organizador (no llega de una base de datos sin actualizar) */
  going?: number;
};

/** Lo que cuesta crear uno y los que organizas o a los que te han invitado, por fecha. Los que empezaron hace más
 * de un día ya no llegan. Si eres PRO, en others los próximos de los demás jugadores */
export const listEvents = async () => eventList(unwrap(await supabase.rpc('my_events')));

export type EventList = { price: number; events: GameEvent[]; others: GameEvent[] };

/**
 * La lista siempre con la misma forma. Una base de datos sin actualizar (db.sql anterior al precio en GP) devuelve
 * solo los eventos, sin precio ni juego; y lo guardado en el teléfono puede venir de entonces.
 */
export function eventList(value: unknown): EventList {
  const raw = value as Partial<EventList> | GameEvent[] | null | undefined;
  const events = Array.isArray(raw) ? raw : Array.isArray(raw?.events) ? raw.events : [];
  const others = !Array.isArray(raw) && Array.isArray(raw?.others) ? raw.others : [];
  const price = !Array.isArray(raw) && typeof raw?.price === 'number' ? raw.price : EVENT_PRICE;
  const fix = (e: GameEvent) => ({ ...e, game: e.game ?? null, members: e.members ?? [] });
  return { price, events: events.map(fix), others: others.map(fix) };
}

/** El historial: los que organizaste y a los que fuiste, del más reciente al más antiguo. Se guardan 90 días y ya no se pueden cambiar */
export const pastEvents = async () => unwrap(await supabase.rpc('past_events')) as GameEvent[];

/** El historial, con los que acaban de empezar y aún no estaban en él */
export function withStarted(history: GameEvent[], events: GameEvent[]) {
  const now = events.filter((e) => hasStarted(e) && (e.status === 'owner' || e.status === 'accepted') && !history.some((h) => h.id === e.id));
  return [...now, ...history].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
}

export type EventInput = { title: string; color: string; startsAt: Date; game: string };

const params = (id: string, event: EventInput) => ({
  p_id: id, p_title: event.title, p_color: event.color, p_starts_at: event.startsAt.toISOString(), p_game: event.game,
});

/** Cobra el precio en GP. Devuelve el saldo que queda */
export const createEvent = async (id: string, event: EventInput, friends: string[]) =>
  unwrap(await supabase.rpc('create_event', { ...params(id, event), p_friends: friends })) as { gp: number };

export const updateEvent = async (id: string, event: EventInput) =>
  void unwrap(await supabase.rpc('update_event', params(id, event)));

export const inviteToEvent = async (id: string, friends: string[]) =>
  unwrap(await supabase.rpc('invite_to_event', { p_id: id, p_friends: friends })) as number;

/** Aceptar o rechazar; se puede cambiar de idea hasta que empiece */
export const respondEvent = async (id: string, accept: boolean) =>
  void unwrap(await supabase.rpc('respond_event', { p_id: id, p_accept: accept }));

export const removeEventMember = async (id: string, user: string) =>
  void unwrap(await supabase.rpc('remove_event_member', { p_id: id, p_user: user }));

/** Cancelarlo: avisa a quien iba o no había contestado */
export const deleteEvent = async (id: string) => void unwrap(await supabase.rpc('delete_event', { p_id: id }));

export const hasStarted = (event: GameEvent, now = Date.now()) => Date.parse(event.starts_at) <= now;

/** «mié, 24 dic · 21:00» (con el año si no es este) */
export function eventDate(value: string | Date) {
  const date = new Date(value);
  const day = date.toLocaleDateString(locale, {
    weekday: 'short', day: 'numeric', month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  });
  // «mié» y no «Mié» dentro de la frase, pero empieza en mayúscula
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${eventTime(date)}`;
}

/** «21:00» o «9:00 PM», según el teléfono */
export const eventTime = (date: Date) => date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });

/** «Empieza en 3 días», «Empieza en 5 h», «Ya empezó» y, desde el día siguiente, «ayer», «hace 3 días»… */
export function countdown(value: string, now = Date.now()) {
  const minutes = Math.round((Date.parse(value) - now) / 60000);
  if (minutes <= -24 * 60) return ago(value, now);
  if (minutes <= 0) return tr('Ya empezó');
  if (minutes < 60) return tr('Empieza en {n} min', { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return tr('Empieza en {n} h', { n: hours });
  const days = Math.round(hours / 24);
  return days === 1 ? tr('Empieza mañana') : tr('Empieza en {n} días', { n: days });
}

/** Cuántos van, contando al organizador. En los de otros jugadores no llegan los invitados, solo la cuenta */
export const goingCount = (event: GameEvent) =>
  event.status === 'open' ? event.going ?? 1 : 1 + event.members.filter((m) => m.status === 'accepted').length;
