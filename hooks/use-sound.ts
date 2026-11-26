'use client';

import { useSyncExternalStore } from 'react';
import {
  isSoundMuted,
  playSound,
  subscribeSoundMute,
  toggleSoundMuted,
  type SoundEffect,
} from '@/lib/sound';

const getServerMutedSnapshot = () => false;

export function useSound() {
  const isMuted = useSyncExternalStore(
    subscribeSoundMute,
    isSoundMuted,
    getServerMutedSnapshot
  );

  return {
    isMuted,
    toggleMute: toggleSoundMuted,
    play: (effect: SoundEffect) => playSound(effect),
  };
}
