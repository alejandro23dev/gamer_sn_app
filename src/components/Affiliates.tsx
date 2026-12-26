// Ajustes > Afiliados: quienes escribieron tu alias al registrarse (se confirman o se rechazan)
// y el afiliado que pusiste tú, con su respuesta.
import { router } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Avatar } from './Avatar';
import { CopyButton } from './CopyButton';
import { showDialog } from './Dialog';
import { PlatformBadge } from './platforms';
import { Text } from './Text';
import { Pressy, Section } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useOnline } from '@/hooks/useNetwork';
import { unwrap } from '@/lib/api';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { checkSessionError } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { Affiliate, Affiliates as AffiliateList, Player } from '@/lib/types';
import { tr } from '@/lib/i18n';

const STATUS = {
  pending: { text: tr('Pendiente de confirmar'), className: 'text-amber-200' },
  accepted: { text: tr('Confirmado'), className: 'text-emerald-400' },
  rejected: { text: tr('Rechazado'), className: 'text-red-300' },
};

function Row({ player, children }: { player: Affiliate; children?: ReactNode }) {
  const { people } = useAppData();
  const status = STATUS[player.status];
  return (
    <View className="mx-5 mb-2 flex-row items-center gap-2 rounded-2xl bg-white/5 p-3">
      <Pressy style={{ flex: 1 }} label={player.alias} className="flex-row items-center gap-3"
        onPress={() => router.push(`/player/${player.id}`)}>
        <Avatar icon={player.avatar_icon} color={player.avatar_color} size={44} online={!!people.get(player.id)?.is_online} player={player} />
        <View className="flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text className="shrink text-base font-bold text-white" numberOfLines={1}>{player.alias}</Text>
            <PlatformBadge platform={player.platform} />
          </View>
          <Text className={`text-xs ${status.className}`} numberOfLines={1}>{status.text}</Text>
        </View>
      </Pressy>
      {children}
    </View>
  );
}

function Answer({ label, accept, disabled, onPress }: {
  label: string;
  accept: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressy label={label} disabled={disabled} onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-full ${accept ? 'bg-emerald-500/20' : 'bg-red-500/15'} ${disabled ? 'opacity-50' : ''}`}>
      {accept ? <Check size={20} color="#34d399" /> : <X size={20} color="#fca5a5" />}
    </Pressy>
  );
}

export function Affiliates({ profile }: { profile: Player }) {
  const online = useOnline();
  const { refreshProfile } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const { data, error, reload } = useCached('affiliates', async () =>
    unwrap(await supabase.rpc('my_affiliates')) as AffiliateList);

  const pending = data?.affiliates.filter((a) => a.status === 'pending') ?? [];
  const accepted = data?.affiliates.filter((a) => a.status === 'accepted') ?? [];

  async function answer(player: Affiliate, accept: boolean) {
    // rechazar no se puede deshacer: se pregunta antes
    if (!accept && !(await showDialog({
      title: tr('¿Rechazar a {name}?', { name: player.alias }),
      message: tr('No aparecerá entre tus afiliados y no se puede deshacer.'),
      confirmText: tr('Rechazar'),
      cancelText: tr('Cancelar'),
      danger: true,
    }))) return;

    setBusy(player.id);
    try {
      unwrap(await supabase.rpc('answer_affiliate', { p_user: player.id, p_accept: accept }));
      await reload();
      if (accept) refreshProfile(); // los GP ganados
    } catch (e) {
      checkSessionError(e);
      showDialog({ title: tr('No se pudo responder'), message: friendlyError(e), danger: true });
    }
    setBusy(null);
  }

  const note = (text: string) => <Text className="mx-6 text-xs leading-4 text-slate-500">{text}</Text>;

  return (
    <>
      <Section title={tr('Invita a jugadores')} />
      <View className="mx-5 flex-row items-center gap-3 rounded-2xl bg-cyan-500/10 p-4">
        <Text className="flex-1 text-xs leading-4 text-cyan-200">
          {tr('Quien se registre escribiendo tu alias, {alias}, aparecerá aquí para que lo confirmes.', { alias: profile.alias })}
          {!!data?.reward && ` ${tr('Al confirmarlo, los dos ganáis {n} GP.', { n: data.reward })}`}
        </Text>
        <CopyButton text={profile.alias} label={tr('Copiar tu alias')} />
      </View>

      {!data && (
        <>
          <Section title={tr('Tus afiliados')} />
          {note(error ?? (online ? tr('Cargando…') : OFFLINE_ERROR))}
        </>
      )}

      {pending.length > 0 && (
        <>
          <Section title={tr('Solicitudes ({n})', { n: pending.length })} />
          {pending.map((player) => (
            <Row key={player.id} player={player}>
              <Answer accept label={tr('Confirmar a {name}', { name: player.alias })}
                disabled={!online || busy !== null} onPress={() => answer(player, true)} />
              <Answer accept={false} label={tr('Rechazar a {name}', { name: player.alias })}
                disabled={!online || busy !== null} onPress={() => answer(player, false)} />
            </Row>
          ))}
        </>
      )}

      {data && (
        <>
          <Section title={tr('Tus afiliados ({n})', { n: accepted.length })} />
          {accepted.length
            ? accepted.map((player) => <Row key={player.id} player={player} />)
            : note(tr('Aún no has confirmado a nadie.'))}
        </>
      )}

      {data?.referrer && (
        <>
          <Section title={tr('Tu afiliado')} />
          <Row player={data.referrer} />
        </>
      )}
    </>
  );
}
