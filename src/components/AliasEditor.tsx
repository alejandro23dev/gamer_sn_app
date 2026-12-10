// Cambiar el alias: una vez cada 30 días (lo aplica el servidor). No se guarda solo, porque
// un nombre a medio escribir quedaría bloqueado un mes: hay que pulsar el botón y confirmar.
import { AtSign, Check } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { showDialog } from './Dialog';
import { Button, Field } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useOnline } from '@/hooks/useNetwork';
import { ALIAS, ALIAS_RULE, cleanAlias } from '@/lib/alias';
import { unwrap } from '@/lib/api';
import { daysUntil } from '@/lib/dates';
import { ALIAS_TAKEN, friendlyError } from '@/lib/errors';
import { readCache, writeCache } from '@/lib/local';
import { checkSessionError } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import type { Player } from '@/lib/types';

const LOCK_MS = 30 * 86400000;

export function AliasEditor({ profile }: { profile: Player }) {
  const { session, refreshProfile } = useAuth();
  const { refresh } = useAppData();
  const online = useOnline();
  const me = session!.user.id;
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const daysLeft = daysUntil(profile.alias_locked_until);
  const locked = daysLeft > 0;
  const value = locked ? profile.alias : (draft ?? profile.alias);
  const changed = value !== profile.alias;

  async function save() {
    if (!ALIAS.test(value)) return setError(ALIAS_RULE);
    const accepted = await showDialog({
      title: `¿Cambiar tu alias a ${value}?`,
      message: 'No podrás volver a cambiarlo hasta dentro de 30 días.',
      confirmText: 'Cambiar',
      cancelText: 'Cancelar',
      icon: AtSign,
    });
    if (!accepted) return;

    setBusy(true);
    setError(null);
    try {
      const result = unwrap(await supabase.rpc('change_alias', { p_alias: value })) as string;
      if (result === 'taken') setError(ALIAS_TAKEN);
      else if (result === 'invalid') setError(ALIAS_RULE);
      else {
        if (result === 'ok') {
          // se ve al momento; la sincronización trae la fecha exacta
          const saved = readCache<Player>(me, 'profile');
          writeCache(me, 'profile', {
            ...saved, alias: value, alias_locked_until: new Date(Date.now() + LOCK_MS).toISOString(),
          });
        }
        setDraft(null);
        refreshProfile().then(refresh);
      }
    } catch (e) {
      checkSessionError(e);
      setError(friendlyError(e));
    }
    setBusy(false);
  }

  return (
    <View className="gap-2 px-5">
      <View className={locked || !online ? 'opacity-50' : ''}>
        <Field icon={AtSign} placeholder="Alias" maxLength={20} value={value} editable={!locked && online}
          error={error ?? undefined}
          onChangeText={(v) => {
            setDraft(cleanAlias(v));
            setError(null);
          }} />
      </View>
      <Text className="px-1 text-xs leading-4 text-slate-500">
        {locked
          ? `Podrás cambiar tu alias en ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}.`
          : online
            ? 'Solo puedes cambiarlo una vez cada 30 días.'
            : 'Necesitas conexión para cambiar tu alias.'}
      </Text>
      {changed && online && (
        <Button title="Cambiar alias" icon={Check} loading={busy} onPress={save} />
      )}
    </View>
  );
}
