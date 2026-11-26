'use client';

import { useSyncExternalStore } from 'react';
import {
  isHapticsEnabled,
  isVibrationSupported,
  setHapticsEnabled,
  subscribeHaptics,
  toggleHapticsEnabled,
  triggerHaptic,
  type HapticEffect,
} from '@/lib/haptics';

const emptySubscribe = () => () => {};
const getServerEnabledSnapshot = () => true;
const getServerSupportedSnapshot = () => false;

export function useHaptics() {
  const isEnabled = useSyncExternalStore(
    subscribeHaptics,
    isHapticsEnabled,
    getServerEnabledSnapshot
  );

  const isSupported = useSyncExternalStore(
    emptySubscribe,
    isVibrationSupported,
    getServerSupportedSnapshot
  );

  return {
    isEnabled,
    isSupported,
    setEnabled: setHapticsEnabled,
    toggleEnabled: toggleHapticsEnabled,
    vibrate: (effect: HapticEffect) => triggerHaptic(effect),
  };
}
