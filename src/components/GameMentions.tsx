// El texto de una publicación. En las antiguas puede haber juegos mencionados con «#» (lib/mentions.ts)
import { router } from 'expo-router';
import { useMemo, type ComponentProps } from 'react';

import { Text } from './Text';
import { useAppData } from '@/context/AppData';
import { tap } from '@/lib/haptics';
import { splitMentions } from '@/lib/mentions';

/** Los juegos mencionados van en negrita y al tocarlos se abre su información */
export function PostText({ content, className, numberOfLines, onTextLayout }: {
  content: string;
  className: string;
} & Pick<ComponentProps<typeof Text>, 'numberOfLines' | 'onTextLayout'>) {
  const { gameById } = useAppData();
  const parts = useMemo(() => splitMentions(content, gameById.values()), [content, gameById]);
  return (
    <Text className={className} numberOfLines={numberOfLines} onTextLayout={onTextLayout}>
      {parts.map((part, i) => (part.game ? (
        <Text key={i} className="font-black text-white" accessibilityRole="link" suppressHighlighting
          onPress={() => { tap(); router.push(`/game/${part.game}`); }}>
          {part.text}
        </Text>
      ) : part.text))}
    </Text>
  );
}
