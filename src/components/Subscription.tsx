// Perfil > Suscripción: el plan Player (gratis) y PRO Player (se paga con GP, 30 días).
import { Check, Crown, Hexagon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Avatar } from './Avatar';
import { showDialog } from './Dialog';
import { Button, ErrorNote } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { unwrap } from '@/lib/api';
import { daysUntil } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { readCache, writeCache } from '@/lib/local';
import { FREE_ALIAS_DAYS, PRO_ALIAS_DAYS, PRO_DAYS, RENEW_DAYS, isPro } from '@/lib/pro';
import { checkSessionError } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { tourRef } from '@/lib/tour';
import type { Player } from '@/lib/types';

const GOLD = '#fbbf24';

const FREE = [
  'Todas las funciones para encontrar con quién jugar',
  'Avatares básicos',
  `Cambiar el alias cada ${FREE_ALIAS_DAYS} días`,
];
const PRO = [
  'Sin anuncios',
  '10 avatares exclusivos',
  'Insignia del mando de oro en tu avatar',
  `Cambiar el alias cada ${PRO_ALIAS_DAYS} días`,
  'Sales el primero en las búsquedas',
  'Apareces en el ranking de jugadores y puedes verlo',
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
      <View ref={gold ? tourRef('profile-pro') : undefined} collapsable={false} className="gap-3">
        <View className="flex-row items-center gap-2">
          {gold && <Crown size={20} color={GOLD} />}
          <Text className={`flex-1 text-xl font-black ${gold ? 'text-amber-200' : 'text-white'}`}>{name}</Text>
          {current && (
            <Text className="overflow-hidden rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
              Tu plan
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pro = isPro(profile);
  const days = daysUntil(profile.pro_until);
  const canBuy = !pro || days <= RENEW_DAYS;
  const missing = price === null ? 0 : Math.max(0, price - profile.gp);

  async function buy() {
    const accepted = await showDialog({
      title: pro ? '¿Renovar PRO Player?' : '¿Hacerte PRO Player?',
      message: `Se descontarán ${price} GP de tu saldo. Dura ${PRO_DAYS} días y no se renueva solo.`,
      confirmText: `Pagar ${price} GP`,
      cancelText: 'Cancelar',
      icon: Crown,
    });
    if (!accepted) return;

    setBusy(true);
    setError(null);
    try {
      const { result, gp, pro_until } = unwrap(await supabase.rpc('buy_pro')) as Result;
      // se ve al momento; la sincronización trae el resto
      writeCache(me, 'profile', { ...readCache<Player>(me, 'profile'), gp, pro_until });
      refreshProfile().then(refresh);
      if (result === 'not_enough') setError('No tienes GP suficientes.');
      if (result === 'ok') {
        showDialog({
          title: '¡Ya eres PRO Player!',
          message: 'Ya tienes tu insignia, los avatares exclusivos, el ranking y la app sin anuncios.',
          icon: Crown,
        });
      }
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  const note = !online
    ? 'Necesitas conexión para suscribirte.'
    : price === null
      ? 'Cargando el precio…'
      : !canBuy
        ? `Podrás renovar cuando queden ${RENEW_DAYS} días o menos.`
        : missing
          ? `Te faltan ${missing} GP. Reclama tu racha cada día para conseguirlos.`
          : null;

  return (
    <View className="gap-3 px-5">
      <Plan name="PRO Player" gold current={pro} features={PRO}
        price={(
          <View className="flex-row items-center gap-2">
            <Hexagon size={18} color={GOLD} fill={GOLD} />
            <Text className="text-3xl font-black text-white">{price ?? '—'}</Text>
            <Text className="text-sm text-slate-300">GP al mes ({PRO_DAYS} días)</Text>
          </View>
        )}>
        <View className="flex-row justify-center gap-4 py-2">
          {['pro-phoenix', 'pro-mecha', 'pro-kitsune', 'pro-lion'].map((icon) => (
            // muestra: se ven con la insignia que tendrás
            <Avatar key={icon} icon={icon} color="#7c3aed" size={52} player={{ pro_until: '9999-01-01' }} />
          ))}
        </View>
        {pro && (
          <Text className="text-center text-sm font-bold text-amber-200">
            Activo {days === 1 ? '1 día más' : `${days} días más`}
          </Text>
        )}
        <ErrorNote message={error} />
        {canBuy && (
          <Button title={price === null ? 'Hacerme PRO' : `${pro ? 'Renovar' : 'Hacerme PRO'} por ${price} GP`}
            icon={Crown} loading={busy} disabled={!online || price === null || missing > 0} onPress={buy} />
        )}
        {note && <Text className="text-center text-xs leading-4 text-slate-400">{note}</Text>}
      </Plan>
      <Plan name="Player" current={!pro} features={FREE}
        price={<Text className="text-3xl font-black text-white">Gratis</Text>} />
    </View>
  );
}
