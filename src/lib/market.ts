// La Tienda: compra y venta de equipo de juego usado entre jugadores. Por ahora es una maqueta, sin base de datos: los anuncios de los demás son inventados
// (marketMock.ts), y los tuyos y los guardados se pierden al cerrar la app.
import * as ImagePicker from 'expo-image-picker';
import { CircuitBoard, Cpu, Disc3, Gamepad, Gamepad2, Headphones, LayoutGrid, LifeBuoy, type LucideIcon } from 'lucide-react-native';
import { useSyncExternalStore } from 'react';

import { locale, type TextKey } from './i18n';
import { MOCK_LISTINGS } from './marketMock';
import type { Player } from './types';
import { openWindow } from './windows';

export type Category = 'console' | 'pad' | 'pc' | 'part' | 'audio' | 'gear' | 'game';
export type Condition = 'mint' | 'good' | 'worn' | 'broken';

export const CATEGORIES: { key: Category; name: TextKey; icon: LucideIcon }[] = [
  { key: 'console', name: 'Consolas', icon: Gamepad },
  { key: 'pad', name: 'Mandos', icon: Gamepad2 },
  { key: 'pc', name: 'Piezas de PC', icon: Cpu },
  { key: 'part', name: 'Repuestos', icon: CircuitBoard },
  { key: 'audio', name: 'Audio', icon: Headphones },
  { key: 'gear', name: 'Volantes y VR', icon: LifeBuoy },
  { key: 'game', name: 'Juegos', icon: Disc3 },
];
export const ALL_ICON = LayoutGrid;

export const CONDITIONS: { key: Condition; name: TextKey; color: string }[] = [
  { key: 'mint', name: 'Como nuevo', color: '#34d399' },
  { key: 'good', name: 'Buen estado', color: '#22d3ee' },
  { key: 'worn', name: 'Con marcas de uso', color: '#fbbf24' },
  { key: 'broken', name: 'Para piezas', color: '#f87171' },
];

export const categoryOf = (key: Category) => CATEGORIES.find((c) => c.key === key)!;
export const conditionOf = (key: Condition) => CONDITIONS.find((c) => c.key === key)!;

export type Seller = Pick<Player, 'id' | 'alias' | 'avatar_icon' | 'avatar_color' | 'pro_until'> & {
  /** de 0 a 5. Sin ventas aún no tiene */
  rating?: number;
  sales: number;
};

/** Una foto de la app (require, que en la web no da un número) o la dirección de una de la galería */
export type Photo = number | { uri: string } | string;

export type Listing = {
  id: string;
  title: string;
  description: string;
  /** en dólares */
  price: number;
  category: Category;
  condition: Condition;
  photos: Photo[];
  place: string;
  /** también lo manda por correo; si no, solo en mano */
  ships: boolean;
  created_at: string;
  seller: Seller;
};

export const MAX_PHOTOS = 4;
export const MAX_PRICE = 99999;

const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const priceText = (price: number) => money.format(price);

// ---------- lo que hay ----------

type Market = { listings: Listing[]; saved: string[] };

const listeners = new Set<() => void>();
let market: Market = { listings: MOCK_LISTINGS, saved: [] };

function change(next: Partial<Market>) {
  market = { ...market, ...next };
  listeners.forEach((listener) => listener());
}

function listen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => market;
export const useMarket = () => useSyncExternalStore(listen, read, read);

export const toggleSaved = (id: string) =>
  change({ saved: market.saved.includes(id) ? market.saved.filter((s) => s !== id) : [id, ...market.saved] });

export const addListing = (listing: Listing) => change({ listings: [listing, ...market.listings] });

export const removeListing = (id: string) =>
  change({ listings: market.listings.filter((l) => l.id !== id), saved: market.saved.filter((s) => s !== id) });

// ---------- buscar ----------

export const SORTS = ['Más recientes', 'Más baratos', 'Más caros'] as const satisfies readonly TextKey[];
export type Sort = (typeof SORTS)[number];

/** Sin tildes, para que «bateria» encuentre «batería» */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function findListings(listings: Listing[], { query, category, condition, sort }: {
  query: string;
  category: Category | null;
  condition: Condition | null;
  sort: Sort;
}) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return listings
    .filter((l) => (!category || l.category === category) && (!condition || l.condition === condition))
    .filter((l) => {
      const text = plain(`${l.title} ${l.description} ${l.place}`);
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => (sort === 'Más baratos' ? a.price - b.price : sort === 'Más caros' ? b.price - a.price : 0)
      || Date.parse(b.created_at) - Date.parse(a.created_at));
}

// ---------- vender ----------

/** Abre la galería para elegir hasta `limit` fotos */
export async function pickPhotos(limit: number): Promise<string[]> {
  const closed = openWindow(); // en iOS el selector va dentro de la app
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: limit > 1, selectionLimit: limit, exif: false,
  }).finally(closed);
  return result.canceled ? [] : result.assets.slice(0, limit).map((asset) => asset.uri);
}
