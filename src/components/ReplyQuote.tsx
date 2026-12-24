// La cita de un mensaje al que se responde: dentro de la burbuja y encima de la barra de escribir
import { Pressable, View } from 'react-native';

import { DeletedMessage } from './DeletedMessage';
import { Text } from './Text';

export type Quote = {
  /** quién lo escribió ("Tú" o el alias); vacío si ya no se tiene el mensaje */
  name: string;
  content: string;
  deleted: boolean;
  /** `key` del mensaje citado en la lista, para saltar a él */
  key: string | null;
  mine: boolean;
};

export function ReplyQuote({ quote, onPress }: { quote: Quote; onPress?: () => void }) {
  const accent = quote.mine ? '#67e8f9' : '#c4b5fd';
  return (
    <Pressable onPress={onPress} disabled={!onPress || !quote.key} accessibilityRole="button"
      accessibilityLabel={`${quote.name} ${quote.content}`}
      className="mb-1.5 flex-row overflow-hidden rounded-xl bg-black/25">
      <View style={{ width: 4, backgroundColor: accent }} />
      <View className="shrink px-2.5 py-1.5">
        {!!quote.name && <Text className="text-xs font-bold" style={{ color: accent }} numberOfLines={1}>{quote.name}</Text>}
        {quote.deleted ? (
          <DeletedMessage mine={quote.mine} size={12} textClassName="text-sm text-slate-300" />
        ) : (
          <Text className="text-sm text-slate-200" numberOfLines={2}>{quote.content}</Text>
        )}
      </View>
    </Pressable>
  );
}
