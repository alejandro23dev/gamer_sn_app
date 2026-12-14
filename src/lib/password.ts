// Cambiar la contraseña desde el perfil. Recuperarla sin saberla se hace con un código
// por correo (forgot.tsx). Se usa un cliente aparte, que no guarda nada, para que estos
// pasos nunca interfieran con la sesión de la app.
import { createClient } from '@supabase/supabase-js';

import { friendlyError } from './errors';
import { registerPush } from './notifications';
import { claimSession, currentSessionId, notifyPasswordChanged } from './security';
import { suspendSessionChecks } from './session';
import { SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase';
import { tr } from './i18n';

const isolated = () =>
  createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'implicit',
      storageKey: 'nexo-password',
    },
  });

export function checkNewPassword(password: string, repeated: string): string | null {
  if (password.length < 8) return tr('La contraseña necesita al menos 8 caracteres.');
  if (password !== repeated) return tr('Las contraseñas no coinciden.');
  return null;
}

/** Devuelve null si fue bien, o el mensaje para el usuario */
export async function changePassword(email: string, current: string, next: string): Promise<string | null> {
  const client = isolated();
  const check = await client.auth.signInWithPassword({ email, password: current });
  if (check.error) {
    return check.error.code === 'invalid_credentials' ? tr('La contraseña actual no es correcta.') : friendlyError(check.error);
  }
  const { error } = await client.auth.updateUser({ password: next });
  if (error) return friendlyError(error);

  // El cambio puede cerrar las demás sesiones: la app abre una nueva con la contraseña nueva
  // y la registra como la activa, relevando a la anterior (que es la de este mismo dispositivo).
  const previous = await currentSessionId();
  suspendSessionChecks(true); // mientras tanto, la sesión vieja no debe echar a la nueva
  try {
    const renewed = await supabase.auth.signInWithPassword({ email, password: next });
    if (renewed.error) return friendlyError(renewed.error);
    await claimSession(true, previous);
  } catch (e) {
    return friendlyError(e);
  } finally {
    suspendSessionChecks(false);
  }
  // la sesión es nueva: hay que volver a registrar este teléfono para los avisos
  registerPush({ ask: false }).catch((e) => console.log('Push:', e.message));
  notifyPasswordChanged(); // aviso por correo, sin esperar
  return null;
}
