// Ajustes > Seguridad: a quién has bloqueado, con la opción de desbloquear
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar } from './Avatar';
import { showDialog } from './Dialog';
import { PlatformBadge } from './platforms';
import { Text } from './Text';
import { Pressy } from './ui';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useLocal } from '@/hooks/useLocal';
import { useOnline } from '@/hooks/useNetwork';
import { OFFLINE_ERROR, friendlyError } from '@/lib/errors';
import { readCache } from '@/lib/local';
import { unblockUser } from '@/lib/moderation';
import type { BlockedUser } from '@/lib/types';
import { tr } from '@/lib/i18n';

export function BlockedUsers() {
  const { refresh } = useAppData();
  const online = useOnline();
  const me = useAuth().session!.user.id;
  const data = useLocal(() => readCache<BlockedUser[]>(me, 'blocked'), me);
  const [busy, setBusy] = useState<string | null>(null);

  async function unblock(user: BlockedUser) {
    const accepted = await showDialog({
      title: tr('¿Desbloquear a {name}?', { name: user.alias }),
      message: tr('Podrá volver a verte y enviarte solicitudes. Para chatear tendréis que ser amigos de nuevo.'),
      confirmText: tr('Desbloquear'),
      cancelText: tr('Cancelar'),
    });
    if (!accepted) return;
    setBusy(user.id);
    try {
      await unblockUser(me, user.id);
      refresh(); // vuelve a descargar su perfil y el chat
    } catch (e) {
      showDialog({ title: tr('No se pudo desbloquear'), message: friendlyError(e), danger: true });
    }
    setBusy(null);
  }

  return (
    <View className="gap-2 px-5">
      {!data?.length && (
        <Text className="px-1 text-xs leading-4 text-slate-500">
          {data ? tr('No has bloqueado a nadie.') : online ? tr('Cargando…') : OFFLINE_ERROR}
        </Text>
      )}
      {data?.map((user) => (
        <View key={user.id} className="flex-row items-center gap-3 rounded-2xl bg-white/5 p-3">
          <Avatar icon={user.avatar_icon} color={user.avatar_color} size={44} player={user} />
          <View className="flex-1 flex-row items-center gap-1.5">
            <Text className="shrink text-base font-bold text-white" numberOfLines={1}>{user.alias}</Text>
            <PlatformBadge platform={user.platform} />
          </View>
          <Pressy label={tr('Desbloquear a {name}', { name: user.alias })} disabled={busy !== null} onPress={() => unblock(user)}
            className={`rounded-full bg-white/10 px-4 py-2.5 ${busy === user.id ? 'opacity-50' : ''}`}>
            <Text className="text-sm font-bold text-white">{tr('Desbloquear')}</Text>
          </Pressy>
        </View>
      ))}
    </View>
  );
}
