import { locale, tr } from './i18n';
// Único punto donde un error técnico se convierte en lo que lee el usuario.
// El detalle real solo se escribe en la consola de desarrollo.
export const SERVER_ERROR = tr('Ha ocurrido un error en el servidor, inténtelo más tarde.');
export const OFFLINE_ERROR = tr('No se pudo conectar. Revise su conexión a internet.');
export const ALIAS_TAKEN = tr('Su alias ya está registrado.');
export const EMAIL_TAKEN = tr('Su correo ya está registrado.');
export const AFFILIATE_NOT_FOUND = tr('No existe ningún jugador con ese alias.');
export const SESSION_REPLACED = tr('Tu cuenta se ha abierto en otro dispositivo. Solo puede estar activa en uno a la vez.');

/** Lo que dice la base de datos de una cuenta suspendida (db.sql: suspension_of) */
export type Suspension = { reason: string | null; days: number | null; until: string | null };

/** Explica la suspensión: motivo y duración. Sin datos, al menos que está suspendida */
export function suspensionText(suspension: Suspension | null) {
  if (!suspension) return tr('Tu cuenta está suspendida.');
  const { reason, days, until } = suspension;
  const end = until
    && new Date(until).toLocaleString(locale, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  let duration = tr('permanente');
  if (end) duration = days ? tr('{duration} (hasta el {end})', { duration: tr(days === 1 ? '1 día' : '{n} días', { n: days }), end }) : tr('hasta el {end}', { end });
  return [
    tr('Tu cuenta ha sido suspendida.'),
    reason ? tr('Motivo: {reason}', { reason }) : null,
    tr('Duración: {duration}', { duration }),
  ].filter(Boolean).join('\n');
}

/** Al intentar entrar con una cuenta suspendida */
export class SuspendedError extends Error {
  constructor(public suspension: Suspension | null) {
    super('user_banned');
  }
}

/** Código de error de la base de datos cuando esta sesión ya no es la activa (db.sql: assert_session) */
export const SESSION_REPLACED_CODE = 'NX001';

/** Error que devuelve la función nexo-auth: `code` dice qué pasó y `retryAfter` cuánto esperar */
export class AuthCodeError extends Error {
  constructor(public code: string, public retryAfter?: number, public words?: string[]) {
    super(code);
  }
}

/** Error del servidor de imágenes (hosting/upload.php): `code` es lo que responde en `error` */
export class UploadError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const UPLOAD_ERRORS: Record<string, string> = {
  not_configured: tr('Las fotos aún no están activadas.'),
  rate_limited: tr('Estás subiendo fotos muy rápido. Espera un poco.'),
  too_large: tr('La foto es demasiado grande.'),
  invalid_image: tr('Esa foto no se puede usar. Elige otra (JPG, PNG o WebP).'),
  quota_exceeded: tr('Has llegado al máximo de fotos guardadas. Elimina alguna publicación.'),
  unreadable: tr('No se pudo abrir ese archivo. Elige otro.'),
  invalid_video: tr('Ese video no se puede usar. Prueba con otro.'),
  compress_failed: tr('No se pudo comprimir el video. Prueba a recortarlo o elige otro.'),
  video_too_long: tr('El video es demasiado largo: como máximo, 60 segundos.'),
  video_too_large: tr('El video pesa demasiado. Prueba con uno más corto.'),
  video_rate_limited: tr('Estás subiendo videos muy rápido. Espera un poco.'),
  video_quota_exceeded: tr('Has llegado al máximo de videos guardados. Elimina alguna publicación.'),
  unauthorized: tr('Tu sesión ha caducado. Vuelve a iniciar sesión.'),
};

export const isSessionError = (error: unknown) =>
  (error as { code?: string } | null)?.code === SESSION_REPLACED_CODE;

function waitText(seconds?: number) {
  if (!seconds) return tr('unos minutos');
  return seconds < 90 ? tr('{n} segundos', { n: seconds }) : tr('{n} minutos', { n: Math.ceil(seconds / 60) });
}

const CODE_ERRORS: Record<string, string> = {
  invalid_code: tr('El código no es correcto.'),
  code_expired: tr('El código ha caducado. Pide uno nuevo.'),
  too_many_attempts: tr('Demasiados intentos con ese código. Pide uno nuevo.'),
  invalid_email: tr('Escribe un correo válido.'),
  invalid_alias: tr('El alias no es válido.'),
  alias_not_allowed: tr('Ese alias no está permitido. Elige otro.'),
  invalid_platform: tr('Elige la plataforma en la que más juegas.'),
  weak_password: tr('La contraseña necesita al menos 8 caracteres y no puede ser demasiado débil.'),
  send_failed: tr('No se pudo enviar el correo. Inténtalo de nuevo en unos minutos.'),
  unauthorized: tr('Tu sesión ha caducado. Vuelve a iniciar sesión.'),
  forbidden: tr('Esta acción no está disponible ahora. Vuelve a iniciar sesión.'),
  already_enabled: tr('La verificación en dos pasos ya está activada.'),
  not_enabled: tr('La verificación en dos pasos no está activada.'),
};

export function friendlyError(error: unknown): string {
  const detail = (error ?? {}) as { message?: string; code?: string; retryAfter?: number; words?: string[]; details?: string };
  const code = detail.code ?? '';
  const message = String(typeof error === 'string' ? error : (detail.message ?? '')).toLowerCase();
  if (__DEV__) console.log('[error]', code, message);

  if (code === 'rate_limited') return tr('Demasiados intentos. Espera {time}.', { time: waitText(detail.retryAfter) });
  if (code === 'alias_not_allowed' && detail.words?.length) {
    return tr('Ese alias no está permitido ("{words}"). Elige otro.', { words: detail.words.join(', ') });
  }
  if (code === 'alias_taken') return ALIAS_TAKEN;
  if (code === 'email_taken') return EMAIL_TAKEN;
  if (code === 'affiliate_not_found') return AFFILIATE_NOT_FOUND;
  if (CODE_ERRORS[code]) return CODE_ERRORS[code];
  if (code === SESSION_REPLACED_CODE) return tr('Tu sesión se ha cerrado.');
  if (code === 'NX003') return tr('Ya enviaste una invitación hace poco. Espera unos minutos.');
  if (code === 'NX007') return tr('Esta sala no está disponible.');
  if (code === 'NX008') return tr('Ya está en la sala.');
  if (code === 'NX010') return tr('El título necesita entre 3 y 40 letras.');
  if (code === 'NX011') return tr('Elige una fecha entre dentro de 5 minutos y dentro de un año.');
  if (code === 'NX012') return tr('Un evento puede tener como mucho 50 invitados.');
  if (code === 'NX013') return tr('Ya tienes 20 eventos programados. Espera a que pase alguno.');
  if (code === 'NX016') return tr('No tienes GP suficientes.');
  if (code === 'NX017') return tr('Vas muy rápido. Espera un poco antes de volver a intentarlo.');
  if (code === 'NX018') return tr('La foto no es válida. Prueba con otra.');
  if (code === 'NX019') return tr('Escribe algo o añade una foto o un video.');
  if (code === 'NX020') return tr('Esta publicación ya no está disponible.');
  if (code === 'NX021') return tr('Ese comentario ya no está disponible.');
  if (code === 'NX015') return tr('Elige a qué juego vais a jugar.');
  if (code === 'NX014') return tr('Este evento ya no está disponible.');
  if (message === 'content_not_allowed') {
    return detail.details
      ? tr('Ese texto contiene lenguaje no permitido ("{words}").', { words: detail.details })
      : tr('Ese texto contiene lenguaje no permitido.');
  }
  if (code === '23505' && message.includes('alias')) return ALIAS_TAKEN;
  if (code === '23505' && message.includes('rooms_title_key')) return tr('Ya existe una sala con ese nombre.');
  if (code === 'user_already_exists' || code === 'email_exists' || message.includes('already registered')) {
    return EMAIL_TAKEN;
  }
  if (code === 'invalid_credentials' || message.includes('invalid login')) return tr('Correo o contraseña incorrectos.');
  if (error instanceof UploadError) return UPLOAD_ERRORS[error.code] ?? SERVER_ERROR;
  if (error instanceof SuspendedError) return suspensionText(error.suspension);
  if (code === 'user_banned') return suspensionText(null);
  if (code === 'email_not_confirmed') return tr('Verifica tu correo antes de entrar.');
  if (code === 'same_password') return tr('La nueva contraseña debe ser distinta de la actual.');
  if (code === 'otp_expired' || code === 'session_not_found') return tr('El enlace ha caducado. Pide uno nuevo.');
  if (code === 'weak_password') return tr('La contraseña es demasiado débil.');
  if (code.includes('rate_limit') || message.includes('rate limit')) return tr('Demasiados intentos. Espere unos minutos.');
  if (/network request failed|failed to fetch|fetch failed|failed to send a request/.test(message)) return OFFLINE_ERROR;
  return SERVER_ERROR;
}
