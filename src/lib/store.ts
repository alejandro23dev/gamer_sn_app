// La versión que hay en la tienda. En iOS se le pregunta a la App Store por internet; en Android, a Google Play con nuestro módulo
// modules/store-update. Así la app avisa sola de una versión nueva, sin apuntarla en ningún sitio.
import * as Application from 'expo-application';
import { Platform } from 'react-native';

import StoreUpdate from '../../modules/store-update';
import { isOlder } from './version';

export type StoreVersion = { version: string; url: string };

/** Lo que se compara con la tienda: en Android, el versionCode, que es lo que da Google Play */
const installed = Platform.OS === 'android' ? Application.nativeBuildVersion : Application.nativeApplicationVersion;

export const isNewer = ({ version }: StoreVersion) => !!installed && isOlder(installed, version);

async function appStore(): Promise<StoreVersion | null> {
  const response = await fetch(`https://itunes.apple.com/lookup?bundleId=${Application.applicationId}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`App Store: ${response.status}`);
  const [app] = (await response.json()).results;
  // si pide un iOS más nuevo que el del teléfono, no se podría actualizar
  if (!app || isOlder(String(Platform.Version), app.minimumOsVersion)) return null;
  return { version: app.version, url: `https://apps.apple.com/app/id${app.trackId}` };
}

async function googlePlay(): Promise<StoreVersion | null> {
  const code = (await StoreUpdate?.availableAsync()) ?? 0;
  return code ? { version: String(code), url: `https://play.google.com/store/apps/details?id=${Application.applicationId}` } : null;
}

/** La que se puede instalar en este teléfono. null: ninguna. Falla si no se puede preguntar */
export async function storeVersion() {
  if (__DEV__) return null; // en Expo Go sería la versión de Expo Go
  return Platform.OS === 'ios' ? appStore() : Platform.OS === 'android' ? googlePlay() : null;
}
