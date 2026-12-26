// El ranking de los PRO. Se abre desde el perfil
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Ranking } from '@/components/Ranking';
import { Background, Header } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function RankingScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Background tint="#4a3310">
      <Header title="Ranking" subtitle={tr('Los mejores PRO Players')} back />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}>
        <Ranking />
      </ScrollView>
    </Background>
  );
}
