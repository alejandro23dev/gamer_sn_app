// Inicio > Ranking de jugadores. Solo para PRO Player: a los demás se les enseña bloqueado y
// no se pide ningún dato (además, el servidor lo rechaza). No se guarda en el teléfono.
import { router, useFocusEffect } from 'expo-router';
import { Crown, Lock } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Avatar } from './Avatar';
import { PlatformBadge } from './platforms';
import { RowsSkeleton } from './Skeleton';
import { ErrorNote, Pressy } from './ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { friendlyError } from '@/lib/errors';
import { isPro } from '@/lib/pro';
import { supabase } from '@/lib/supabase';
import type { RankedPlayer } from '@/lib/types';

type Data = { top: RankedPlayer[]; me: RankedPlayer | null };

const MEDALS = ['#fbbf24', '#cbd5e1', '#d97706']; // oro, plata y bronce

/** Candado sobre filas vacías: no hay ningún dato real detrás */
function Locked() {
  return (
    <View className="mx-5 overflow-hidden rounded-3xl border border-amber-400/30 bg-white/5">
      <View className="gap-2 p-4 opacity-30" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[0, 1, 2].map((i) => (
          <View key={i} className="flex-row items-center gap-3">
            <Text className="w-6 text-center font-black" style={{ color: MEDALS[i] }}>{i + 1}</Text>
            <View className="h-10 w-10 rounded-xl bg-white/20" />
            <View className="h-3 flex-1 rounded-full bg-white/20" />
            <View className="h-3 w-14 rounded-full bg-white/20" />
          </View>
        ))}
      </View>
      <View className="absolute inset-0 items-center justify-center gap-2 bg-black/50 px-6">
        <Lock size={26} color={MEDALS[0]} />
        <Text className="text-center text-base font-black text-white">Solo para PRO Players</Text>
        <Pressy label="Ver suscripción"
          onPress={() => router.navigate({ pathname: '/profile', params: { tab: 'Suscripción' } })}
          className="rounded-full bg-amber-400 px-5 py-2.5">
          <Text className="text-sm font-black text-black">Ver suscripción</Text>
        </Pressy>
      </View>
    </View>
  );
}

function Row({ player, mine }: { player: RankedPlayer; mine: boolean }) {
  const medal = MEDALS[player.place - 1];
  return (
    <Pressy label={`${player.place}. ${player.alias}`}
      onPress={() => (mine ? router.navigate('/profile') : router.push(`/player/${player.id}`))}>
      <View className={`mx-5 mb-2 flex-row items-center gap-3 rounded-2xl border p-3 ${
        mine ? 'border-amber-400/50 bg-amber-400/10' : 'border-white/5 bg-white/5'}`}>
        <Text className="w-7 text-center text-base font-black" style={{ color: medal ?? '#94a3b8' }}>{player.place}</Text>
        <Avatar icon={player.avatar_icon} color={player.avatar_color} size={40} online={player.is_online} player={player} />
        <View className="flex-1 flex-row items-center gap-1.5">
          <Text className="shrink text-base font-bold text-white" numberOfLines={1}>{player.alias}</Text>
          <PlatformBadge platform={player.platform} />
        </View>
        <Text className="text-sm font-black text-amber-200">{player.points.toLocaleString()} GP</Text>
      </View>
    </Pressy>
  );
}

function Table() {
  const me = useAuth().session!.user.id;
  const online = useOnline();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!online) return;
      let cancelled = false;
      const load = () => supabase.rpc('player_ranking').then((res) => {
        if (cancelled) return;
        setError(res.error ? friendlyError(res.error) : null);
        // si el servidor dice que no, no se deja a la vista lo anterior
        setData(res.error ? null : (res.data as Data));
      });
      load();
      const timer = setInterval(load, 60000);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [online]),
  );

  if (!online) return <Text className="px-5 text-sm text-slate-400">El ranking necesita conexión.</Text>;
  if (error) return <ErrorNote message={error} />;
  if (!data) return <RowsSkeleton count={3} />;

  return (
    <View>
      <Text className="mb-2 px-5 text-xs text-slate-500">
        PRO Players ordenados por los GP que han ganado en total.
      </Text>
      {data.top.map((p) => <Row key={p.id} player={p} mine={p.id === me} />)}
      {/* si estás más abajo, tu puesto se ve igual */}
      {data.me && data.me.place > data.top.length && <Row player={data.me} mine />}
    </View>
  );
}

export function Ranking() {
  const { profile } = useAuth();
  return (
    <View>
      <View className="mb-3 mt-5 flex-row items-center gap-2 px-5">
        <Crown size={15} color={MEDALS[0]} />
        <Text className="text-xs font-bold uppercase tracking-widest text-slate-400">Ranking de jugadores</Text>
      </View>
      {isPro(profile) ? <Table /> : <Locked />}
    </View>
  );
}
