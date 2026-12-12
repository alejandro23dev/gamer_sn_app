// Compara la versión instalada con la mínima publicada en Supabase (tabla app_versions)
import * as Application from 'expo-application';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { isConfigured, supabase } from '@/lib/supabase';
import { isOlder } from '@/lib/version';

const KEY = 'required-version';

type Required = { min_version: string; store_url: string };

// se recuerda en el teléfono: quedarse sin conexión no salta el aviso
function saved(): Required | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Dirección de la tienda si hay que actualizar; si no, null */
export function useRequiredUpdate(): string | null {
  const [required, setRequired] = useState<Required | null>(() => (Platform.OS === 'web' ? null : saved()));

  useEffect(() => {
    if (Platform.OS === 'web' || !isConfigured) return;
    async function check() {
      const { data, error } = await supabase.from('app_versions')
        .select('min_version,store_url').eq('platform', Platform.OS).maybeSingle();
      // sin conexión o sin la tabla: se queda lo último que se sabía
      if (error) return;
      localStorage.setItem(KEY, JSON.stringify(data));
      setRequired(data);
    }
    check();
    // también al volver a la app: quizá lleva días abierta en segundo plano
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => appState.remove();
  }, []);

  const installed = Application.nativeApplicationVersion;
  if (!required || !installed || !isOlder(installed, required.min_version)) return null;
  // sin dirección no se bloquea: el usuario no tendría cómo salir de ahí
  return required.store_url || null;
}
