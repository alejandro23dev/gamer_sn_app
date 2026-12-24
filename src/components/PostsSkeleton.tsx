// La silueta de las publicaciones mientras llegan: con las medidas de PostCard, para que al aparecer no salte nada de sitio
import { View } from 'react-native';

import { PhotoEdges, Separator } from './PostCard';
import { Bone, Loader } from './Skeleton';

export function PostsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <Loader>
      {Array.from({ length: count }, (_, i) => (
        <View key={i}>
          <View className="mb-1">
            <Bone h="auto" r={0} style={{ aspectRatio: 1.25 }} />
            <PhotoEdges />
            <View className="absolute left-0 right-0 top-0 flex-row items-center gap-3 px-4 pt-4">
              <Bone w={44} h={44} r={22} />
              <View className="flex-1 gap-2">
                <Bone w={`${42 - (i % 3) * 7}%`} h={14} />
                <Bone w="20%" h={10} />
              </View>
              <Bone w={36} h={36} r={18} />
            </View>
          </View>
          <View className="gap-2.5 px-4 pb-1 pt-3">
            <Bone w="92%" h={13} />
            <Bone w={`${64 - (i % 3) * 12}%`} h={13} />
          </View>
          <View className="flex-row gap-7 px-4 pb-2 pt-3.5">
            {[0, 1, 2].map((n) => <Bone key={n} w={27} h={27} r={14} />)}
          </View>
          <Separator />
        </View>
      ))}
    </Loader>
  );
}
