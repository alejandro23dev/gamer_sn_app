// Saber si Google Play tiene una versión más nueva de la app
import { requireOptionalNativeModule } from 'expo';

type StoreUpdate = {
  /** El versionCode que se puede instalar; 0 si ya está el último. Falla si la app no se instaló desde Google Play */
  availableAsync(): Promise<number>;
};

/** null en iOS, en la web y en una compilación de la app anterior a este módulo */
export default requireOptionalNativeModule<StoreUpdate>('StoreUpdate');
