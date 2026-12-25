// Los permisos, siempre explicados antes con una ventana propia. Al entrar por primera vez salen uno detrás de otro, pero
// solo con la app a la vista: nunca durante el recorrido (lo decide app/_layout.tsx) ni encima de un anuncio (Dialog.tsx).
//
// La galería: ni Android ni iOS necesitan un permiso del sistema para elegir una foto o un video, porque los elige el jugador en el
// selector del teléfono y la app solo recibe esa. Pedir el de toda la galería (READ_MEDIA_IMAGES) hace que Google Play
// rechace la app, y Apple pide lo mismo (norma 5.1.1). Por eso aquí se pide con una ventana nuestra y se recuerda.
import { Images } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { showDialog } from './Dialog';
import { offerPush } from './PushSetting';
import { tr } from '@/lib/i18n';
import { photosEnabled } from '@/lib/posts';

const PHOTOS_KEY = 'photos-access';
/** iOS no puede abrir la galería mientras la ventana anterior aún se está cerrando */
const IOS_CLOSE = 600;
/** Lo que se deja ver la app antes de la primera ventana */
const FIRST_WAIT = 900;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Si se puede abrir la galería. Si aún no se ha aceptado, lo pregunta (otra vez, si se dijo que no) */
export async function allowPhotos(): Promise<boolean> {
  if (Platform.OS === 'web' || localStorage.getItem(PHOTOS_KEY) === 'yes') return true;
  const ios = Platform.OS === 'ios';
  const accepted = await showDialog({
    title: ios ? tr('Fotos y videos en tus publicaciones') : tr('¿Permitir el acceso a tu galería?'),
    message: tr('Para añadir una foto o un video a una publicación se abrirá tu galería. Players solo recibe lo que tú elijas: no ve lo demás ni entra en tu galería por su cuenta.'),
    // Apple rechaza las ventanas previas a un acceso que ofrecen «Permitir» o «Ahora no»: solo se puede continuar
    confirmText: ios ? tr('Continuar') : tr('Permitir'),
    cancelText: ios ? undefined : tr('Ahora no'),
    icon: Images,
  });
  localStorage.setItem(PHOTOS_KEY, accepted ? 'yes' : 'no');
  if (accepted && ios) await wait(IOS_CLOSE);
  return accepted;
}

/** Las ventanas de la primera vez. `ready`: ya se está usando la app, sin nada por delante */
export function useFirstPermissions(ready: boolean) {
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      await offerPush().catch(() => {});
      if (!cancelled && photosEnabled && !localStorage.getItem(PHOTOS_KEY)) await allowPhotos();
    }, FIRST_WAIT);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready]);
}
