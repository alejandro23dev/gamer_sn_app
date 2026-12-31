// Ajustes > Suscripción: el plan Player (gratis) y PRO Player (se paga con GP, 30 días).
import { Check, Headphones, Hexagon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Avatar } from './Avatar';
import { FREE_AVATARS, PRO_AVATARS } from './avatars';
import { showDialog } from './Dialog';
import { Text } from './Text';
import { Button, ErrorNote } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { unwrap } from '@/lib/api';
import { daysUntil } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { readCache, writeCache } from '@/lib/local';
import { EVENTS_ON } from '@/lib/events';
import { FREE_ALIAS_DAYS, PRO_ALIAS_DAYS, PRO_DAYS, RENEW_DAYS, isPro } from '@/lib/pro';
import { checkSessionError } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

const GOLD = '#fbbf24';

const FREE = [
  tr('Todas las funciones para encontrar con quién jugar'),
  tr(EVENTS_ON ? 'Tus salas y tus eventos, y aquellos a los que te invitan' : 'Tus salas y aquellas a las que te invitan'),
  tr('{n} avatares básicos', { n: FREE_AVATARS }),
  tr('Cambiar el alias cada {n} días', { n: FREE_ALIAS_DAYS }),
];
const PRO = [
  tr('Sin anuncios'),
  tr('{n} avatares exclusivos', { n: PRO_AVATARS }),
  tr('Cambiar el alias cada {n} días', { n: PRO_ALIAS_DAYS }),
  tr('Sales el primero en las búsquedas'),
  tr('Apareces en el ranking y ves el podio de los 3 primeros y tu puesto'),
  tr('Ves y buscas las salas públicas de todos los jugadores'),
  ...(EVENTS_ON ? [tr('Ves los próximos eventos de todos los jugadores')] : []),
];

type Result = { result: 'ok' | 'not_enough' | 'too_early'; gp: number; pro_until: string | null };

function Plan({ name, price, current, gold, features, children }: {
  name: string;
  price: ReactNode;
  current: boolean;
  gold?: boolean;
  features: string[];
  children?: ReactNode;
}) {
  return (
    <View className={`gap-3 rounded-3xl border p-4 ${gold ? 'border-amber-400/50 bg-amber-400/10' : 'border-white/10 bg-white/5'}`}>
      {/* el recorrido guiado ilumina el nombre y el precio del plan PRO */}
      <View className="gap-3">
        <View className="flex-row items-center gap-2">
          {gold && <Headphones size={20} color={GOLD} />}
          <Text className={`flex-1 text-xl font-black ${gold ? 'text-amber-200' : 'text-white'}`}>{name}</Text>
          {current && (
            <Text className="overflow-hidden rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
              {tr('Tu plan')}
            </Text>
          )}
        </View>
        {price}
      </View>
      {features.map((feature) => (
        <View key={feature} className="flex-row gap-2">
          <Check size={16} color={gold ? GOLD : '#94a3b8'} />
          <Text className="flex-1 text-sm leading-5 text-slate-300">{feature}</Text>
        </View>
      ))}
      {children}
    </View>
  );
}

