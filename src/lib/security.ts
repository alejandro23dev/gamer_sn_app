// Llamadas a la función nexo-auth (correos con Resend) y a la sesión única
import { AuthCodeError } from './errors';
import { supabase } from './supabase';

export type CodePurpose = 'verify' | 'reset' | 'login' | 'enable_2fa' | 'disable_2fa';

type Reply = { ok: boolean; error?: string; retry_after?: number; sent?: boolean };

/** Segundos de espera que el servidor impone entre un código y el siguiente */
export const RESEND_WAIT = 60;

async function call(body: Record<string, unknown>): Promise<Reply> {
  const { data, error } = await supabase.functions.invoke('nexo-auth', { body });
  if (error) throw error;
  const reply = data as Reply | null;
  if (!reply?.ok) throw new AuthCodeError(reply?.error ?? 'server', reply?.retry_after);
  return reply;
}

/** Crea la cuenta (sin verificar) y envía el código al correo */
export function registerAccount(input: { email: string; password: string; alias: string; platform: string }) {
  return call({ action: 'register', ...input });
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

/** ¿El administrador ha suspendido la cuenta de esta sesión? Si el servidor no lo dice, se da por que no */
export async function isSuspended() {
  const { data, error } = await supabase.rpc('security_status');
  return !error && (data as { suspended?: boolean } | null)?.suspended === true;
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
