// Idioma de la app: el del teléfono. En español si está en español; con cualquier otro, en inglés.
// Los textos se escriben en español dentro de tr() y su traducción va en en.ts.
import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import { AppState, Platform } from 'react-native';

import { en } from './en';

export type TextKey = keyof typeof en;

const deviceLang = () => (getLocales()[0]?.languageCode === 'es' ? 'es' : 'en');

export const lang: 'es' | 'en' = deviceLang();

/** Para fechas y horas: respeta la región del teléfono si su idioma es el que se muestra */
export const locale = getLocales()[0]?.languageCode === lang ? getLocales()[0].languageTag : lang;

export function tr(text: TextKey, params?: Record<string, string | number>): string {
  const out: string = lang === 'es' ? text : en[text];
  return params ? out.replace(/\{(\w+)\}/g, (_, key: string) => String(params[key] ?? '')) : out;
}

/** Para textos que llegan de fuera (la base de datos): los que no conoce se quedan como están */
export const trKnown = (text: string) => (Object.hasOwn(en, text) ? tr(text as TextKey) : text);

// Android permite cambiar de idioma sin cerrar la app: al volver a ella se recarga
if (Platform.OS === 'android') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active' && deviceLang() !== lang) reloadAppAsync();
  });
}
