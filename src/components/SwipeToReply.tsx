// Desliza un mensaje para responderle: los del otro hacia la derecha, los tuyos hacia la izquierda.
// Al soltar, vuelve a su sitio.
import { Reply } from 'lucide-react-native';
import { useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { tap } from '@/lib/haptics';

/** El icono de responder: aparece y crece a medida que se desliza */
function ReplyIcon({ progress }: { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.5, 1], [0, 0.5, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.4, 1], Extrapolation.CLAMP) }],
  }));
  return (
    <Animated.View style={[{ width: 56, alignItems: 'center', justifyContent: 'center' }, style]}>
      <View className="h-9 w-9 items-center justify-center rounded-full bg-white/15">
        <Reply size={18} color="#fff" />
      </View>
    </Animated.View>
  );
}

export function SwipeToReply({ children, onReply, direction, enabled = true }: {
  children: ReactNode;
  onReply: () => void;
  /** hacia dónde se desliza */
  direction: 'left' | 'right';
  enabled?: boolean;
}) {
  const swipeable = useRef<SwipeableMethods>(null);
  return (
    <Swipeable ref={swipeable} enabled={enabled} friction={2}
      rightThreshold={24} leftThreshold={24} overshootRight={false} overshootLeft={false}
      // las acciones de la derecha se ven al deslizar hacia la izquierda, y al revés
      renderRightActions={direction === 'left' ? (progress) => <ReplyIcon progress={progress} /> : undefined}
      renderLeftActions={direction === 'right' ? (progress) => <ReplyIcon progress={progress} /> : undefined}
      onSwipeableOpen={() => {
        tap();
        onReply();
        swipeable.current?.close(); // el mensaje vuelve a su sitio
      }}>
      {children}
    </Swipeable>
  );
}
