// Notificaciones push: canales, botones, registro del teléfono y respuestas del usuario
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import type * as NotificationsType from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';

// La web y Expo Go en Android no admiten push: ahí no se carga el módulo
const unsupported =
  Platform.OS === 'web' ||
  (Platform.OS === 'android' &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient);

const Notifications: typeof NotificationsType | null = unsupported
  ? null
  : // eslint-disable-next-line @typescript-eslint/no-require-imports -- carga condicional
    require('expo-notifications');

const TYPES = ['message', 'friend_request', 'friend_accept', 'friend_playing'] as const;
const ACTIONS = ['reply', 'accept', 'reject'] as const;
const TOKEN_KEY = 'push-token';

/** Datos que añade db.sql a cada aviso: quién lo provoca y para qué cuenta es */
export type PushData = { type: (typeof TYPES)[number]; from: string; to: string };

export type PushResponse = {
  data: PushData;
  action: (typeof ACTIONS)[number] | 'open';
  text: string;
};

let activeChat: string | null = null;
let currentUser: string | null = null;

export function setPushUser(userId: string | null) {
  currentUser = userId;
}

/** Chat que está en pantalla: sus mensajes no generan aviso */
export function setActiveChat(partnerId: string | null) {
  activeChat = partnerId;
}

export function isActiveChat(partnerId: string) {
  return activeChat === partnerId;
}

function readData(notification: NotificationsType.Notification): PushData | null {
  const data = notification.request.content.data;
  const isId = (value: unknown) => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);
  const valid = !!data && TYPES.includes(data.type as PushData['type']) && isId(data.from) && isId(data.to);
  return valid ? (data as PushData) : null;
}

// Qué hacer cuando llega un aviso con la app abierta
Notifications?.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = readData(notification);
    const show = !data || (data.to === currentUser && !(data.type === 'message' && data.from === activeChat));
    return {
      shouldPlaySound: show,
      shouldSetBadge: false,
      shouldShowBanner: show,
      shouldShowList: show,
    };
  },
});

/** Canales de Android y botones de los avisos. Los nombres coinciden con db.sql */
async function configure(api: typeof NotificationsType) {
  if (Platform.OS === 'android') {
    const channels = { default: 'General', messages: 'Mensajes', friends: 'Amistades' };
    for (const [id, name] of Object.entries(channels)) {
      await api.setNotificationChannelAsync(id, {
        name,
        importance: api.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 150, 250],
        lightColor: '#6366f1',
      });
    }
  }
  // Los botones abren la app: así la acción se ejecuta siempre, incluso si estaba cerrada
  await api.setNotificationCategoryAsync('message', [
    {
      identifier: 'reply',
      buttonTitle: 'Responder',
      textInput: { placeholder: 'Escribe un mensaje', submitButtonTitle: 'Enviar' },
      options: { opensAppToForeground: true },
    },
  ]);
  await api.setNotificationCategoryAsync('friendRequest', [
    { identifier: 'accept', buttonTitle: 'Aceptar', options: { opensAppToForeground: true } },
    { identifier: 'reject', buttonTitle: 'Rechazar', options: { opensAppToForeground: true, isDestructive: true } },
  ]);
}

/**
 * Registra este teléfono para el usuario actual.
 * Con `ask: false` no muestra el permiso: solo registra si ya estaba concedido.
 */
export async function registerPush({ ask = true, device }: { ask?: boolean; device?: NotificationsType.DevicePushToken } = {}) {
  if (!Notifications) return;
  // Los canales deben existir antes de pedir permiso (Android 13+)
  await configure(Notifications);
  if (!Device.isDevice) return;

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && ask) ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.log('Push desactivado: falta el projectId (npx eas-cli@latest init)');
    return;
  }

  const { data } = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken: device });
  localStorage.setItem(TOKEN_KEY, data);
  const { error } = await supabase.rpc('register_push_token', { p_token: data });
  if (error) throw error;
}

/** Deja de enviar avisos a este teléfono. Si falla (sin red) se reintenta más tarde */
export async function unregisterPush() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  const { error } = await supabase.rpc('remove_push_token', { p_token: token });
  if (!error) localStorage.removeItem(TOKEN_KEY);
}

/** El sistema puede cambiar el token del teléfono: hay que volver a registrarlo */
export function onPushTokenChange(): () => void {
  if (!Notifications) return () => {};
  const subscription = Notifications.addPushTokenListener((device) => {
    registerPush({ ask: false, device }).catch((e) => console.log('Push:', e.message));
  });
  return () => subscription.remove();
}

/** Número sobre el icono de la app */
export function setBadge(count: number) {
  Notifications?.setBadgeCountAsync(count).catch(() => {});
}

/** Quita de la bandeja los avisos que el usuario ya ha atendido dentro de la app */
export async function dismissFrom(from: string, type: PushData['type']) {
  if (!Notifications) return;
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    for (const notification of shown) {
      const data = readData(notification);
      if (data?.from === from && data.type === type) {
        await Notifications.dismissNotificationAsync(notification.request.identifier);
      }
    }
  } catch (e) {
    console.log('Push:', e);
  }
}

export function clearNotifications() {
  Notifications?.dismissAllNotificationsAsync().catch(() => {});
  setBadge(0);
}

const handled = new Set<string>();

/** Llama a `handle` cuando el usuario toca un aviso o uno de sus botones */
export function onPushResponse(handle: (response: PushResponse) => void): () => void {
  const api = Notifications;
  if (!api) return () => {};

  const receive = (response: NotificationsType.NotificationResponse) => {
    const { notification, actionIdentifier, userText } = response;
    const data = readData(notification);
    if (!data) return;
    // La misma respuesta puede llegar por dos vías al abrir la app
    const key = `${notification.request.identifier}|${notification.date}|${actionIdentifier}`;
    if (handled.has(key)) return;
    handled.add(key);
    api.clearLastNotificationResponse();
    api.dismissNotificationAsync(notification.request.identifier).catch(() => {});
    handle({
      data,
      action: ACTIONS.find((a) => a === actionIdentifier) ?? 'open',
      text: userText?.trim() ?? '',
    });
  };

  // App abierta desde cero tocando el aviso
  try {
    const initial = api.getLastNotificationResponse();
    if (initial) receive(initial);
  } catch (e) {
    console.log('Push:', e);
  }
  const subscription = api.addNotificationResponseReceivedListener(receive);
  return () => subscription.remove();
}
