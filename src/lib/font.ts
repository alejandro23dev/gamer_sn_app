// La letra de la app: Outfit. Va integrada en la app compilada (plugin expo-font de app.json), así que está lista desde
// el primer instante. Expo Go, la web y las compilaciones anteriores a ese cambio no la traen: ahí se carga al arrancar.
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { Outfit_800ExtraBold } from '@expo-google-fonts/outfit/800ExtraBold';
import { Outfit_900Black } from '@expo-google-fonts/outfit/900Black';
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';

/** Una sola familia: el grosor lo elige `fontWeight` (400, 600, 700, 800 o 900) */
export const FONT = 'Outfit';

/** Si algo falla o tarda más que esto, se entra con la letra del teléfono */
const MAX_WAIT = 2000;

// Android la registra por la familia; iOS, por el nombre de cada archivo
const isReady = () => Font.getLoadedFonts().some((name) => name === FONT || name === `${FONT}-Regular`);

const load = () => Font.loadAsync([{
  fontFamily: FONT,
  fontDefinitions: [
    { path: Outfit_400Regular, weight: 400, style: 'normal' },
    { path: Outfit_600SemiBold, weight: 600, style: 'normal' },
    { path: Outfit_700Bold, weight: 700, style: 'normal' },
    { path: Outfit_800ExtraBold, weight: 800, style: 'normal' },
    { path: Outfit_900Black, weight: 900, style: 'normal' },
  ],
}]);

/** false solo mientras se carga: un texto pintado antes se quedaría con la letra del teléfono */
export function useFontReady() {
  const [ready, setReady] = useState(isReady);
  useEffect(() => {
    if (ready) return;
    const done = () => setReady(true);
    const timer = setTimeout(done, MAX_WAIT);
    load().catch((e) => console.warn('No se ha podido cargar Outfit', e)).finally(done);
    return () => clearTimeout(timer);
  }, [ready]);
  return ready;
}
