// Textos que llegan de la base de datos (en español) y la app muestra en el idioma del teléfono
import { lang, tr } from './i18n';
import { parseInvite } from './invite';
import type { AppNotification, Game } from './types';

/** La descripción en inglés está en games.description_en (db.sql); si falta, se muestra la española */
export const gameDescription = (game: Game) => (lang === 'en' && game.description_en) || game.description;

/** El texto con que el servidor avisa de un mensaje eliminado (en español o ya traducido) */
export const isDeletedContent = (content: string) =>
  content === '🚫 Mensaje eliminado' || content === tr('🚫 Mensaje eliminado');

/** Mensajes que escribe el servidor: el de «Invitar a jugar» y el de un mensaje borrado */
export function localizeContent(content: string) {
  // la invitación lleva debajo el enlace al juego: en vistas previas y avisos solo va el texto
  const invite = parseInvite(content);
  if (invite) return tr('¡Te invito a jugar a {game}!', { game: invite.title });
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
    case 'friend_playing': {
      const game = / está jugando a (.+)$/.exec(body)?.[1];
      return { ...notification, title: tr('¡A jugar!'), body: game ? tr('{name} está jugando a {game}', { name, game }) : body };
    }
    default:
      return notification;
  }
}
