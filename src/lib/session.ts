// Sesión única: si otro dispositivo toma la cuenta, el servidor rechaza a este con NX001
// y la app debe cerrar sesión. Quien detecta el error lo avisa aquí.
import { SESSION_REPLACED_CODE, type Suspension } from './errors';

let handler: () => void = () => {};
let notice: (suspension: Suspension | null) => void = () => {};

/** Lo registra el proveedor de sesión: cierra la sesión de este dispositivo */
export function onSessionReplaced(next: () => void) {
  handler = next;
}

/** Lo registra la raíz de la app: avisa al jugador de por qué se cerró su sesión */
export function onSessionReplacedNotice(next: (suspension: Suspension | null) => void) {
  notice = next;
}

export const announceReplaced = (suspension: Suspension | null) => notice(suspension);

// Cuentas eliminadas desde este teléfono: un guardado que llegue tarde ya no se sube
const deleted = new Set<string>();
export const markDeleted = (userId: string) => void deleted.add(userId);
export const isDeleted = (userId: string) => deleted.has(userId);

let suspended = false;

/** Mientras la app cambia de sesión a propósito (cambio de contraseña), los errores de la vieja no cuentan */
export function suspendSessionChecks(value: boolean) {
  suspended = value;
}

/** Llamar con cualquier error de Supabase: si es de sesión reemplazada, cierra la sesión */
export function checkSessionError(error: unknown) {
  if (!suspended && (error as { code?: string } | null)?.code === SESSION_REPLACED_CODE) handler();
}
