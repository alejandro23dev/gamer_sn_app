// Las publicaciones en vivo: la base de datos avisa por el canal público «posts» (db.sql, sección PUBLICACIONES) cuando cambian
// los Me gusta o los comentarios de una, cuando alguien publica y cuando se borra una. Todas las pantallas comparten un solo canal:
// se abre con la primera que escucha y se cierra con la última.
import type { RealtimeChannel } from '@supabase/supabase-js';

import type { Post, ViewCount } from './posts';
import { supabase } from './supabase';

export type PostEvent =
  | { type: 'counts'; id: string; likes: number; comments: number; views?: number }
  | { type: 'created'; id: string; author: string }
  | { type: 'deleted'; id: string }
  /** la acabas de publicar tú en este teléfono */
  | { type: 'published'; id: string; post: Post };

type Listener = (event: PostEvent) => void;

const listeners = new Set<Listener>();
let channel: RealtimeChannel | null = null;

/** Lo que has publicado desde que se abrió la app, lo último primero */
let published: Post[] = [];

function emit(event: PostEvent) {
  if (event.type === 'deleted') published = published.filter((p) => p.id !== event.id);
  listeners.forEach((listener) => listener(event));
}

/** Enseña al momento, arriba del muro, lo que se acaba de publicar */
export function announcePublished(post: Post) {
  published = [post, ...published];
  emit({ type: 'published', id: post.id, post });
}

/** Para la lista que aún no se había abierto cuando se publicó: lo tuyo primero y, después, las que acaban de llegar */
export const withPublished = (owner: string, batch: Post[]) =>
  [...published.filter((p) => p.author.id === owner && !batch.some((q) => q.id === p.id)), ...batch];

type LikeListener = (id: string, result: { liked: boolean; likes: number }) => void;
const likeListeners = new Set<LikeListener>();

/** Le has dado o quitado el Me gusta en este teléfono: lo enseñan todas las pantallas donde sale */
export const announceLiked: LikeListener = (id, result) => likeListeners.forEach((listener) => listener(id, result));

/** Escucha los Me gusta de este teléfono: no usa el canal, así que funciona sin conexión. Devuelve cómo dejar de escuchar */
export function listenLikes(listener: LikeListener) {
  likeListeners.add(listener);
  return () => {
    likeListeners.delete(listener);
  };
}

type ViewListener = (id: string, views: number) => void;
const viewListeners = new Set<ViewListener>();

/** Las visualizaciones que llevan los videos que se acaban de ver en este teléfono */
export const announceViews = (counts: ViewCount[]) =>
  counts.forEach(({ id, views }) => viewListeners.forEach((listener) => listener(id, views)));

/** Las escucha. Devuelve cómo dejar de escuchar */
export function listenViews(listener: ViewListener) {
  viewListeners.add(listener);
  return () => {
    viewListeners.delete(listener);
  };
}

/** Lo que llega es { event, payload }; según la versión, lo nuestro puede venir dentro de otro `payload` */
const body = (message: unknown) => {
  const { payload } = (message ?? {}) as { payload?: Record<string, unknown> & { payload?: Record<string, unknown> } };
  return (payload?.payload ?? payload ?? {}) as Record<string, unknown>;
};

function open() {
  channel = supabase
    .channel('posts')
    .on('broadcast', { event: 'counts' }, (message) => {
      const { id, likes, comments, views } = body(message);
      if (typeof id !== 'string') return;
      emit({ type: 'counts', id, likes: Number(likes) || 0, comments: Number(comments) || 0, ...(typeof views === 'number' && { views }) });
    })
    .on('broadcast', { event: 'created' }, (message) => {
      const { id, author } = body(message);
      if (typeof id === 'string') emit({ type: 'created', id, author: String(author ?? '') });
    })
    .on('broadcast', { event: 'deleted' }, (message) => {
      const { id } = body(message);
      if (typeof id === 'string') emit({ type: 'deleted', id });
    })
    .subscribe();
}

/** Escucha los cambios. Devuelve la función para dejar de escuchar */
export function listenPosts(listener: Listener) {
  listeners.add(listener);
  if (!channel) open();
  return () => {
    listeners.delete(listener);
    if (!listeners.size && channel) {
      supabase.removeChannel(channel);
      channel = null;
    }
  };
}
