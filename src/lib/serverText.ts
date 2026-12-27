// Textos que llegan de la base de datos (en español) y la app muestra en el idioma del teléfono
import { lang, locale, tr } from './i18n';
import { parseInvite } from './invite';
import type { AppNotification } from './types';

/** El texto con que el servidor avisa de un mensaje eliminado (en español o ya traducido) */
export const isDeletedContent = (content: string) =>
  content === '🚫 Mensaje eliminado' || content === tr('🚫 Mensaje eliminado');

/** Mensajes que escribe el servidor: los de invitar a una sala o a jugar, el de enviar una publicación y el de un mensaje borrado */
export function localizeContent(content: string) {
  // la invitación lleva debajo el enlace directo: en vistas previas y avisos solo va el texto
  const invite = parseInvite(content);
  if (invite) {
    if (invite.kind === 'post') return tr('Te comparto una publicación de «{name}»', { name: invite.title });
    return invite.kind === 'room'
      ? tr('¡Te invito a la sala «{room}»!', { room: invite.title })
      : tr('¡Te invito a jugar a {game}!', { game: invite.title });
  }
  // cualquier otro texto lo escribió una persona: se deja como está
  return content === '🚫 Mensaje eliminado' ? tr('🚫 Mensaje eliminado') : content;
}

/** El historial guarda los avisos en español: se rehacen a partir de su tipo y quién los provocó */
export function localizeNotification(notification: AppNotification): AppNotification {
  if (lang === 'es') return notification;
  const { type, title, body, from } = notification;
  const name = from.alias;
  switch (type) {
    case 'message':
      return {
        ...notification,
        title: title.replace(/ \((\d+) mensajes\)$/, (_, n: string) => tr('{name} ({n} mensajes)', { name: '', n })),
        body: localizeContent(body),
      };
    case 'friend_request':
      return { ...notification, title: tr('Solicitud de amistad'), body: tr('{name} quiere ser tu amigo', { name }) };
    case 'friend_accept':
      return { ...notification, title: tr('Solicitud aceptada'), body: tr('{name} ya es tu amigo. ¡Escríbele!', { name }) };
    // db.sql: event_invite, respond_event, send_event_reminders y delete_event
    case 'event_invite': {
      const event = / te invita a «(.+)»$/.exec(body)?.[1];
      return { ...notification, title: tr('Invitación a un evento'), body: event ? tr('{name} te invita a «{event}»', { name, event }) : body };
    }
    case 'event_accept': {
      const event = / se apunta a «(.+)»$/.exec(body)?.[1];
      return { ...notification, title: tr('Evento'), body: event ? tr('{name} se apunta a «{event}»', { name, event }) : body };
    }
    case 'event_cancel': {
      const event = / ha cancelado «(.+)»$/.exec(body)?.[1];
      return { ...notification, title: tr('Evento cancelado'), body: event ? tr('{name} ha cancelado «{event}»', { name, event }) : body };
    }
    case 'event_reminder': {
      const match = /^En (?:(\d+) horas?|menos de una hora) arranca (?:tu evento «(.+)»|el evento «(.+)» de .+)$/.exec(body);
      if (!match) return { ...notification, title: tr('Recordatorio de evento') };
      const [, hours, mine, theirs] = match;
      const when = hours ? (hours === '1' ? tr('en 1 hora') : tr('en {n} horas', { n: hours })) : tr('en menos de una hora');
      return {
        ...notification,
        title: tr('Recordatorio de evento'),
        body: mine ? tr('Tu evento «{event}» empieza {when}', { event: mine, when })
          : tr('El evento «{event}» de {name} empieza {when}', { event: theirs, name, when }),
      };
    }
    case 'friend_playing': {
      const game = / está jugando a (.+)$/.exec(body)?.[1];
      return { ...notification, title: tr('¡A jugar!'), body: game ? tr('{name} está jugando a {game}', { name, game }) : body };
    }
    // db.sql: notify_like
    case 'post_like': {
      const n = / y a (\d+) más les gusta tu publicación$/.exec(body)?.[1];
      return {
        ...notification,
        title: tr('Nuevo Me gusta'),
        body: n ? tr('A {name} y a {n} más les gusta tu publicación', { name, n }) : tr('A {name} le gusta tu publicación', { name }),
      };
    }
    // db.sql: notify_tag
    case 'post_tag':
      return { ...notification, title: tr('Te han etiquetado'), body: tr('{name} te ha etiquetado en una publicación', { name }) };
    // db.sql: notify_comment_mention y notify_room_message
    case 'comment_mention':
    case 'room_message': {
      const text = /^\S+ te ha mencionado: ([\s\S]*)$/.exec(body)?.[1];
      return {
        ...notification,
        title: type === 'comment_mention' ? tr('Te han mencionado') : title,
        body: text === undefined ? body : tr('{name} te ha mencionado: {text}', { name, text }),
      };
    }
    // db.sql: admin_gift_pro. «… hasta el 20 de enero de 2027.»
    case 'pro_gift': {
      const match = / hasta el (\d+) de (\p{L}+) de (\d+)\.$/u.exec(body);
      const month = match ? MONTHS.indexOf(match[2]) : -1;
      const date = match && month >= 0
        ? new Date(Number(match[3]), month, Number(match[1])).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
        : null;
      return {
        ...notification,
        title: tr('¡Te han regalado PRO Player!'),
        body: date ? tr('El desarrollador de Players te regala PRO Player hasta el {date}.', { date }) : body,
      };
    }
    default:
      return notification;
  }
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre',
  'noviembre', 'diciembre'];
