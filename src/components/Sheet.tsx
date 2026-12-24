// Panel que sube desde abajo, y selector con buscador
import { Check, Search, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from './Text';
import { Field, Pressy } from './ui';
import { flag, type Option } from '@/lib/places';
import { tr } from '@/lib/i18n';
import { useWindow } from '@/lib/windows';

export function Sheet({ visible, onClose, title, children }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  useWindow(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#000000b3' }} behavior="padding">
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr('Cerrar')} />
        <Animated.View entering={SlideInDown.duration(280)} style={{ maxHeight: '85%' }}>
          <View className="shrink rounded-t-[32px] border border-white/10 bg-panel"
            style={{ paddingBottom: insets.bottom + 16 }}>
            <View className="mt-3 h-1.5 w-12 self-center rounded-full bg-white/20" />
            <View className="flex-row items-center gap-3 px-5 pb-3 pt-3">
              <Text className="flex-1 text-xl font-black text-white">{title}</Text>
              <Pressy label={tr('Cerrar')} onPress={onClose} className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <X size={20} color="#fff" />
              </Pressy>
            </View>
            {children}
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function PickerSheet({ visible, title, options, selected, noneLabel, flags, onSelect, onClose }: {
  visible: boolean;
  title: string;
  options: Option[];
  selected: string;
  /** la opción de no elegir nada; sin ella hay que elegir una */
  noneLabel?: string;
  flags?: boolean;
  onSelect: (code: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  // sin tildes para que "peru" encuentre "Perú"
  const plain = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const found = options.filter((o) => plain(o.name).includes(plain(query.trim())));
  const data = noneLabel === undefined ? found : [{ code: '', name: noneLabel }, ...found];
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={close} title={title}>
      <View className="px-5 pb-2">
        <Field icon={Search} placeholder={tr('Buscar')} value={query} onChangeText={setQuery} />
      </View>
      <FlatList showsVerticalScrollIndicator={false}
        style={{ height: 360, flexGrow: 0, flexShrink: 1 }}
        data={data}
        keyExtractor={(o) => o.code || 'none'}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        renderItem={({ item }) => (
          <Pressy label={item.name} onPress={() => { onSelect(item.code); close(); }}>
            <View className={`mx-4 flex-row items-center gap-3 overflow-hidden rounded-2xl px-4 py-3.5 ${item.code === selected ? 'bg-indigo-500/30' : 'bg-transparent'}`}>
              {flags && <Text className="w-8 text-xl">{flag(item.code) || '🌐'}</Text>}
              <Text className="flex-1 text-base text-white">{item.name}</Text>
              {item.code === selected && <Check size={18} color="#22d3ee" />}
            </View>
          </Pressy>
        )}
      />
    </Sheet>
  );
}
