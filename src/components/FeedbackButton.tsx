// Botón del perfil para escribirnos: abre la app de correo con el destinatario puesto
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Mail } from 'lucide-react-native';
import { View } from 'react-native';

import { showDialog } from './Dialog';
import { ActionRow } from './ui';
import { tr } from '@/lib/i18n';
import { SUPPORT_EMAIL } from '@/lib/legal';

async function write() {
  const subject = encodeURIComponent(tr('Comentario sobre Players'));
  try {
    await Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}`);
  } catch {
    // sin app de correo configurada: que al menos pueda llevarse la dirección
    const copy = await showDialog({
      title: tr('No pudimos abrir tu correo'),
      message: tr('Escríbenos a {email}', { email: SUPPORT_EMAIL }),
      confirmText: tr('Copiar correo'),
      cancelText: tr('Cerrar'),
      icon: Mail,
    });
    if (copy) await Clipboard.setStringAsync(SUPPORT_EMAIL).catch(() => false);
  }
}

export function FeedbackButton() {
  return (
    <View className="mt-6 px-5">
      <ActionRow icon={Mail} tone="highlight" title={tr('¿Algún problema con nuestra app?')}
        subtitle={tr('Envíanos tu comentario')} onPress={write} />
    </View>
  );
}
