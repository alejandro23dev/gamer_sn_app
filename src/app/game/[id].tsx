import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Gamepad2, Play, Power, Trophy, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FavoriteButton } from '@/components/FavoriteButton';
import { GameArt } from '@/components/GameArt';
import { InviteSheet } from '@/components/InviteSheet';
import { GamePlatforms } from '@/components/platforms';
import { PlayerRow } from '@/components/PlayerRow';
import { RoomSkeleton, RowsSkeleton } from '@/components/Skeleton';
import { Button, Empty, ErrorNote, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useFriendsPlaying } from '@/hooks/useFriendsPlaying';
import { byPresence, unwrap } from '@/lib/api';
import { CATALOG, gameDescription, gameModes, inviteToGame, listGames } from '@/lib/games';
import { setPending } from '@/lib/local';
import { supabase } from '@/lib/supabase';
import { CARD_RATIO, cardShadow, colors } from '@/lib/theme';
import type { Player } from '@/lib/types';
import { tr, trKnown } from '@/lib/i18n';

const COVER = 100;

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { refresh } = useAppData();
  const { session, profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  // desde un aviso se llega sin pasar por la lista: aquí también se descarga
  const catalog = useCached(CATALOG, listGames, { every: 600000 });
  const game = catalog.data?.find((g) => g.id === id);
  const playingThis = profile?.current_game_id === id;

  const { data, error, reload } = useCached(
    `game-players:${id}`,
    async () =>
      (unwrap(await supabase.from('player_status').select('*').eq('current_game_id', id).limit(100)) as Player[])
        .filter((p) => p.id !== session?.user.id),
    { every: 10000, enabled: !!game },
  );
  // tus amigos van en su propio apartado, y no se repiten debajo
  const friends = useFriendsPlaying().filter((p) => p.current_game_id === id);
  const others = data?.filter((p) => !friends.some((f) => f.id === p.id)).sort(byPresence);

  async function toggle() {
    // Se guarda en el teléfono al instante y se sube cuando haya conexión
    setPending(session!.user.id, 'playing', playingThis ? '' : id);
    setBusy(true);
    await refreshProfile();
    await reload();
    setBusy(false);
  }

  const modes = game ? gameModes(game) : '';

  return (
    <View className="flex-1 bg-night">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        {game ? (
          <>
            <View style={{ height: 270 }}>
              <GameArt game={game} radius={0} />
              <LinearGradient colors={['#05060f55', '#05060f00', colors.night]} style={StyleSheet.absoluteFill} />
            </View>
            <View className="-mt-16 flex-row items-end gap-4 px-5">
              <Animated.View entering={ZoomIn.duration(350)}>
                <View style={{
                  width: COVER, height: COVER * CARD_RATIO, borderRadius: 16, boxShadow: cardShadow(game.accent_color),
                }}>
                  <GameArt game={game} width={COVER} />
                </View>
              </Animated.View>
              <View className="flex-1 pb-1">
                <Text className="text-2xl font-black text-white">{game.title}</Text>
                <Text className="text-xs text-slate-300">
                  {[trKnown(game.genre), game.release_year].filter(Boolean).join(' · ')}
                </Text>
                {!!modes && <Text className="mt-0.5 text-xs text-slate-300">{modes}</Text>}
                {game.is_goty && (
                  <View className="mt-1 flex-row items-center gap-1.5">
                    <Trophy color="#fbbf24" size={14} />
                    <Text className="text-xs font-black uppercase text-amber-300">{tr('Juego del año')}</Text>
                  </View>
                )}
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
              {playingThis && profile?.show_online === false && (
                <Text className="text-center text-xs leading-4 text-slate-400">
                  {tr('Tienes desactivado «Mostrar en línea»: tus amigos no ven que estás jugando ni reciben el aviso.')}
                </Text>
              )}
            </Animated.View>

            {friends.length > 0 && (
              <>
                <Section title={tr('Amigos jugando')} />
                {friends.map((p, i) => <PlayerRow key={p.id} player={p} index={i} />)}
              </>
            )}
            <Section title={others ? tr('Jugando ahora ({n})', { n: others.length }) : tr('Jugando ahora')} />
            <ErrorNote message={error} />
            {!others && !error && <RowsSkeleton count={3} />}
            {others?.map((p, i) => <PlayerRow key={p.id} player={p} index={i} />)}
            {others?.length === 0 && <Empty icon={Gamepad2} text={tr('Nadie más está jugando ahora.')} />}
          </>
        ) : catalog.data || catalog.error ? (
          <View style={{ paddingTop: insets.top + 80 }}>
            <ErrorNote message={catalog.error} />
            <Empty icon={Gamepad2} text={tr('Este juego no está disponible.')} />
          </View>
        ) : (
          <RoomSkeleton />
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
          <FavoriteButton item={game} kind="games" size={40} />
        </View>
      )}
      {game && inviting && (
        <InviteSheet visible onClose={() => setInviting(false)}
          intro={tr('Le llegará un mensaje para jugar contigo a')} name={game.title}
          empty={tr('Aún no tienes amigos a los que invitar. Añádelos desde Social.')}
          send={async (friend) => {
            await inviteToGame(friend, game.id);
            refresh(); // la invitación llega como mensaje: se descarga para verla en el chat
          }} />
      )}
    </View>
  );
}
