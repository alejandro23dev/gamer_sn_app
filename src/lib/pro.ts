// PRO Player: la suscripción que se paga con GP. Quien manda es el servidor (db.sql);
// esto solo decide qué se enseña, también sin conexión.
export const FREE_ALIAS_DAYS = 30;
export const PRO_ALIAS_DAYS = 15;
/** Cuánto dura cada pago */
export const PRO_DAYS = 30;
/** Desde cuántos días antes de caducar se puede renovar (igual que buy_pro) */
export const RENEW_DAYS = 7;

export const isPro = (player?: { pro_until?: string | null } | null) =>
  !!player?.pro_until && Date.parse(player.pro_until) > Date.now();
