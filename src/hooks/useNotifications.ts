import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useOnline } from './useNetwork';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { friendAction } from '@/lib/api';
import { EVENTS_HOME, respondEvent } from '@/lib/events';
import { newId } from '@/lib/id';
import { enqueue } from '@/lib/local';
import {
  clearNotifications, onPushResponse, onPushTokenChange, registerPush, setBadge, setPushUser, unregisterPush,
} from '@/lib/notifications';
import { syncNow } from '@/lib/sync';

const log = (e: { message?: string }) => console.log('Push:', e.message);

// Si el registro falla (mala conexión, servicio de avisos aún sin arrancar...), se reintenta
const RETRY_MS = [5_000, 20_000, 60_000];

/** Conecta las notificaciones con la sesión y la navegación. Se usa una sola vez */
export function useNotifications() {
  const { session } = useAuth();
  const { unread, roomUnread, friendships, refresh } = useAppData();
  const online = useOnline();
  const userId = session?.user.id;
  const requests = friendships.filter((f) => f.status === 'pending' && f.addressee_id === userId).length;
  const rooms = Object.values(roomUnread).reduce((total, n) => total + n, 0);

  useEffect(() => {
    setPushUser(userId ?? null);
    if (!userId) clearNotifications();
  }, [userId]);

  useEffect(() => {
    if (!online) return;
    if (!userId) {
      // Por si se cerró la sesión sin conexión y el teléfono sigue registrado
      unregisterPush().catch(log);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const register = (attempt: number) => {
      // sin pedir permiso: se pide antes con una explicación (components/PushSetting.tsx)
      registerPush({ ask: false }).catch((e) => {
        log(e);
        if (!cancelled && attempt < RETRY_MS.length) timer = setTimeout(register, RETRY_MS[attempt], attempt + 1);
      });
    };
    register(0);
    const stopTokenListener = onPushTokenChange();
    // Si activa el permiso desde los ajustes del teléfono, se registra al volver
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') registerPush({ ask: false }).catch(log);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopTokenListener();
      appState.remove();
    };
  }, [userId, online]);

  useEffect(() => {
    if (!userId) return;
    const update = () => setBadge(unread + requests + rooms);
    update();
    const appState = AppState.addEventListener('change', update);
    return () => appState.remove();
  }, [userId, unread, requests, rooms]);

  useEffect(() => {
    if (!userId) return;
    return onPushResponse(({ data, action, text }) => {
      // Un aviso antiguo de otra cuenta usada en este teléfono se ignora
      if (data.to !== userId) return;

      if (data.type === 'message') {
        if (action === 'reply' && text) {
          // Sale ahora o cuando haya conexión, como cualquier mensaje
          enqueue(userId, { type: 'message', payload: { to: data.from, content: text.slice(0, 2000), clientId: newId() } });
          syncNow(userId).then(refresh);
        }
        router.navigate(`/chat/${data.from}`);
      } else if (data.type === 'room_message') {
        if (action === 'reply' && text) {
          enqueue(userId, { type: 'room-message', payload: { to: data.room!, content: text.slice(0, 2000), clientId: newId() } });
          syncNow(userId).then(refresh);
        }
        router.navigate(`/room-chat/${data.room}`);
      } else if (data.type === 'friend_playing') {
        router.navigate(`/game/${data.game}`);
      } else if (data.type === 'post_like' || data.type === 'post_tag' || data.type === 'comment_mention') {
        router.navigate(`/post/${data.post}`);
      } else if (data.type === 'pro_gift') {
        // la cuenta se pone al día y se ven las ventajas
        syncNow(userId).then(refresh);
        router.navigate('/settings/subscription');
      } else if (data.type === 'event_cancel') {
        router.navigate(EVENTS_HOME);
      } else if (data.type.startsWith('event_')) {
        if (data.type === 'event_invite' && (action === 'accept' || action === 'reject')) {
          respondEvent(data.event!, action === 'accept').catch(log);
        }
        router.navigate(`/event/${data.event}`);
      } else {
        if (action === 'accept' || action === 'reject') {
          friendAction(userId, action === 'accept' ? 'friend-accept' : 'friend-reject', data.from).then(refresh);
        }
        router.navigate(`/player/${data.from}`);
      }
      refresh();
    });
  }, [userId, refresh]);
}
