// Notificaciones push: canales, botones, registro del teléfono y respuestas del usuario
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type * as NotificationsType from 'expo-notifications';
import { Platform } from 'react-native';

import { checkProGift } from './proGift';
import { readSound, type SoundId } from './sounds';
import { supabase } from './supabase';
import { lang, tr } from './i18n';

// La web y Expo Go en Android no admiten push: ahí no se carga el módulo.
// La misma comprobación que hace expo-notifications antes de lanzar su error.
const unsupported = Platform.OS === 'web' || (Platform.OS === 'android' && isRunningInExpoGo());

const Notifications: typeof NotificationsType | null = unsupported
  ? null
  : // eslint-disable-next-line @typescript-eslint/no-require-imports -- carga condicional
    require('expo-notifications');

const TYPES = [
  'message', 'friend_request', 'friend_accept', 'friend_playing', 'room_message',
  'event_invite', 'event_accept', 'event_reminder', 'event_cancel', 'pro_gift', 'post_like', 'post_tag', 'comment_mention',
] as const;
const ACTIONS = ['reply', 'accept', 'reject'] as const;
const TOKEN_KEY = 'push-token';

/** Datos que añade db.sql a cada aviso: quién lo provoca y para qué cuenta es */
export type PushData = {
  type: (typeof TYPES)[number]; from: string; to: string; room?: string; game?: string; event?: string; post?: string;
};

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

/** Chat que está en pantalla (el amigo o la sala): sus mensajes no generan aviso */
export function setActiveChat(partnerId: string | null) {
  activeChat = partnerId;
}

export function isActiveChat(partnerId: string) {
  return activeChat === partnerId;
}

function readData(notification: NotificationsType.Notification): PushData | null {
  const data = notification.request.content.data;
  const isId = (value: unknown) => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);
  const valid = !!data && TYPES.includes(data.type as PushData['type']) && isId(data.from) && isId(data.to)
    && (data.type !== 'room_message' || isId(data.room)) && (data.type !== 'friend_playing' || isId(data.game))
    && (!String(data.type).startsWith('event_') || isId(data.event)) && (!(String(data.type).startsWith('post_') || data.type === 'comment_mention') || isId(data.post));
  return valid ? (data as PushData) : null;
}

// Qué hacer cuando llega un aviso con la app abierta
Notifications?.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = readData(notification);
    const onScreen = (data?.type === 'message' && data.from === activeChat)
      || (data?.type === 'room_message' && data.room === activeChat);
    // el regalo de PRO con la app abierta sale en una ventana (useProGift), no como aviso
    if (data?.type === 'pro_gift' && data.to === currentUser) checkProGift();
    const show = !data || (data.to === currentUser && !onScreen && data.type !== 'pro_gift');
    return {
      shouldPlaySound: show,
      shouldSetBadge: false,
      shouldShowBanner: show,
      shouldShowList: show,
    };
  },
});

// Android fija el sonido al crear el canal: cada sonido tiene sus propios canales.
// Los nombres coinciden con send_push en db.sql
const channelId = (base: 'messages' | 'friends', sound: SoundId) => (sound === 'default' ? base : `${base}_${sound}`);

