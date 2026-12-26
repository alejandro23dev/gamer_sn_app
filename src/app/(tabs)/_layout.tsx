import { Tabs } from 'expo-router';
import { CalendarDays, Clapperboard, DoorOpen, House, Plus, UserRound, Users } from 'lucide-react-native';

import { BlurTargetsProvider, FloatingTabBar, type TabInfo } from '@/components/FloatingTabBar';
import { useAppData } from '@/context/AppData';
import { useAuth } from '@/context/Auth';
import { useEvents } from '@/hooks/useEvents';
import { hasStarted } from '@/lib/events';
import { colors } from '@/lib/theme';
import { tr } from '@/lib/i18n';

/** La app se abre en Clips, y el botón «atrás» de Android vuelve ahí antes de salir (backBehavior) */
export const unstable_settings = { anchor: 'index' };

export default function TabsLayout() {
  const { unread, roomUnread, friendships } = useAppData();
  const { session } = useAuth();
  const requests = friendships.filter((f) => f.status === 'pending' && f.addressee_id === session?.user.id).length;
  // invitaciones a eventos sin contestar; se miran cada minuto aunque no se abra la pestaña
  const invitations = useEvents(60000).data?.events.filter((e) => e.status === 'pending' && !hasStarted(e)).length ?? 0;

  const tabs: Record<string, TabInfo> = {
    home: { title: tr('Inicio'), icon: House },
    index: { title: 'Clips', icon: Clapperboard },
    events: { title: tr('Eventos'), icon: CalendarDays, badge: invitations },
    publish: { title: tr('Nueva publicación'), icon: Plus, center: true },
    // dentro están los mensajes y las solicitudes de amistad
    social: { title: 'Social', icon: Users, badge: unread + requests },
    rooms: { title: tr('Salas'), icon: DoorOpen, badge: Object.values(roomUnread).reduce((total, n) => total + n, 0) },
    profile: { title: tr('Perfil'), icon: UserRound },
  };

  return (
    <BlurTargetsProvider>
      <Tabs
        backBehavior="initialRoute"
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
