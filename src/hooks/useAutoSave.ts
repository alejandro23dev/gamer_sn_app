import { useCallback, useEffect, useRef, useState } from 'react';

import { friendlyError } from '@/lib/errors';

const AUTOSAVE_MS = 3000;

/**
 * Guarda solo cuando pasan 3 s sin cambios.
 * `save` devuelve null si fue bien, o el mensaje a mostrar.
 */
export function useAutoSave(saved: string, save: (value: string) => Promise<string | null>) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const waiting = useRef<string | null>(null);
  const saver = useRef(save);

  useEffect(() => {
    saver.current = save;
  });

  const commit = useCallback(async () => {
    const value = waiting.current;
    if (value === null) return;
    waiting.current = null;
    const problem = await saver.current(value).catch(friendlyError);
    if (waiting.current !== null) return; // volvió a cambiar mientras se guardaba
    setError(problem);
    if (!problem) setDraft(null);
  }, []);

  const change = useCallback((value: string) => {
    clearTimeout(timer.current);
    setDraft(value);
    setError(null);
    if (value === saved) {
      waiting.current = null;
      return;
    }
    waiting.current = value;
    timer.current = setTimeout(commit, AUTOSAVE_MS);
  }, [saved, commit]);

  // Si se cierra la pantalla antes de los 3 s, no se pierde el cambio
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (waiting.current !== null) saver.current(waiting.current).catch(() => {});
  }, []);

  return { value: draft ?? saved, change, error };
}
