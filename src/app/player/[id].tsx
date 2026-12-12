import { useOnline } from '@/hooks/useNetwork';
import { GpChip } from '@/components/Gp';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Check, Clock, MessageCircle, UserMinus, UserPlus, UserX } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { AccountCard } from '@/components/AccountCard';
import { Avatar } from '@/components/Avatar';
import { showDialog } from '@/components/Dialog';
import { GameArt } from '@/components/GameArt';
import { PlatformBadge, platformOf } from '@/components/platforms';
import { usePlayerStatus } from '@/components/PlayerRow';
import { SafetyActions } from '@/components/SafetyActions';
import { PlayerSkeleton } from '@/components/Skeleton';
import { Background, Button, Empty, ErrorNote, Header, Pressy, Section } from '@/components/ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { friendAction, unwrap } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { countryName, flag, languageName } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { LinkedAccount, Player } from '@/lib/types';
import { useCached } from '@/hooks/useCached';

export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { friendships, gameById, people, refresh } = useAppData();
  const statusOf = usePlayerStatus();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const me = session!.user.id;
  const friendship = friendships.find((f) => f.requester_id === id || f.addressee_id === id);

  // Los amigos y contactos ya están guardados; solo se pide a quien no conoces
  const known = people.get(id);
  useFocusEffect(useCallback(() => void refresh(), [refresh]));
  const { data, error } = useCached(`player:${id}`, async () => {
    const [player, accounts] = await Promise.all([
      // sin fila: la cuenta ya no existe o hay un bloqueo entre los dos
      supabase.from('player_status').select('*').eq('id', id).maybeSingle(),
      supabase.from('linked_accounts').select('*').eq('user_id', id),
    ]);
    return { player: unwrap(player) as Player | null, accounts: unwrap(accounts) as LinkedAccount[] };
  }, { every: 10000, enabled: !known?.version });

  async function act(action: () => Promise<void>) {
    setBusy(true);
    try {
      setActionError(null);
      await action();
      await refresh();
    } catch (e) {
      setActionError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  const player = known?.version ? known : (data?.player ?? known);
  const accountsReady = !!known?.version || !!data;
  const accounts = [...(known?.version ? known.accounts : (data?.accounts ?? []))]
    .sort((a, b) => a.provider.localeCompare(b.provider));
  const game = player?.current_game_id ? gameById.get(player.current_game_id) : null;
  const details = player ? [
    { label: 'Plataforma principal', value: platformOf(player.platform)?.name },
    { label: 'País', value: player.country && `${flag(player.country)} ${countryName(player.country)}` },
    { label: 'Idiomas', value: [player.lang_primary, player.lang_secondary].filter(Boolean).map(languageName).join(' · ') },
  ].filter((d) => d.value) : [];

  return (
    <Background tint={player ? `${player.avatar_color}77` : undefined}>
      <Header title="Jugador" back />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}>
        <ErrorNote message={actionError ?? error} />
        {!player && !error && (data
          ? <Empty icon={UserX} text="Este jugador no está disponible." />
          : <PlayerSkeleton />)}
        {player && (
          <>
            <Animated.View entering={ZoomIn.duration(300)} style={{ alignItems: 'center', gap: 8 }}>
              <Avatar icon={player.avatar_icon} color={player.avatar_color} size={110} online={online && player.is_online} player={player} />
              <View className="flex-row items-center gap-2 px-6">
                <Text className="shrink text-3xl font-black text-white" numberOfLines={1}>{player.alias}</Text>
                <PlatformBadge platform={player.platform} size={28} />
              </View>
              <Text className={statusOf(player).className}>{statusOf(player).text}</Text>
              <GpChip points={player.gp ?? 0} />
              {!!player.bio && <Text className="px-8 text-center text-slate-300">{player.bio}</Text>}
            </Animated.View>

            {id !== me && (
              <Animated.View entering={FadeInDown.delay(100)} style={{ padding: 20, gap: 10 }}>
                {!friendship && (
                  <Button title="Añadir amigo" icon={UserPlus} loading={busy} onPress={() => act(() => friendAction(me, 'friend-request', id, player))} />
                )}
                {friendship?.status === 'pending' && friendship.addressee_id === me && (
                  <Button title="Aceptar solicitud" icon={Check} loading={busy} onPress={() => act(() => friendAction(me, 'friend-accept', id))} />
                )}
                {friendship?.status === 'pending' && friendship.requester_id === me && (
                  <Button title="Cancelar solicitud enviada" icon={Clock} variant="ghost" loading={busy}
                    onPress={() => act(() => friendAction(me, 'friend-remove', id))} />
                )}
                {friendship?.status === 'accepted' && (
                  <>
                    <Button title="Enviar mensaje" icon={MessageCircle} onPress={() => router.push(`/chat/${id}`)} />
                    <Button title="Eliminar amigo" icon={UserMinus} variant="danger" loading={busy}
                      onPress={async () => {
                        const accepted = await showDialog({
                          title: 'Eliminar amigo',
                          message: `¿Quitar a ${player.alias} de sus amigos?`,
                          confirmText: 'Eliminar',
                          cancelText: 'Cancelar',
                          danger: true,
                          icon: UserMinus,
                        });
                        if (accepted) await act(() => friendAction(me, 'friend-remove', id));
                      }} />
                  </>
                )}
                <SafetyActions player={player} />
              </Animated.View>
            )}

            {game && (
              <>
                <Section title="Jugando ahora" />
                <Pressy label={game.title} onPress={() => router.push(`/game/${game.id}`)}>
                  <View className="mx-5" style={{ height: 150 }}>
                    <GameArt game={game} wide />
                    <LinearGradient colors={['#05060f00', '#05060fe6']} locations={[0.4, 1]}
                      style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} />
                    <Text className="absolute bottom-3 left-4 right-4 text-lg font-black text-white" numberOfLines={1}>
                      {game.title}
                    </Text>
                  </View>
                </Pressy>
              </>
            )}

            {accountsReady && (
              <>
                <Section title="Cuentas de juego" />
                {accounts.map((a) => <AccountCard key={a.provider} account={a} />)}
                <Text className="mx-6 text-xs text-slate-500">
                  {accounts.length
                    ? 'Toca una cuenta para ver su perfil allí y añadir a este jugador.'
                    : 'Aún no ha añadido cuentas de Steam, Xbox o PlayStation.'}
                </Text>
              </>
            )}

            {details.length > 0 && (
              <>
                <Section title="Información" />
                <View className="mx-5 gap-3 rounded-2xl bg-white/5 p-4">
                  {details.map((d) => (
                    <View key={d.label} className="flex-row justify-between gap-4">
                      <Text className="text-slate-400">{d.label}</Text>
                      <Text className="shrink text-right font-bold text-white">{d.value}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </Background>
  );
}
