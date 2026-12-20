import { Tabs } from 'expo-router';
import { Bell, DoorOpen, Gamepad2, House, MessageCircle, Trophy, UserRound, Users } from 'lucide-react-native';

import { BlurTargetsProvider, FloatingTabBar, type TabInfo } from '@/components/FloatingTabBar';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { isPro } from '@/lib/pro';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

export default function TabsLayout() {
  const { unread, roomUnread, unseen, friendships } = useAppData();
  const { session, profile } = useAuth();
  const requests = friendships.filter((f) => f.status === 'pending' && f.addressee_id === session?.user.id).length;

  const tabs: Record<string, TabInfo> = {
    index: { title: tr('Inicio'), icon: House },
    games: { title: tr('Juegos'), icon: Gamepad2 },
    rooms: { title: tr('Salas'), icon: DoorOpen, badge: Object.values(roomUnread).reduce((total, n) => total + n, 0) },
    social: { title: 'Social', icon: Users, badge: requests },
    ranking: { title: 'Ranking', icon: Trophy, center: true, locked: !!profile && !isPro(profile) },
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
