// Paso de acceso pendiente. Se guarda en el teléfono: si el jugador cierra la app a mitad
// (p. ej. tras registrarse, sin haber escrito el código), al volver sigue en esa pantalla.
import { isConfigured } from './supabase';

export type AuthStep = {
  /** verify_email: aún no ha verificado su correo · two_factor: ha puesto su contraseña y falta el código */
  kind: 'verify_email' | 'two_factor';
  email: string;
  /** hasta cuándo no se puede pedir otro código (ms); evita saltarse la espera cerrando la app */
  resendAt?: number;
};

const KEY = 'nexo-auth-step';

export function readStep(): AuthStep | null {
  if (!isConfigured) return null;
  try {
    const step = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return step && (step.kind === 'verify_email' || step.kind === 'two_factor') && typeof step.email === 'string'
      ? step
      : null;
  } catch {
    return null;
  }
}

export function writeStep(step: AuthStep | null) {
  try {
    if (step) localStorage.setItem(KEY, JSON.stringify(step));
    else localStorage.removeItem(KEY);
  } catch {
    // sin almacenamiento: el paso solo dura mientras la app esté abierta
  }
}

/** La contraseña solo vive en memoria y solo para entrar solo justo tras verificar el correo */
let credentials: { email: string; password: string } | null = null;
export const rememberCredentials = (email: string, password: string) => {
  credentials = { email: email.toLowerCase(), password };
};
export const takeCredentials = (email: string) => {
  const found = credentials?.email === email.toLowerCase() ? credentials : null;
  credentials = null;
  return found;
};
