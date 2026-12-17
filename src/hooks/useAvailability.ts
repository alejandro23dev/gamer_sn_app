import { useCallback, useEffect, useRef, useState } from 'react';

import { AuthCodeError, friendlyError } from '@/lib/errors';

export type AvailabilityStatus = 'idle' | 'checking' | 'available' | 'taken' | 'error';
export type Availability = { status: AvailabilityStatus; error?: string };

/**
 * Comprueba en el servidor si un valor (alias o correo) está libre. Solo pregunta cuando el valor tiene
 * el formato correcto y el jugador sale del campo (onBlur); cualquier cambio vuelve a 'idle'.
 * Un valor ya comprobado en esta pantalla no se vuelve a pedir.
 * Si falla, reintenta con espera creciente (o lo que pida el servidor si hay límite de peticiones).
 * Devuelve el estado y el `onBlur` que hay que poner en el campo.
 */
export function useAvailability(
  value: string,
  valid: boolean,
  check: (value: string) => Promise<boolean | undefined>,
): Availability & { onBlur: () => void } {
  // cada resultado guarda el valor al que pertenece: si el valor cambia, deja de contar sin tocar el estado
  const [state, setState] = useState<Availability & { value?: string }>({ status: 'idle' });
  const [blurred, setBlurred] = useState<string | null>(null); // último valor con el que se salió del campo
  const checkRef = useRef(check);
  const known = useRef(new Map<string, boolean>());
  useEffect(() => {
    checkRef.current = check;
  });

  const onBlur = useCallback(() => setBlurred(value), [value]);

  useEffect(() => {
    if (!valid || blurred !== value) return;
    const cached = known.current.get(value);
    if (cached !== undefined) {
      setState({ status: cached ? 'available' : 'taken', value });
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;

    const run = async () => {
      setState({ status: 'checking', value });
      try {
        const free = await checkRef.current(value);
        if (cancelled) return;
        if (free === undefined) throw new AuthCodeError('server');
        known.current.set(value, free);
        setState({ status: free ? 'available' : 'taken', value });
      } catch (e) {
        if (cancelled) return;
        const wait = e instanceof AuthCodeError && e.code === 'rate_limited' && e.retryAfter
          ? e.retryAfter
          : Math.min(10 * 2 ** failures, 60);
        failures += 1;
        setState({ status: 'error', error: friendlyError(e), value });
        timer = setTimeout(run, wait * 1000);
      }
    };

    void run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [value, valid, blurred]);

  const current = valid && blurred === value && state.value === value ? state : { status: 'idle' as const };
  return { status: current.status, error: current.status === 'error' ? current.error : undefined, onBlur };
}
