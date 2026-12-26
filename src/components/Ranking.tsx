// El ranking (src/app/ranking.tsx). Solo para PRO Player: a los demás se les enseña bloqueado y
// no se pide ningún dato (además, el servidor lo rechaza). No se guarda en el teléfono.
// Se ve el podio (los 3 primeros) y, al fondo, tu puesto, sin quienes van entre medias.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Avatar } from './Avatar';
import { PlatformBadge } from './platforms';
import { ProLock } from './ProLock';
import { RowsSkeleton } from './Skeleton';
import { Text } from './Text';
import { ErrorNote, Pressy } from './ui';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { friendlyError } from '@/lib/errors';
import { isPro } from '@/lib/pro';
import { supabase } from '@/lib/supabase';
import type { RankedPlayer } from '@/lib/types';
import { tr } from '@/lib/i18n';

type Data = { top: RankedPlayer[]; me: RankedPlayer | null };

/** Cuántos se ven arriba (como en db.sql) */
const PODIUM = 3;

const MEDALS = ['#fbbf24', '#cbd5e1', '#d97706']; // oro, plata y bronce

/** Candado sobre filas vacías: no hay ningún dato real detrás */
function Locked() {
  return (
    <View className="mx-5">
      <ProLock text={tr('Hazte PRO para ver la clasificación y aparecer en ella.')}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <View key={i} className="flex-row items-center gap-3">
            <Text className="w-6 text-center font-black" style={{ color: MEDALS[i] ?? '#94a3b8' }}>{i + 1}</Text>
            <View className="h-10 w-10 rounded-full bg-white/20" />
            <View className="h-3 flex-1 rounded-full bg-white/20" />
            <View className="h-3 w-14 rounded-full bg-white/20" />
          </View>
        ))}
      </ProLock>
    </View>
  );
}

function Row({ player, mine }: { player: RankedPlayer; mine: boolean }) {
  const medal = MEDALS[player.place - 1];
  return (
    <Pressy label={`${player.place}. ${player.alias}`}
      onPress={() => (mine ? router.dismissTo('/profile') : router.push(`/player/${player.id}`))}>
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

  if (!online) return <Text className="px-5 text-sm text-slate-400">{tr('El ranking necesita conexión.')}</Text>;
  if (error) return <ErrorNote message={error} />;
  if (!data) return <RowsSkeleton count={3} />;

  // un servidor sin actualizar aún manda 20
  const top = data.top.slice(0, PODIUM);
  const below = data.me && data.me.place > top.length ? data.me : null;
  return (
    <View>
      <Text className="mb-2 px-5 text-xs text-slate-500">
        {tr('PRO Players ordenados por los GP que han ganado en total.')}
      </Text>
      {top.map((p) => <Row key={p.id} player={p} mine={p.id === me} />)}
      {/* si estás más abajo, solo tu puesto: los de entre medias no se ven */}
      {below && (
        <>
          <View className="my-2 flex-row items-center gap-3 px-5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View className="h-px flex-1 bg-white/10" />
            <Text className="text-xs font-bold uppercase tracking-widest text-slate-500">{tr('Tu puesto')}</Text>
            <View className="h-px flex-1 bg-white/10" />
          </View>
          <Row player={below} mine />
        </>
      )}
    </View>
  );
}

export function Ranking() {
  const { profile } = useAuth();
  return isPro(profile) ? <Table /> : <Locked />;
}
