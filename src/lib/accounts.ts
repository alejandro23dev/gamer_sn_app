// Enlaces al perfil de un jugador en cada plataforma. Son direcciones https: si el
// teléfono tiene la app (Steam o PS App) se abre ahí; si no, en el navegador.
import type { LinkedAccount } from './types';
import { tr } from './i18n';

// SteamID64 = esta base + código de amigo
const STEAM_BASE = BigInt('76561197960265728');
const STEAM_LINK = /steamcommunity\.com\/(id|profiles)\/([\w-]+)/i;

/** Ruta del perfil si es un enlace, un SteamID64 o un código de amigo; null si es solo un nombre */
export function steamPath(value: string): string | null {
  const link = value.match(STEAM_LINK);
  if (link) return `${link[1].toLowerCase()}/${link[2]}`;
  const text = value.trim();
  if (/^7656119\d{10}$/.test(text)) return `profiles/${text}`;
  if (/^\d{5,10}$/.test(text)) return `profiles/${STEAM_BASE + BigInt(text)}`;
  return null;
}

/** Acorta un enlace pegado para que quepa (la base de datos admite 64 caracteres) */
export const cleanSteam = (value: string) =>
  (/steamcommunity\.com/i.test(value)
    ? value.trim().replace(/^https?:\/\/(www\.)?/i, '').split(/[?#]/)[0]
    : value
  ).slice(0, 64);

function steamView(value: string) {
  const path = steamPath(value);
  if (!path) {
    // el nombre de Steam se repite entre jugadores: solo se puede buscar
    return {
      provider: 'Steam', name: value, copy: value, action: tr('Buscar en Steam'),
      url: `https://steamcommunity.com/search/users/#text=${encodeURIComponent(value)}`,
    };
  }
  const vanity = value.match(STEAM_LINK);
  const name = vanity?.[1].toLowerCase() === 'id' ? vanity[2]
    : /^\d{5,10}$/.test(value.trim()) ? tr('Código {code}', { code: value.trim() })
    : tr('Perfil de Steam');
  return {
    provider: 'Steam', name, action: tr('Abrir en Steam'), url: `https://steamcommunity.com/${path}`,
    copy: vanity ? `https://steamcommunity.com/${path}` : value.trim(),
  };
}

/** Cómo se muestra una cuenta y adónde lleva al tocarla */
export function accountView({ provider, external_name: value }: LinkedAccount) {
  if (provider === 'steam') return steamView(value);
  if (provider === 'psn') {
    return {
      provider: 'PlayStation', name: value, copy: value, action: tr('Abrir en PS App'),
      url: `https://profile.playstation.com/${encodeURIComponent(value)}`,
    };
  }
  // La app de Xbox no admite enlaces a perfiles: se abre su página
  return {
    provider: 'Xbox', name: value, copy: value, action: tr('Abrir perfil en xbox.com'),
    url: `https://www.xbox.com/play/user/${encodeURIComponent(value.replace('#', ''))}`,
  };
}
