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
import { headsetReach } from '@/components/Headset';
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
import { tr } from '@/lib/i18n';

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
  const game = online && player?.current_game_id ? gameById.get(player.current_game_id) : null;
  const details = player ? [
    { label: tr('Plataforma principal'), value: platformOf(player.platform)?.name },
    { label: tr('País'), value: player.country && `${flag(player.country)} ${countryName(player.country)}` },
    { label: tr('Idiomas'), value: [player.lang_primary, player.lang_secondary].filter(Boolean).map(languageName).join(' · ') },
  ].filter((d) => d.value) : [];

  return (
    <Background tint={player ? `${player.avatar_color}77` : undefined}>
      <Header title={tr('Jugador')} back />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: 40 }}>
        <ErrorNote message={actionError ?? error} />
        {!player && !error && (data
          ? <Empty icon={UserX} text={tr('Este jugador no está disponible.')} />
          : <PlayerSkeleton />)}
        {player && (
          <>
            {/* los auriculares (en línea) sobresalen por encima del avatar: se les deja sitio para que el ScrollView no los recorte */}
            <Animated.View entering={ZoomIn.duration(300)} style={{ alignItems: 'center', gap: 8, paddingTop: online && player.is_online ? headsetReach(110) : 0 }}>
              <Avatar icon={player.avatar_icon} color={player.avatar_color} size={110} online={online && player.is_online} player={player} />
              <View className="flex-row items-center gap-2 px-6">
                <Text className="shrink text-3xl font-black text-white" numberOfLines={1}>{player.alias}</Text>
                <PlatformBadge platform={player.platform} size={28} />
              </View>
              <Text className={statusOf(player).className}>{statusOf(player).text}</Text>
              <GpChip points={player.gp ?? 0} />
              {!!player.bio && <Text className="px-8 text-center text-slate-300">{player.bio === 'Estoy en Players!' ? tr('Estoy en Players!') : player.bio}</Text>}
            </Animated.View>

            {id !== me && (
              <Animated.View entering={FadeInDown.delay(100)} style={{ padding: 20, gap: 10 }}>
                {!friendship && (
                  <Button title={tr('Añadir amigo')} icon={UserPlus} loading={busy} onPress={() => act(() => friendAction(me, 'friend-request', id, player))} />
                )}
                {friendship?.status === 'pending' && friendship.addressee_id === me && (
                  <Button title={tr('Aceptar solicitud')} icon={Check} loading={busy} onPress={() => act(() => friendAction(me, 'friend-accept', id))} />
                )}
                {friendship?.status === 'pending' && friendship.requester_id === me && (
                  <Button title={tr('Cancelar solicitud enviada')} icon={Clock} variant="ghost" loading={busy}
                    onPress={() => act(() => friendAction(me, 'friend-remove', id))} />
                )}
                {friendship?.status === 'accepted' && (
                  <>
                    <Button title={tr('Enviar mensaje')} icon={MessageCircle} onPress={() => router.push(`/chat/${id}`)} />
                    <Button title={tr('Eliminar amigo')} icon={UserMinus} variant="danger" loading={busy}
                      onPress={async () => {
                        const accepted = await showDialog({
                          title: tr('Eliminar amigo'),
                          message: tr('¿Quitar a {name} de sus amigos?', { name: player.alias }),
                          confirmText: tr('Eliminar'),
                          cancelText: tr('Cancelar'),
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
                <Section title={tr('Jugando ahora')} />
                <Pressy label={game.title} onPress={() => router.push(`/game/${game.id}`)}>
                  <View className="mx-5" style={{ height: 150 }}>
                    <GameArt game={game} />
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
                <Section title={tr('Cuentas de juego')} />
                {accounts.map((a) => <AccountCard key={a.provider} account={a} />)}
                <Text className="mx-6 text-xs text-slate-500">
                  {accounts.length
                    ? tr('Toca una cuenta para ver su perfil allí y añadir a este jugador.')
                    : tr('Aún no ha añadido cuentas de Steam, Xbox o PlayStation.')}
                </Text>
              </>
            )}

            {details.length > 0 && (
              <>
                <Section title={tr('Información')} />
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
