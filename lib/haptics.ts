'use client';

import type { SoundEffect } from '@/lib/sound';

export type HapticEffect = SoundEffect;

const HAPTICS_STORAGE_KEY = 'tablehost_haptics_enabled_v1';

let cachedEnabled: boolean | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function isVibrationSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  );
}

export function isHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  if (cachedEnabled !== null) return cachedEnabled;
  try {
    const stored = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
    cachedEnabled = stored === null ? true : stored === 'true';
  } catch {
    cachedEnabled = true;
  }
  return cachedEnabled;
}

export function setHapticsEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        HAPTICS_STORAGE_KEY,
        enabled ? 'true' : 'false'
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  notifyListeners();
}

export function toggleHapticsEnabled(): boolean {
  const nextEnabled = !isHapticsEnabled();
  setHapticsEnabled(nextEnabled);
  if (nextEnabled) {
    triggerHaptic('tap');
  }
  return nextEnabled;
}

export function subscribeHaptics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const HAPTIC_PATTERNS: Record<HapticEffect, number | number[]> = {
  tap: 10,
  check: [14, 30, 18],
  uncheck: 8,
  complete: [16, 40, 20, 40, 28],
  timerWarning: [80, 60, 80],
  timerComplete: [200, 100, 200, 100, 350],
  card: 12,
  open: 12,
  close: 8,
};

/**
 * Triggers a subtle haptic pulse via the browser Vibration API when enabled.
 * Safely no-ops on unsupported browsers or when haptics are toggled off.
 */
export function triggerHaptic(effect: HapticEffect): void {
  if (!isHapticsEnabled() || !isVibrationSupported()) return;

  try {
    navigator.vibrate(HAPTIC_PATTERNS[effect]);
  } catch {
    // Vibration is optional; ignore browser restrictions silently
  }
}
