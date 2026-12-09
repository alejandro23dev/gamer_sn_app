// Misma regla que la restricción profiles_alias_check de db.sql
export const ALIAS = /^[a-z0-9]{3,20}$/;
export const ALIAS_RULE = 'El alias usa de 3 a 20 letras minúsculas o números.';

/** Convierte a minúsculas y descarta símbolos mientras se escribe */
export const cleanAlias = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
