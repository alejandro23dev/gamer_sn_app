// Mis estadísticas (Ajustes): cómo les va a tus videos. Salen de tus propias publicaciones (player_posts en db.sql), que ya traen sus cuentas
import { playerPosts, type Post } from './posts';

export type VideoStat = Pick<Post, 'id' | 'content' | 'created_at' | 'likes' | 'comments'> & { cover: string | null; game: string | null; views: number };
export type Count = 'views' | 'likes' | 'comments';

/** Dónde se guarda en el teléfono */
export const STATS = 'my-videos';
/** De cuántas en cuántas se piden (lo máximo que da el servidor) y hasta cuántas publicaciones se miran */
const PAGE = 30;
const MAX = 600;

export async function myVideos(user: string): Promise<VideoStat[]> {
  const posts: Post[] = [];
  while (posts.length < MAX) {
    const page = await playerPosts(user, posts.at(-1), PAGE);
    posts.push(...page);
    if (page.length < PAGE) break;
  }
  return posts.filter((p) => p.video_url).map((p) => ({
    id: p.id, content: p.content, created_at: p.created_at, cover: p.image_url, game: p.game?.title ?? null,
    likes: p.likes, comments: p.comments, views: p.views ?? 0,
  }));
}

export const totalOf = (videos: VideoStat[], count: Count) => videos.reduce((sum, v) => sum + v[count], 0);

/** De más a menos. Con lo mismo, primero el más nuevo */
export const sortedBy = (videos: VideoStat[], count: Count) =>
  [...videos].sort((a, b) => b[count] - a[count] || Date.parse(b.created_at) - Date.parse(a.created_at));

/** Con menos que esto aún no se sabe si ha gustado: en una cuenta que empieza, dos visualizaciones ya superan la media */
const MIN_VIEWS = 10;
const MIN_LIKES = 3;

/** Los que han pegado: llegan a la media de tus videos en visualizaciones y también en Me gusta. Primero, los más fuertes en las dos cosas a la vez */
export function hits(videos: VideoStat[]) {
  const enough = (count: Count, min: number) => Math.max(min, totalOf(videos, count) / videos.length);
  const views = enough('views', MIN_VIEWS);
  const likes = enough('likes', MIN_LIKES);
  return videos.filter((v) => v.views >= views && v.likes >= likes).sort((a, b) => b.views * b.likes - a.views * a.likes);
}
