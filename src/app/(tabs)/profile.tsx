// Tu perfil: la racha diaria, tu avatar, el ranking y lo que has publicado. Lo demás está en Ajustes, en el botón de arriba (src/app/settings)
import { router } from 'expo-router';
import { Check, Lock, Pencil, Settings, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Avatar, avatarColors } from '@/components/Avatar';
import { avatarKey, avatarList } from '@/components/avatars';
import { CopyButton } from '@/components/CopyButton';
import { DailyReward } from '@/components/DailyReward';
import { TabScene, useTabSpace } from '@/components/FloatingTabBar';
import { GpChip } from '@/components/Gp';
import { PlatformBadge } from '@/components/platforms';
import { PostList } from '@/components/PostList';
import { Sheet } from '@/components/Sheet';
import { ProfileSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { ActionRow, Background, Header, Pressy, Section } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useAutoSave } from '@/hooks/useAutoSave';
import { usePlayerPosts } from '@/hooks/useFeed';
import { checkVideos } from '@/lib/autoplay';
import { tr } from '@/lib/i18n';
import { setPending } from '@/lib/local';
import { isPro } from '@/lib/pro';
import { tourRef } from '@/lib/tour';
import type { Player } from '@/lib/types';

function MyProfile({ profile }: { profile: Player }) {
  const { session, refreshProfile } = useAuth();
  const tabSpace = useTabSpace();
  const me = session!.user.id;
  const [avatarOpen, setAvatarOpen] = useState(false);
  const wall = usePlayerPosts(me);
  const pro = isPro(profile);

  const avatar = useAutoSave(`${profile.avatar_icon}|${profile.avatar_color}`, async (value) => {
    const [icon, color] = value.split('|');
    if (icon !== profile.avatar_icon) setPending(me, 'avatar_icon', icon);
    if (color !== profile.avatar_color) setPending(me, 'avatar_color', color);
    refreshProfile();
    return null;
  });
  const [icon, color] = avatar.value.split('|');

  return (
    <>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: tabSpace }}
        // al acercarse al final se piden las siguientes
        scrollEventThrottle={200}
        onScroll={({ nativeEvent: { layoutMeasurement, contentOffset, contentSize } }) => {
          checkVideos();
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 700) wall.loadMore();
        }}
        onContentSizeChange={checkVideos}>
        <DailyReward />
        <View className="items-center gap-2 pt-5">
          <Pressy label={tr('Cambiar avatar y color')} onPress={() => setAvatarOpen(true)}>
            <Avatar icon={icon} color={color} size={112} online player={profile} crown="left" />
            <View className="absolute -bottom-1 -right-1 h-10 w-10 items-center justify-center rounded-full border-4 border-night bg-cyan-500">
              <Pencil size={15} color="#fff" />
            </View>
          </Pressy>
          <View className="flex-row items-center gap-2 px-6">
            <Text className="shrink text-2xl font-black text-white" numberOfLines={1}>{profile.alias}</Text>
            {/* el alias es único: con él basta para que te encuentren */}
            <CopyButton text={profile.alias} label={tr('Copiar tu alias')} />
            <PlatformBadge platform={profile.platform ?? ''} size={24} />
          </View>
          <Text className="text-xs text-slate-400">{session!.user.email}</Text>
        </View>
        <View className="mx-5 mt-4">
          <ActionRow icon={Trophy} title="Ranking" subtitle={tr('Los mejores PRO Players')} onPress={() => router.push('/ranking')} />
        </View>

        <Section title={tr('Publicaciones')} />
        <PostList wall={wall} mine online />
      </ScrollView>

      <Sheet visible={avatarOpen} title={tr('Tu avatar')} onClose={() => setAvatarOpen(false)}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}
          contentContainerStyle={{ alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
          <Avatar icon={icon} color={color} size={96} online player={profile} />
          {/* primero los que se pueden elegir: los de PRO son muchos y los dejarían al final */}
          {[false, true].map((premium) => (
            <View key={String(premium)} className="items-center gap-2">
              <Text className={`text-xs font-bold uppercase tracking-widest ${premium ? 'text-amber-300' : 'text-slate-400'}`}>
                {premium ? 'PRO Player' : tr('Básicos')}
              </Text>
              <View className="flex-row flex-wrap justify-center gap-1.5">
                {avatarList.filter((a) => a.premium === premium).map(({ key, name }) => {
                  const locked = premium && !pro;
                  return (
                    <Pressy key={key} label={locked ? tr('Avatar {name}, solo PRO', { name }) : tr('Avatar {name}', { name })}
                      onPress={() => {
                        if (!locked) return avatar.change(`${key}|${color}`);
                        setAvatarOpen(false);
                        router.push('/settings/subscription');
                      }}>
                      <View className={`rounded-full border-2 p-0.5 ${avatarKey(icon) === key && !locked ? 'border-cyan-300' : 'border-transparent'}`}>
                        <View className={locked ? 'opacity-40' : ''}>
                          <Avatar icon={key} color={color} size={54} />
                        </View>
                        {locked && (
                          <View className="absolute bottom-0 right-0 h-6 w-6 items-center justify-center rounded-full bg-black/80">
                            <Lock size={13} color="#fbbf24" />
                          </View>
                        )}
                      </View>
                    </Pressy>
                  );
                })}
              </View>
            </View>
          ))}
          <View className="flex-row flex-wrap justify-center gap-2">
            {avatarColors.map((c) => (
              <Pressy key={c} label={`Color ${c}`} onPress={() => avatar.change(`${icon}|${c}`)}>
                <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: c }}>
                  {color === c && <Check color="#fff" size={18} />}
                </View>
              </Pressy>
            ))}
          </View>
        </ScrollView>
      </Sheet>
    </>
  );
}

export default function Profile() {
  const { profile } = useAuth();
  return (
    <TabScene name="profile">
      <Background tint={`${profile?.avatar_color ?? '#1b1f4b'}66`}>
        <Header title={tr('Mi perfil')} right={(
          <>
            {profile && <GpChip points={profile.gp ?? 0} />}
            <View ref={tourRef('tab-settings')} collapsable={false}>
              <Pressy label={tr('Ajustes')} onPress={() => router.push('/settings')}
                className="h-11 w-11 items-center justify-center rounded-full bg-white/10">
                <Settings color="#fff" size={22} />
              </Pressy>
            </View>
          </>
        )} />
        {profile ? <MyProfile profile={profile} /> : <ProfileSkeleton />}
      </Background>
    </TabScene>
  );
}