/** Canales de Android y botones de los avisos */
async function configure(api: typeof NotificationsType, sound: SoundId) {
  if (Platform.OS === 'android') {
    const custom = sound === 'default' ? undefined : `${sound}.wav`;
    const channels = [
      { id: 'default', name: tr('General'), sound: undefined },
      { id: channelId('messages', sound), name: tr('Mensajes'), sound: custom },
      { id: channelId('friends', sound), name: tr('Amistades'), sound: custom },
    ];
    for (const channel of channels) {
      await api.setNotificationChannelAsync(channel.id, {
        name: channel.name,
        ...(channel.sound && { sound: channel.sound }),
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
      buttonTitle: tr('Responder'),
      textInput: { placeholder: tr('Escribe un mensaje'), submitButtonTitle: tr('Enviar') },
      options: { opensAppToForeground: true },
    },
  ]);
  await api.setNotificationCategoryAsync('friendRequest', [
    { identifier: 'accept', buttonTitle: tr('Aceptar'), options: { opensAppToForeground: true } },
    { identifier: 'reject', buttonTitle: tr('Rechazar'), options: { opensAppToForeground: true, isDestructive: true } },
  ]);
  // invitación a un evento (db.sql, event_invite)
  await api.setNotificationCategoryAsync('eventInvite', [
    { identifier: 'accept', buttonTitle: tr('Aceptar'), options: { opensAppToForeground: true } },
    { identifier: 'reject', buttonTitle: tr('Rechazar'), options: { opensAppToForeground: true, isDestructive: true } },
  ]);
}

/** Quita los canales de los sonidos que ya no se usan */
async function removeOldChannels(api: typeof NotificationsType, sound: SoundId) {
  if (Platform.OS !== 'android') return;
  const keep = [channelId('messages', sound), channelId('friends', sound)];
  for (const { id } of await api.getNotificationChannelsAsync()) {
    if (/^(messages|friends)(_|$)/.test(id) && !keep.includes(id)) await api.deleteNotificationChannelAsync(id);
  }
}

type RegisterOptions = { ask?: boolean; device?: NotificationsType.DevicePushToken };

let queue: Promise<unknown> = Promise.resolve();

/**
 * Registra este teléfono (y el sonido elegido) para el usuario actual.
 * Con `ask: false` no muestra el permiso: solo registra si ya estaba concedido.
 */
export function registerPush(options: RegisterOptions = {}) {
  // de uno en uno: dos registros a la vez podrían borrar los canales que el otro acaba de anunciar
  const next = queue.then(() => register(options));
  queue = next.catch(() => {});
  return next;
}

async function register({ ask = true, device }: RegisterOptions) {
  if (!Notifications) return;
  const sound = readSound();
  // Los canales deben existir antes de pedir permiso (Android 13+)
  await configure(Notifications, sound);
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
  // el sistema va con el token (informativo)
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  let { error } = await supabase.rpc('register_push_token', { p_token: data, p_sound: sound, p_lang: lang, p_platform: platform });
  // la base de datos aún no admite el sistema (falta ejecutar db.sql): se registra sin él
  if (error?.code === 'PGRST202') ({ error } = await supabase.rpc('register_push_token', { p_token: data, p_sound: sound, p_lang: lang }));
  // ...ni el idioma: se registra sin él
  if (error?.code === 'PGRST202') ({ error } = await supabase.rpc('register_push_token', { p_token: data, p_sound: sound }));
  if (error) throw error;
  // solo cuando el servidor ya envía por los canales nuevos
  await removeOldChannels(Notifications, sound);
}

export type PushStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

/** Estado del permiso de avisos de este teléfono, sin pedirlo. `unavailable`: simulador o web */
export async function pushStatus(): Promise<PushStatus> {
  if (!Notifications || !Device.isDevice) return 'unavailable';
  try {
    return (await Notifications.getPermissionsAsync()).status as PushStatus;
  } catch {
    return 'unavailable';
  }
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

async function dismiss(matches: (data: PushData) => boolean) {
  if (!Notifications) return;
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    for (const notification of shown) {
      const data = readData(notification);
      if (data && matches(data)) await Notifications.dismissNotificationAsync(notification.request.identifier);
    }
  } catch (e) {
    console.log('Push:', e);
  }
}

/** Quita de la bandeja los avisos que el usuario ya ha atendido dentro de la app */
export const dismissFrom = (from: string, type: PushData['type']) =>
  dismiss((data) => data.from === from && data.type === type);

/** Los del chat de una sala, al abrirlo */
export const dismissRoom = (room: string) => dismiss((data) => data.type === 'room_message' && data.room === room);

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
