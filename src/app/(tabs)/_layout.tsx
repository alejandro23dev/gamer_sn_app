import { Tabs } from 'expo-router';
import { Gamepad2, House, MessageCircle, UserRound, Users } from 'lucide-react-native';

import { BlurTargetsProvider, FloatingTabBar, type TabInfo } from '@/components/FloatingTabBar';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { colors } from '@/lib/theme';

export default function TabsLayout() {
  const { unread, friendships } = useAppData();
  const { session } = useAuth();
  const requests = friendships.filter((f) => f.status === 'pending' && f.addressee_id === session?.user.id).length;

  const tabs: Record<string, TabInfo> = {
    index: { title: 'Inicio', icon: House },
    games: { title: 'Juegos', icon: Gamepad2 },
    social: { title: 'Social', icon: Users, badge: requests },
    messages: { title: 'Mensajes', icon: MessageCircle, badge: unread },
    profile: { title: 'Perfil', icon: UserRound },
  };

  return (
    <BlurTargetsProvider>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} tabs={tabs} />}
        screenOptions={{
          headerShown: false,
          animation: 'shift',
          sceneStyle: { backgroundColor: colors.night },
        }}>
        {Object.keys(tabs).map((name) => (
          <Tabs.Screen key={name} name={name} options={{ title: tabs[name].title }} />
        ))}
      </Tabs>
    </BlurTargetsProvider>
  );
}
