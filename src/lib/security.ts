// Llamadas a la función nexo-auth (correos con Resend) y a la sesión única
import { AuthCodeError, type Suspension } from './errors';
import { supabase } from './supabase';
import { lang } from './i18n';

export type CodePurpose = 'verify' | 'reset' | 'login' | 'enable_2fa' | 'disable_2fa';

type Reply = {
  ok: boolean; error?: string; retry_after?: number; sent?: boolean; words?: string[];
  alias_available?: boolean; email_available?: boolean;
};

/** Segundos de espera que el servidor impone entre un código y el siguiente */
export const RESEND_WAIT = 60;

async function call(body: Record<string, unknown>): Promise<Reply> {
  const { data, error } = await supabase.functions.invoke('nexo-auth', { body: { ...body, lang } });
  if (error) throw error;
  const reply = data as Reply | null;
  if (!reply?.ok) throw new AuthCodeError(reply?.error ?? 'server', reply?.retry_after, reply?.words);
  return reply;
}

/** Crea la cuenta (sin verificar) y envía el código al correo. affiliate: el alias de quien le invitó, o vacío */
export function registerAccount(
  input: { email: string; password: string; alias: string; platform: string; affiliate: string },
) {
  return call({ action: 'register', ...input });
}

/**
 * ¿Están libres el alias y/o el correo? El servidor limita las comprobaciones por IP
 * (error `rate_limited` con `retryAfter`). Devuelve solo lo que se preguntó.
 */
export async function checkAvailability(input: { alias?: string; email?: string }) {
  const reply = await call({ action: 'check_availability', ...input });
  return { alias: reply.alias_available, email: reply.email_available };
}

/** Envía un código. verify y reset necesitan el correo; los demás usan la sesión */
export function sendCode(purpose: CodePurpose, email?: string) {
  return call({ action: 'send', purpose, email });
}

export function verifyCode(purpose: CodePurpose, code: string, extra: { email?: string; password?: string } = {}) {
  return call({ action: 'verify', purpose, code, ...extra });
}

/** Aviso por correo de que se cambió la contraseña. Si falla no importa */
export function notifyPasswordChanged() {
  return call({ action: 'notify_password_changed' }).catch(() => {});
}

/** Pide el código para verificar el correo. Devuelve a partir de cuándo (ms) se podrá pedir otro */
export async function requestEmailCode(email: string): Promise<number> {
  try {
    await sendCode('verify', email);
    return Date.now() + RESEND_WAIT * 1000;
  } catch (e) {
    // si el servidor dice cuánto esperar (límite alcanzado), se respeta; si no, se deja reintentar ya
    return Date.now() + (e instanceof AuthCodeError && e.retryAfter ? e.retryAfter * 1000 : 0);
  }
}

export type ClaimState = 'active' | 'two_factor' | 'replaced';

/**
 * Registra esta sesión como la única de la cuenta.
 * takeover = true tras escribir la contraseña: este dispositivo echa al anterior.
 * takeover = false al abrir la app con una sesión guardada: si otro la tomó, devuelve 'replaced'.
 */
export async function claimSession(takeover: boolean, from?: string | null): Promise<ClaimState> {
  const { data, error } = await supabase.rpc('claim_session', { p_takeover: takeover, p_from: from ?? null });
  if (error) throw error;
  return data as ClaimState;
}

/** La suspensión de la cuenta de esta sesión; null si no lo está o el servidor no lo dice */
export async function mySuspension(): Promise<Suspension | null> {
  const { data, error } = await supabase.rpc('security_status');
  return error ? null : ((data as { suspension?: Suspension | null } | null)?.suspension ?? null);
}

/** Lo mismo sin sesión, para quien intenta entrar: el servidor comprueba antes la contraseña */
export async function loginSuspension(email: string, password: string): Promise<Suspension | null> {
  const { data, error } = await supabase.rpc('login_suspension', { p_email: email, p_password: password });
  return error ? null : (data as Suspension | null);
}

/** Identificador de la sesión actual (va dentro del token de acceso) */
export async function currentSessionId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const payload = data.session?.access_token.split('.')[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json).session_id ?? null;
  } catch {
    return null;
  }
}
