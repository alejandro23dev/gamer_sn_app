// Promoción de una sala, dentro de su configuración: solo la ve su administrador. Las 5 primeras con lo
// que han puesto, el puesto de la suya y los botones para añadir presupuesto
import { useState } from 'react';
import { View } from 'react-native';

import { Text } from './Text';
import { Button, ErrorNote, Section } from './ui';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useOnline } from '@/hooks/useNetwork';
import { friendlyError } from '@/lib/errors';
import { newId } from '@/lib/id';
import { readCache, writeCache } from '@/lib/local';
import { PROMO_AMOUNTS, promoteRoom, roomRanking } from '@/lib/rooms';
import { checkSessionError } from '@/lib/session';
import type { Player, Room } from '@/lib/types';
import { tr } from '@/lib/i18n';

function Row({ place, title, color, gp, own }: {
  place: number | null;
  title: string;
  color: string;
  gp: number;
  own: boolean;
}) {
  return (
    <View className={`flex-row items-center gap-3 rounded-2xl border px-3 py-2.5 ${own ? 'border-cyan-300 bg-cyan-400/15' : 'border-white/10 bg-white/5'}`}>
      <Text className="w-9 text-sm font-black text-amber-300">{place ? `#${place}` : '—'}</Text>
      <View className="h-6 w-6 rounded-full" style={{ backgroundColor: color }} />
      <Text className="flex-1 text-sm font-semibold text-white" numberOfLines={1}>{title}</Text>
      <Text className="text-xs font-bold text-slate-300">{gp ? `${gp} GP` : tr('Sin promoción')}</Text>
    </View>
  );
}

export function RoomPromotion({ room }: { room: Room }) {
  const { session, profile, refreshProfile } = useAuth();
  const online = useOnline();
  const me = session!.user.id;
  const gp = profile?.gp ?? 0;
  const { data, error: loadError, reload } = useCached(`ranking:${room.id}`, () => roomRanking(room.id));
  // el pago elegido, a falta de confirmarlo. El mismo id en cada reintento: el servidor no cobra dos veces
  const [payment, setPayment] = useState<{ amount: number; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay({ amount, id }: { amount: number; id: string }) {
    setBusy(true);
    setError(null);
    try {
      const result = await promoteRoom(room.id, amount, id);
      // el saldo se ve al momento; la sincronización trae el resto
      writeCache(me, 'profile', { ...readCache<Player>(me, 'profile'), gp: result.gp });
      refreshProfile();
      if (result.result === 'ok') await reload();
      else setError(result.result === 'not_enough' ? tr('No tienes GP suficientes.') : tr('Esta sala no está disponible.'));
      setPayment(null);
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  if (!room.is_public) {
    return <Text className="px-5 py-4 text-sm leading-5 text-slate-400">{tr('Solo las salas públicas se pueden promocionar.')}</Text>;
  }

  return (
    <View className="pb-2">
      <Text className="px-5 pt-3 text-sm leading-5 text-slate-400">
        {tr('Cuantos más GP acumule tu sala, más arriba sale en Inicio. Lo que pongas no caduca ni se devuelve.')}
      </Text>
      <ErrorNote message={loadError} />

      {data && (
        <>
          <Section title={tr('Puestos')} />
          <View className="gap-2 px-5">
            {data.top.map((r) => (
              <Row key={r.id} place={r.place} title={r.title} color={r.color} gp={r.promo_gp} own={r.id === room.id} />
            ))}
            {/* la tuya, con su puesto, si no está entre las primeras */}
            {!data.top.some((r) => r.id === room.id) && (
              <Row place={data.place} title={room.title} color={room.color} gp={data.promo_gp} own />
            )}
          </View>
        </>
      )}

      <Section title={tr('Añadir presupuesto')} note={tr('Tienes {n} GP.', { n: gp })} />
      <View className="gap-2.5 px-5">
        <ErrorNote message={error} />
        {payment ? (
          <>
            <Text className="text-center text-base text-white">
              {tr('¿Añadir {n} GP a la promoción de «{room}»?', { n: payment.amount, room: room.title })}
            </Text>
            <Button title={tr('Pagar {price} GP', { price: payment.amount })} loading={busy}
              disabled={!online || gp < payment.amount} onPress={() => pay(payment)} />
            <Button title={tr('Cancelar')} variant="ghost" disabled={busy} onPress={() => setPayment(null)} />
          </>
        ) : (
          <View className="flex-row gap-2.5">
            {PROMO_AMOUNTS.map((amount) => (
              <View key={amount} className="flex-1">
                <Button title={`${amount} GP`} disabled={!online || gp < amount}
                  onPress={() => setPayment({ amount, id: newId() })} />
              </View>
            ))}
          </View>
        )}
        {!online && <Text className="text-center text-xs text-slate-400">{tr('Necesitas conexión.')}</Text>}
      </View>
    </View>
  );
}
