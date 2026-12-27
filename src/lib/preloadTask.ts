// La tarea en segundo plano que trae contenido por adelantado (preload.ts). El sistema decide el momento exacto: 8 horas es lo mínimo que pasa entre
// una y otra. Tiene que definirse al arrancar el código, antes que las pantallas: el teléfono puede despertar la app sin abrirla (index.js).
import { isRunningInExpoGo, requireOptionalNativeModule } from 'expo';

const TASK = 'preload-content';

// en la web, en Expo Go y en una compilación de la app anterior a esto no está
const available = !isRunningInExpoGo() && !!requireOptionalNativeModule('ExpoBackgroundTask') && !!requireOptionalNativeModule('ExpoTaskManager');
/* eslint-disable @typescript-eslint/no-require-imports -- con import fallarían donde no están */
const Background = available ? (require('expo-background-task') as typeof import('expo-background-task')) : null;
const Tasks = available ? (require('expo-task-manager') as typeof import('expo-task-manager')) : null;
/* eslint-enable @typescript-eslint/no-require-imports */

if (Background) {
  Tasks?.defineTask(TASK, async () => {
    try {
      const { preloadContent } = await import('./preload');
      await preloadContent();
      return Background.BackgroundTaskResult.Success;
    } catch (e) {
      console.log('Contenido por adelantado:', e instanceof Error ? e.message : e);
      return Background.BackgroundTaskResult.Failed;
    }
  });
}

/** La deja programada. Se puede llamar cada vez que se abre la app */
export async function registerPreload() {
  if (!Background) return;
  const { PRELOAD_HOURS } = await import('./preload');
  await Background.registerTaskAsync(TASK, { minimumInterval: PRELOAD_HOURS * 60 }).catch((e) => console.log('Contenido por adelantado:', e));
}
