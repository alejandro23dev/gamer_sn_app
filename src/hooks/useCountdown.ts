import { useEffect, useState } from 'react';

/** Segundos que faltan para `until` (ms desde 1970); 0 si ya pasó. Se actualiza cada segundo */
export function useCountdown(until: number | undefined) {
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!until) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    };
    const timer = setInterval(tick, 1000);
    const first = setTimeout(tick, 0); // al cambiar `until` se recalcula sin esperar un segundo
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [until]);

  return until && until > now ? Math.ceil((until - now) / 1000) : 0;
}
