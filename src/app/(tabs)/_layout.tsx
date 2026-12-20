import { Tabs } from 'expo-router';
import { Bell, CalendarDays, DoorOpen, Gamepad2, House, MessageCircle, Trophy, UserRound, Users } from 'lucide-react-native';

import { BlurTargetsProvider, FloatingTabBar, type TabInfo } from '@/components/FloatingTabBar';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useEvents } from '@/hooks/useEvents';
import { hasStarted } from '@/lib/events';
import { isPro } from '@/lib/pro';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

export default function TabsLayout() {
  const { unread, roomUnread, unseen, friendships } = useAppData();
  const { session, profile } = useAuth();
  const requests = friendships.filter((f) => f.status === 'pending' && f.addressee_id === session?.user.id).length;
  // invitaciones a eventos sin contestar; se miran cada minuto aunque no se abra la pestaña
  const invitations = useEvents(60000).data?.events.filter((e) => e.status === 'pending' && !hasStarted(e)).length ?? 0;

  const tabs: Record<string, TabInfo> = {
    index: { title: tr('Inicio'), icon: House },
    games: { title: tr('Juegos'), icon: Gamepad2 },
    rooms: { title: tr('Salas'), icon: DoorOpen, badge: Object.values(roomUnread).reduce((total, n) => total + n, 0) },
    events: { title: tr('Eventos'), icon: CalendarDays, badge: invitations },
    ranking: { title: 'Ranking', icon: Trophy, center: true, locked: !!profile && !isPro(profile) },
    social: { title: 'Social', icon: Users, badge: requests },
    messages: { title: tr('Mensajes'), icon: MessageCircle, badge: unread },
    notifications: { title: tr('Notificaciones'), icon: Bell, badge: unseen },
    profile: { title: tr('Perfil'), icon: UserRound },
  };

  return (
    <BlurTargetsProvider>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} tabs={tabs} />}
        screenOptions={{
          headerShown: false,
          animation: 'fade', // la vista actual se desvanece y aparece la nueva
          sceneStyle: { backgroundColor: colors.night },
        }}>
        {Object.keys(tabs).map((name) => (
          <Tabs.Screen key={name} name={name} options={{ title: tabs[name].title }} />
        ))}
      </Tabs>
    </BlurTargetsProvider>
  );
}
