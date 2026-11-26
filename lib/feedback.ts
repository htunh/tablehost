'use client';

import { playSound, type SoundEffect } from '@/lib/sound';
import { triggerHaptic } from '@/lib/haptics';

export type FeedbackEffect = SoundEffect;

/**
 * Triggers both subtle audio and haptic vibration feedback, each respecting
 * its own independent user preference in Settings.
 */
export function triggerFeedback(effect: FeedbackEffect): void {
  playSound(effect);
  triggerHaptic(effect);
}
