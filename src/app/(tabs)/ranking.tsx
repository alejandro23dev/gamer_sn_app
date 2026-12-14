import { ScrollView } from 'react-native';

import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { Ranking } from '@/components/Ranking';
import { Background, Header } from '@/components/ui';
import { tr } from '@/lib/i18n';

export default function RankingTab() {
  const tabSpace = useTabSpace();
  return (
    <TabScene name="ranking">
      <Background tint="#4a3310">
        <Header title="Ranking" subtitle={tr('Los mejores PRO Players')} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabSpace }}>
          <Ranking />
        </ScrollView>
      </Background>
    </TabScene>
  );
}
