import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Vibración media al pulsar un botón */
export function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Vibración al mantener pulsado algo */
export function longPress() {
  // en Android, la del sistema para esta pulsación (respeta el ajuste de vibración al tocar)
  const done = Platform.OS === 'android'
    ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Long_Press)
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  done.catch(() => {});
}
