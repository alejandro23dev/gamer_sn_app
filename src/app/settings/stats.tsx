// Ajustes > Mis estadísticas: cómo les va a tus videos. Lo último descargado se ve también sin conexión
import { VideoStats } from '@/components/VideoStats';
import { RowsSkeleton } from '@/components/Skeleton';
import { Background, ErrorNote, Header } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useCached } from '@/hooks/useCached';
import { useOnline } from '@/hooks/useNetwork';
import { OFFLINE_ERROR } from '@/lib/errors';
import { tr } from '@/lib/i18n';
import { STATS, myVideos, type VideoStat } from '@/lib/stats';

export default function StatsScreen() {
  const { session, profile } = useAuth();
  const online = useOnline();
  const me = session!.user.id;
  const { data, error } = useCached<VideoStat[]>(STATS, () => myVideos(me), { every: 300000 });
  const count = data?.length ?? 0;
  return (
    <Background tint={`${profile?.avatar_color ?? '#1b1f4b'}66`}>
      <Header title={tr('Mis estadísticas')} back
        subtitle={count ? (count === 1 ? tr('1 video publicado') : tr('{n} videos publicados', { n: count })) : undefined} />
      <ErrorNote message={error ?? (!online && !data ? OFFLINE_ERROR : null)} />
      {data ? <VideoStats videos={data} /> : online && !error && <RowsSkeleton count={5} />}
    </Background>
  );
}
