import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const KEY = 'vibration';

/** La elección es de este teléfono; viene activada */
export function readVibration() {
  return localStorage.getItem(KEY) !== 'off';
}

export function saveVibration(enabled: boolean) {
  localStorage.setItem(KEY, enabled ? 'on' : 'off');
}

/** Vibración media al pulsar un botón */
export function tap() {
  if (!readVibration()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Vibración al mantener pulsado algo */
export function longPress() {
  if (!readVibration()) return;
  // en Android, la del sistema para esta pulsación (respeta el ajuste de vibración al tocar)
  const done = Platform.OS === 'android'
    ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  done.catch(() => {});
}

/** Vibración de premio conseguido */
export function success() {
  if (!readVibration()) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
