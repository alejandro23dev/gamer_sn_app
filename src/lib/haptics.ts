import * as Haptics from 'expo-haptics';

/** Vibración media al pulsar un botón */
export function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}