export function Subscription({ profile }: { profile: Player }) {
  const { session, refreshProfile } = useAuth();
  const { refresh } = useAppData();
  const online = useOnline();
  const me = session!.user.id;
  const price = useLocal(() => readCache<number>(me, 'pro-price'), me);
  // con descuento: el precio de antes tachado y cuánto se ahorra
  const offer = useLocal(() => readCache<{ base: number; discount: number }>(me, 'pro-offer'), me);
  const discount = price !== null && offer && offer.discount > 0 && offer.base > price ? offer : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pro = isPro(profile);
  const days = daysUntil(profile.pro_until);
  const canBuy = !pro || days <= RENEW_DAYS;
  const missing = price === null ? 0 : Math.max(0, price - profile.gp);

  async function buy() {
    const accepted = await showDialog({
      title: pro ? tr('¿Renovar PRO Player?') : tr('¿Hacerte PRO Player?'),
      message: tr('Se descontarán {price} GP de tu saldo. Dura {days} días y no se renueva solo.', { price: price ?? 0, days: PRO_DAYS }),
      confirmText: tr('Pagar {price} GP', { price: price ?? 0 }),
      cancelText: tr('Cancelar'),
      icon: Headphones,
    });
    if (!accepted) return;

    setBusy(true);
    setError(null);
    try {
      const { result, gp, pro_until } = unwrap(await supabase.rpc('buy_pro')) as Result;
      // se ve al momento; la sincronización trae el resto
      writeCache(me, 'profile', { ...readCache<Player>(me, 'profile'), gp, pro_until });
      refreshProfile().then(refresh);
      if (result === 'not_enough') setError(tr('No tienes GP suficientes.'));
      if (result === 'ok') {
        showDialog({
          title: tr('¡Ya eres PRO Player!'),
          message: tr(EVENTS_ON
            ? 'Ya tienes los avatares exclusivos, el ranking, las salas y los eventos de todos y la app sin anuncios.'
            : 'Ya tienes los avatares exclusivos, el ranking, las salas de todos y la app sin anuncios.'),
          icon: Headphones,
        });
      }
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  const note = !online
    ? tr('Necesitas conexión para suscribirte.')
    : price === null
      ? tr('Cargando el precio…')
      : !canBuy
        ? tr('Podrás renovar cuando queden {n} días o menos.', { n: RENEW_DAYS })
        : missing
          ? tr('Te faltan {n} GP. Reclama tu racha cada día para conseguirlos.', { n: missing })
          : null;

  return (
    <View className="gap-3 px-5">
      <Plan name="PRO Player" gold current={pro} features={PRO}
        price={(
          <View className="flex-row items-center gap-2">
            <Hexagon size={18} color={GOLD} fill={GOLD} />
            <Text className="text-3xl font-black text-white">{price ?? '—'}</Text>
            {discount && (
              <Text className="text-lg font-bold text-slate-400 line-through" accessibilityLabel={tr('Antes {n} GP', { n: discount.base })}>
                {discount.base}
              </Text>
            )}
            <Text className="flex-1 text-sm text-slate-300">{tr('GP al mes ({n} días)', { n: PRO_DAYS })}</Text>
            {discount && (
              <Text className="overflow-hidden rounded-full bg-rose-500 px-2.5 py-1 text-xs font-black text-white">
                {`-${discount.discount}%`}
              </Text>
            )}
          </View>
        )}>
        <View className="flex-row justify-center gap-4 py-2">
          {['pro-phoenix', 'pro-mecha', 'pro-kitsune', 'pro-lion'].map((icon) => (
            // muestra: se ven tal como los tendrás
            <Avatar key={icon} icon={icon} color="#7c3aed" size={52} player={{ pro_until: '9999-01-01' }} />
          ))}
        </View>
        {pro && (
          <Text className="text-center text-sm font-bold text-amber-200">
            {tr('Activo')} {tr(days === 1 ? '1 día más' : '{n} días más', { n: days })}
          </Text>
        )}
        <ErrorNote message={error} />
        {canBuy && (
          <Button title={price === null ? tr('Hacerme PRO') : tr(pro ? 'Renovar por {price} GP' : 'Hacerme PRO por {price} GP', { price })}
            icon={Headphones} loading={busy} disabled={!online || price === null || missing > 0} onPress={buy} />
        )}
        {note && <Text className="text-center text-xs leading-4 text-slate-400">{note}</Text>}
        {/* aclara que no hay cobros: los GP solo se ganan usando la app */}
        <Text className="text-center text-xs leading-4 text-slate-500">
          {tr('Los GP solo se ganan usando la app: no se compran con dinero y PRO Player no tiene ningún cobro.')}
        </Text>
      </Plan>
      <Plan name="Player" current={!pro} features={FREE}
        price={<Text className="text-3xl font-black text-white">{tr('Gratis')}</Text>} />
    </View>
  );
}
