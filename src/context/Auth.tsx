import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { readStep, writeStep, type AuthStep } from '@/lib/authStep';
import { SuspendedError } from '@/lib/errors';
import { clearLikes, flushLikes } from '@/lib/likes';
import { clearViews, flushViews } from '@/lib/views';
import { clearCache, clearPending, getPending, readCache } from '@/lib/local';
import { unregisterPush } from '@/lib/notifications';
import { overlayProfile } from '@/lib/overlay';
import { goOffline, pauseBeats } from '@/lib/presence';
import { clearClips } from '@/lib/clipStore';
import { clearPreload } from '@/lib/preload';
import { dropPublishing } from '@/lib/publishing';
import { cancelPulls } from '@/lib/pull';
import { RESEND_WAIT, claimSession, loginSuspension, mySuspension, sendCode } from '@/lib/security';
import { announceReplaced, markDeleted, onSessionReplaced } from '@/lib/session';
import { SESSION_KEY, isConfigured, supabase } from '@/lib/supabase';
import { syncNow } from '@/lib/sync';
import type { Player } from '@/lib/types';

type AuthValue = {
  /** null mientras falte verificar el correo o el código de dos pasos: la app aún no se abre */
  session: Session | null;
  profile: Player | null;
  /** paso de acceso pendiente (código del correo); se conserva aunque se cierre la app */
  step: AuthStep | null;
  setStep: (step: AuthStep | null) => void;
  /** Entra con correo y contraseña. Con verificación en dos pasos deja pendiente el código */
  signIn: (email: string, password: string) => Promise<void>;
  /** Abandona un paso pendiente (y la sesión a medias, si la hay) */
  cancelStep: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Borra la cuenta para siempre. Pide la contraseña */
  deleteAccount: (password: string) => Promise<'ok' | 'wrong_password' | 'rate_limited'>;
};

const AuthContext = createContext<AuthValue | null>(null);

/** Sesión guardada en el dispositivo: permite entrar sin conexión */
function storedSession(): Session | null {
  if (!isConfigured) return null;
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return session?.user?.id && session.refresh_token ? session : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [rawSession, setRawSession] = useState<Session | null>(storedSession);
  const [step, setStepState] = useState<AuthStep | null>(() => {
    const saved = readStep();
    // el código de dos pasos solo tiene sentido con una sesión a medias
    return saved?.kind === 'two_factor' && !storedSession() ? null : saved;
  });
  const [signingIn, setSigningIn] = useState(false);
  const online = useOnline();

  // Hasta que no entra el código no hay "sesión" para la app, aunque Supabase ya tenga una
  const session = signingIn || step?.kind === 'two_factor' ? null : rawSession;
  const userId = session?.user.id;

  // El perfil sale de SQLite, con los cambios pendientes ya aplicados
  const profile = useLocal(
    () => (userId ? overlayProfile(readCache<Player>(userId, 'profile'), getPending(userId)) : null),
    userId ?? '',
  );

  const setStep = useCallback((next: AuthStep | null) => {
    writeStep(next);
    setStepState(next);
  }, []);

  useEffect(() => {
    if (!isConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Sin red, Supabase puede avisar sin sesión aunque siga guardada: solo se sale con SIGNED_OUT
      if (event === 'SIGNED_OUT') {
        setRawSession(null);
        // sin sesión no hay segundo paso que completar
        if (readStep()?.kind === 'two_factor') {
          writeStep(null);
          setStepState(null);
        }
      } else if (next) setRawSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (userId) await syncNow(userId);
  }, [userId]);

  /** Quita la sesión de este dispositivo y borra lo descargado; los cambios sin subir se conservan */
  const leave = useCallback(async () => {
    setRawSession(null);
    cancelPulls();
    clearLikes();
    clearViews();
    dropPublishing();
    clearPreload();
    clearClips();
    if (userId) clearCache(userId);
    await supabase.auth.signOut({ scope: 'local' });
  }, [userId]);

  const signOut = useCallback(async () => {
    pauseBeats(true);
    if (online && userId) {
      // Último intento de subir cambios, sin bloquear más de 4 s
      await Promise.race([
        Promise.all([syncNow(userId), flushLikes(), flushViews(userId)])
          // en este orden: primero deja de jugar y al final se desconecta
          .then(() => supabase.rpc('set_playing'))
          .then(() => Promise.allSettled([unregisterPush(), goOffline()])),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    }
    await leave();
    pauseBeats(false);
  }, [online, userId, leave]);

  const deleteAccount = useCallback(async (password: string) => {
    const { data, error } = await supabase.rpc('delete_account', { p_password: password });
    if (error) throw error;
    if (data !== 'ok') return data as 'wrong_password' | 'rate_limited';
    pauseBeats(true);
    if (userId) markDeleted(userId);
    await leave();
    // al final: al cerrarse las pantallas aún puede guardarse algo a medio escribir
    if (userId) clearPending(userId);
    pauseBeats(false);
    return 'ok' as const;
  }, [userId, leave]);

  // Otro dispositivo ha tomado la cuenta (o el administrador la ha suspendido): aquí ya no hay nada que subir, el servidor lo rechazaría
  const leaving = useRef(false);
  const replaced = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    pauseBeats(true);
    // antes de salir: sin sesión ya no se puede preguntar
    const suspension = await mySuspension();
    await leave();
    pauseBeats(false);
    leaving.current = false;
    announceReplaced(suspension);
  }, [leave]);

  useEffect(() => {
    onSessionReplaced(() => { replaced(); });
  }, [replaced]);

  // Al abrir la app con una sesión guardada se confirma que sigue siendo la activa
  useEffect(() => {
    if (!userId || !online) return;
    let cancelled = false;
    claimSession(false)
      .then((state) => {
        if (cancelled) return;
        if (state === 'replaced') replaced();
        else if (state === 'two_factor') {
          setStep({ kind: 'two_factor', email: rawSession?.user.email ?? '' });
        }
      })
      .catch(() => {}); // sin servidor se vuelve a comprobar al reconectar
    return () => { cancelled = true; };
    // rawSession solo aporta el correo: no debe repetir la comprobación
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, online, replaced, setStep]);

  const signIn = useCallback(async (email: string, password: string) => {
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error?.code === 'user_banned') throw new SuspendedError(await loginSuspension(email, password));
      if (error) throw error;

      let state;
      try {
        state = await claimSession(true); // este dispositivo pasa a ser el único
      } catch (e) {
        await supabase.auth.signOut({ scope: 'local' });
        throw e;
      }

      if (state === 'two_factor') {
        const waiting: AuthStep = { kind: 'two_factor', email };
        setStep(waiting);
        // Si el envío falla (límite, sin red...), en la pantalla del código se puede pedir otro
        const sent = await sendCode('login').then(() => true, () => false);
        if (sent) setStep({ ...waiting, resendAt: Date.now() + RESEND_WAIT * 1000 });
      }
    } finally {
      setSigningIn(false);
    }
  }, [setStep]);

  const cancelStep = useCallback(async () => {
    if (step?.kind === 'two_factor') {
      setRawSession(null);
      await supabase.auth.signOut({ scope: 'local' });
    }
    setStep(null);
  }, [step, setStep]);

  return (
    <AuthContext.Provider
      value={{ session, profile, step, setStep, signIn, cancelStep, refreshProfile, signOut, deleteAccount }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth requiere AuthProvider');
  return value;
}
