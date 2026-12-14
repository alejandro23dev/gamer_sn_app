import { tr } from './i18n';
// Misma regla que la restricción profiles_alias_check de db.sql
export const ALIAS = /^[A-Za-z0-9_.]{3,20}$/;
export const ALIAS_RULE = tr('El alias usa de 3 a 20 letras, números, _ o .');

/** Descarta mientras se escribe lo que no se admite (espacios, tildes, ñ y otros símbolos) */
export const cleanAlias = (text: string) => text.replace(/[^A-Za-z0-9_.]/g, '');
