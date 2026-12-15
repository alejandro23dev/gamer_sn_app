import { setPending } from '@/lib/local';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Gamepad2, Play, Power, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FavoriteButton } from '@/components/FavoriteButton';
import { GameArt } from '@/components/GameArt';
import { GameInfo } from '@/components/GameInfo';
import { GameHero } from '@/components/GameHero';
import { InviteSheet } from '@/components/InviteSheet';
import { GamePlatforms } from '@/components/platforms';
import { PlayerRow } from '@/components/PlayerRow';
import { GameSkeleton, RowsSkeleton } from '@/components/Skeleton';
import { Button, Empty, ErrorNote, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { byPresence, unwrap } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { COVER_RATIO } from '@/lib/theme';
import type { Player } from '@/lib/types';
import { useCached } from '@/hooks/useCached';
import { assetSources } from '@/lib/credits';
import { tr, trKnown } from '@/lib/i18n';
import { gameDescription } from '@/lib/serverText';

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // en pantallas anchas crece para no recortar tanto el trailer
  const heroHeight = Math.max(270, Math.min((width * 9) / 16, 460));
  const { gameById } = useAppData();
  const { session, profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const game = gameById.get(id);
  const playingThis = profile?.current_game_id === id;

  const { data, error, reload } = useCached(
    `game:${id}`,
    async () =>
      (unwrap(await supabase.from('player_status').select('*').eq('current_game_id', id).limit(100)) as Player[])
        .filter((p) => p.id !== session?.user.id)
        .sort(byPresence),
    { every: 10000 },
  );

  async function toggle() {
    // Se guarda en el teléfono al instante y se sube cuando haya conexión
    setPending(session!.user.id, 'playing', playingThis ? '' : id);
    setBusy(true);
    await refreshProfile();
    await reload();
    setBusy(false);
  }

  return (
    <View className="flex-1 bg-night">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {game ? (
          <>
            <View style={{ height: heroHeight }}>
              <GameHero game={game} />
            </View>
            <View className="-mt-16 flex-row items-end gap-4 px-5" pointerEvents="box-none">
              <Animated.View entering={ZoomIn.duration(350)} style={{ width: 100, height: 100 * COVER_RATIO }}>
                <GameArt game={game} />
              </Animated.View>
              <View className="flex-1 pb-1" pointerEvents="box-none">
                <Text className="text-2xl font-black text-white">{game.title}</Text>
                <Text className="text-xs text-slate-300">
                  {[trKnown(game.genre), game.release_year].filter(Boolean).join(' · ')}
                </Text>
                <GameInfo game={game} />
              </View>
            </View>
            <Animated.View entering={FadeInDown.delay(100)} style={{ paddingHorizontal: 20, paddingTop: 16, gap: 14 }}>
              <GamePlatforms names={game.platforms} />
              <Text className="leading-6 text-slate-300">{gameDescription(game)}</Text>
              <Button title={playingThis ? tr('Dejar de jugar') : tr('Estoy jugando')} icon={playingThis ? Power : Play}
                variant={playingThis ? 'ghost' : 'primary'} loading={busy} onPress={toggle} />
              {/* solo mientras se juega: la invitación es "ven a jugar conmigo" */}
              {playingThis && (
                <Animated.View entering={FadeInDown.duration(250)}>
                  <Button title={tr('Invitar a un amigo')} icon={UserPlus} onPress={() => setInviting(true)} />
                </Animated.View>
              )}
            </Animated.View>
          </>
        ) : (
          <GameSkeleton />
        )}

        <Section title={data ? tr('Jugando ahora ({n})', { n: data.length }) : tr('Jugando ahora')} />
        <ErrorNote message={error} />
        {!data && !error && <RowsSkeleton count={3} />}
        {data?.map((p, i) => <PlayerRow key={p.id} player={p} index={i} />)}
        {data?.length === 0 && <Empty icon={Gamepad2} text={tr('Nadie más está jugando ahora.')} />}
        {/* crédito de las imágenes y el tráiler: no son nuestros */}
        {game && !!assetSources(game).length && (
          <Text className="px-5 pb-2 pt-6 text-center text-[11px] leading-4 text-slate-500">
            {tr('Portada y tráiler: © sus propietarios, desde {source}. Players no está afiliada a ellos.', { source: assetSources(game).join(', ') })}
          </Text>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 16, top: insets.top + 8 }}>
        <Pressy label={tr('Volver')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
          <ChevronLeft color="#fff" size={22} />
        </Pressy>
      </View>
      {game && (
        <View style={{ position: 'absolute', right: 16, top: insets.top + 8 }}>
          <FavoriteButton game={game} size={40} />
        </View>
      )}
      {game && <InviteSheet game={game} visible={inviting} onClose={() => setInviting(false)} />}
    </View>
  );
}
