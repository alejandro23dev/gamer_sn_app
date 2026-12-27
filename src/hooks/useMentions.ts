import { useState, type ComponentRef, type RefObject } from 'react';

import type { TextInput } from '@/components/Text';
import type { Player } from '@/lib/types';
import { putMention, writingMention } from '@/lib/userMentions';

/** Al escribir «@» en una caja de texto, a quién de `friends` se puede mencionar (MentionList). `max`: lo que admite la caja */
export function useMentions({ input, text, setText, friends, max }: {
  input: RefObject<ComponentRef<typeof TextInput> | null>;
  text: string;
  setText: (text: string) => void;
  friends: Player[];
  max: number;
}) {
  const [cursor, setCursor] = useState(0);
  const caret = Math.min(cursor, text.length);
  const word = writingMention(text, caret)?.toLowerCase();
  // los que empiezan así, antes que los que solo lo contienen
  const starts = (friend: Player) => Number(friend.alias.toLowerCase().startsWith(word ?? ''));
  const found = word === undefined ? [] : friends
    .filter((f) => f.alias.toLowerCase().includes(word))
    .sort((a, b) => starts(b) - starts(a));

  function pick(friend: Player) {
    const next = putMention(text, caret, friend.alias);
    if (next.text.length > max) return;
    setText(next.text);
    setCursor(next.caret);
    // con texto detrás, el teléfono dejaría el cursor al final
    if (next.caret < next.text.length) setTimeout(() => input.current?.setSelection(next.caret, next.caret), 0);
  }

  return { found, pick, onCaret: setCursor };
}
