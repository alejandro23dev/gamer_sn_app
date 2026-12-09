// "En línea" depende solo del latido que manda la app mientras está abierta. Las llamadas
// van en orden: un latido que iba de camino no puede volver a ponerte en línea al salir.
import { checkSessionError } from './session';
import { supabase } from './supabase';

let last: Promise<unknown> = Promise.resolve();
let paused = false;

function inOrder(call: () => PromiseLike<unknown>) {
  last = last.then(call).catch(() => {});
  return last;
}

export const beat = () => inOrder(async () => {
  if (paused) return;
  // si otro dispositivo tomó la cuenta, el latido es lo primero que lo detecta
  const { error } = await supabase.rpc('heartbeat');
  if (error) checkSessionError(error);
});

export const goOffline = () => inOrder(() => supabase.rpc('go_offline'));

/** Mientras se cierra la sesión no sale ningún latido más */
export function pauseBeats(value: boolean) {
  paused = value;
}
