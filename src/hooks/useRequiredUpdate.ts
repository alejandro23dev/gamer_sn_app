// Si hay que actualizar la app: porque la tienda ya tiene una versión más nueva (lib/store.ts) o porque la instalada es anterior a la
// mínima puesta en el panel (tabla app_versions de Supabase)
import * as Application from 'expo-application';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { isNewer, storeVersion, type StoreVersion } from '@/lib/store';
import { isConfigured, supabase } from '@/lib/supabase';
import { isOlder } from '@/lib/version';

const KEY = 'required-version';
const STORE_KEY = 'store-version';
/** Cada cuánto se le vuelve a preguntar a la tienda */
const STORE_EVERY = 60 * 60 * 1000;

type Required = { min_version: string; store_url: string };

// se recuerda en el teléfono: quedarse sin conexión no salta el aviso
function saved<T>(key: string): T | null {
  if (Platform.OS === 'web') return null;
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

/** Dirección de la tienda si hay que actualizar; si no, null */
export function useRequiredUpdate(): string | null {
  const [required, setRequired] = useState(() => saved<Required>(KEY));
  const [store, setStore] = useState(() => saved<StoreVersion>(STORE_KEY));

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let asked = 0;
    // sin conexión o sin la tabla: se queda lo último que se sabía
    async function checkRequired() {
      if (!isConfigured) return;
      const { data, error } = await supabase.from('app_versions')
        .select('min_version,store_url').eq('platform', Platform.OS).maybeSingle();
      if (error) return;
      localStorage.setItem(KEY, JSON.stringify(data));
      setRequired(data);
    }
    async function checkStore() {
      if (Date.now() - asked < STORE_EVERY) return;
      asked = Date.now();
      try {
        const next = await storeVersion();
        localStorage.setItem(STORE_KEY, JSON.stringify(next));
        setStore(next);
      } catch {
        asked = 0; // se intenta otra vez al volver a la app
      }
    }
    const check = () => {
      checkRequired();
      checkStore();
    };
    check();
    // también al volver a la app: quizá lleva días abierta en segundo plano
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => appState.remove();
  }, []);

  const installed = Application.nativeApplicationVersion;
  // sin dirección no se bloquea: el usuario no tendría cómo salir de ahí
  if (required?.store_url && installed && isOlder(installed, required.min_version)) return required.store_url;
  return store && isNewer(store) ? store.url : null;
}
