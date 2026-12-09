import { openDatabaseSync } from 'expo-sqlite';

/** Base de datos local del dispositivo */
export const sqlite = openDatabaseSync('nexo.db');
