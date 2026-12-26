// Ajustes > Afiliados
import { Affiliates } from '@/components/Affiliates';
import { SettingsScreen } from '@/components/SettingsScreen';
import { tr } from '@/lib/i18n';

export default function AffiliatesScreen() {
  return <SettingsScreen title={tr('Afiliados')}>{(profile) => <Affiliates profile={profile} />}</SettingsScreen>;
}
