import { Check, Flame, Gift, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { Bone } from './Skeleton';
import { Text } from './Text';
import { Button, ErrorNote } from './ui';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useOnline } from '@/hooks/useNetwork';
import { unwrap } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { FONT } from '@/lib/font';
import { success } from '@/lib/haptics';
import { writeCache } from '@/lib/local';
import { supabase } from '@/lib/supabase';
import { tr } from '@/lib/i18n';

type Reward = {
  /** días seguidos reclamados */
  streak: number;
  can_claim: boolean;
  /** lo que toca ahora, o mañana si hoy ya se reclamó */
  next_points: number;
  step: number;
  /** días que dura la racha antes de volver a empezar en el día 1 */
  cycle: number;
  claimed: number;
};

const KEY = 'daily-reward';

/** El día lo decide el servidor con la zona horaria del teléfono */
async function dailyReward(claim: boolean): Promise<Reward> {
  return unwrap(await supabase.rpc('daily_reward', {
    p_utc_offset: -new Date().getTimezoneOffset(),
    p_claim: claim,
  })) as Reward;
}

const days = (n: number) => tr(n === 1 ? '1 día' : '{n} días', { n });

/** Racha diaria de GP. Solo se puede reclamar con conexión */
export function DailyReward() {
  const { session, refreshProfile } = useAuth();
  const online = useOnline();
  const { data, error, reload } = useCached(KEY, () => dailyReward(false), { every: 60000 });
  const [busy, setBusy] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [won, setWon] = useState(0);

  async function claim() {
    setBusy(true);
    setClaimError(null);
    try {
      const reward = await dailyReward(true);
      writeCache(session!.user.id, KEY, reward);
      if (reward.claimed) {
        setWon(reward.claimed);
        success();
        await refreshProfile(); // actualiza el saldo de GP
      } else {
        await reload();
      }
    } catch (e) {
      setClaimError(friendlyError(e));
    }
    setBusy(false);
  }

  if (!data) {
    return online && !error ? <View className="mx-5 mb-4"><Bone h={64} r={20} /></View> : null;
  }

  // El ciclo entero (7 días): tras el último vuelve al día 1 con 10 GP
  const cycle = data.cycle ?? 7;
  const today = data.can_claim ? (data.streak % cycle) + 1 : data.streak;
  const showDays = online && data.can_claim;

  return (
    <Animated.View entering={FadeIn.duration(300)}>
      <View className="mx-5 mb-4 gap-3 rounded-3xl border border-amber-400/25 bg-black/60 p-4">
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-amber-400/15">
            <Flame size={22} color="#fbbf24" fill={data.streak > 0 ? '#fbbf24' : 'transparent'} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-black text-white">
              {data.streak > 0 ? tr('Racha de {days}', { days: days(data.streak) }) : tr('Recompensa diaria')}
            </Text>
            <Text className="text-xs text-slate-300">
              {!online
                ? tr('Conéctate a internet para reclamarla.')
                : data.can_claim
                  ? tr('Dura {n} días: después vuelve a empezar. Si faltas un día, también.', { n: cycle })
                  : tr('Reclamada hoy. Vuelve mañana por {n} GP.', { n: data.next_points })}
            </Text>
          </View>
          {won > 0 && !data.can_claim ? (
            <Animated.Text entering={ZoomIn.springify().damping(9)} style={{ color: '#fcd34d', fontFamily: FONT, fontWeight: '900', fontSize: 18 }}>
              +{won}
            </Animated.Text>
          ) : !online ? (
            <WifiOff size={18} color="#94a3b8" />
          ) : null}
        </View>

        {showDays && (
          <>
            <View className="flex-row gap-1.5">
              {Array.from({ length: cycle }, (_, i) => i + 1).map((day) => (
                <View key={day} className={`flex-1 items-center rounded-2xl border py-2 ${
                  day === today ? 'border-amber-300 bg-amber-400/20' : 'border-white/10 bg-white/5'}`}>
                  <Text className="text-[10px] text-slate-400">{tr('Día {n}', { n: day })}</Text>
                  {day < today ? (
                    <Check size={16} color="#34d399" />
                  ) : (
                    <Text className={`text-sm font-black ${day === today ? 'text-amber-200' : 'text-slate-300'}`}>
                      {day * data.step}
                    </Text>
                  )}
                </View>
              ))}
            </View>
            <Button title={tr('Reclamar {n} GP', { n: data.next_points })} icon={Gift} loading={busy} onPress={claim} />
          </>
        )}
        <ErrorNote message={claimError} />
      </View>
    </Animated.View>
  );
}
