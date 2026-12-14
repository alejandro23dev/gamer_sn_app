// Copia un texto al portapapeles y lo confirma cambiando el icono un momento
import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { showDialog } from './Dialog';
import { Pressy } from './ui';
import { tr } from '@/lib/i18n';

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    const done = await Clipboard.setStringAsync(text).catch(() => false);
    if (done) setCopied(true);
    // algunos navegadores no dejan escribir en el portapapeles
    else await showDialog({ title: tr('No se pudo copiar'), message: text });
  }

  return (
    <Pressy label={label} onPress={copy} disabled={!text}
      className={`-mr-2 h-10 w-10 items-center justify-center rounded-full bg-white/10 ${text ? '' : 'opacity-40'}`}>
      {copied ? <Check size={18} color="#34d399" /> : <Copy size={17} color="#fff" />}
    </Pressy>
  );
}
