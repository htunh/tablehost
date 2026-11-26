'use client';

export type SoundEffect =
  | 'tap'
  | 'check'
  | 'uncheck'
  | 'complete'
  | 'timerWarning'
  | 'timerComplete'
  | 'card'
  | 'open'
  | 'close';

const MUTE_STORAGE_KEY = 'tablehost_sound_muted_v1';

let audioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  if (cachedMuted !== null) return cachedMuted;
  try {
    cachedMuted = window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    cachedMuted = false;
  }
  return cachedMuted;
}

export function setSoundMuted(muted: boolean): void {
  cachedMuted = muted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }
  notifyListeners();
}

export function toggleSoundMuted(): boolean {
  const nextMuted = !isSoundMuted();
  setSoundMuted(nextMuted);
  if (!nextMuted) {
    playSound('tap');
  }
  return nextMuted;
}

export function subscribeSoundMute(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Plays a subtle, warm, wooden/tabletop tactile sound synthesized via Web Audio API.
 * Designed to stay quiet and pleasant in a board game cafe without startling nearby tables.
 */
export function playSound(effect: SoundEffect): void {
  if (isSoundMuted()) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (effect) {
      case 'tap': {
        // Warm damped wooden token tap
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(145, now + 0.032);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.075, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.042);
        break;
      }

      case 'check': {
        // Crisp two-tone warm marimba confirm
        const notes = [415, 587.33];
        notes.forEach((freq, i) => {
          const start = now + i * 0.038;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.015, start + 0.055);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(i === 0 ? 0.065 : 0.08, start + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.08);
        });
        break;
      }

      case 'uncheck': {
        // Soft downward muted wood tick
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(310, now);
        osc.frequency.exponentialRampToValueAtTime(195, now + 0.045);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.055, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case 'complete': {
        // Gentle warm tabletop chord arpeggio (C5 - E5 - G5)
        const chord = [523.25, 659.25, 783.99];
        chord.forEach((freq, i) => {
          const start = now + i * 0.05;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(0.065, start + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.17);
        });
        break;
      }

      case 'timerWarning': {
        // Soft cafe double-tap bell warning at 5 seconds remaining
        const pulses = [0, 0.14];
        pulses.forEach((offset, idx) => {
          const start = now + offset;
          const baseFreq = idx === 0 ? 659.25 : 587.33; // E5 -> D5 gentle nudge
          const osc = ctx.createOscillator();
          const harmonic = ctx.createOscillator();
          const gain = ctx.createGain();
          const harmonicGain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq, start);
          harmonic.type = 'sine';
          harmonic.frequency.setValueAtTime(baseFreq * 2, start);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(0.05, start + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

          harmonicGain.gain.setValueAtTime(0.0001, start);
          harmonicGain.gain.linearRampToValueAtTime(0.012, start + 0.006);
          harmonicGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);

          osc.connect(gain);
          harmonic.connect(harmonicGain);
          gain.connect(ctx.destination);
          harmonicGain.connect(ctx.destination);

          osc.start(start);
          harmonic.start(start);
          osc.stop(start + 0.23);
          harmonic.stop(start + 0.13);
        });
        break;
      }

      case 'timerComplete': {
        // Warm cafe-appropriate chime (soft rising bell triad C5 - E5 - G5 - C6)
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          const start = now + i * 0.07;
          const osc = ctx.createOscillator();
          const shimmer = ctx.createOscillator();
          const gain = ctx.createGain();
          const shimmerGain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          shimmer.type = 'sine';
          shimmer.frequency.setValueAtTime(freq * 2, start);

          const peak = i === notes.length - 1 ? 0.065 : 0.052;
          const decay = i === notes.length - 1 ? 0.42 : 0.28;

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(peak, start + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

          shimmerGain.gain.setValueAtTime(0.0001, start);
          shimmerGain.gain.linearRampToValueAtTime(0.01, start + 0.006);
          shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

          osc.connect(gain);
          shimmer.connect(shimmerGain);
          gain.connect(ctx.destination);
          shimmerGain.connect(ctx.destination);

          osc.start(start);
          shimmer.start(start);
          osc.stop(start + decay + 0.02);
          shimmer.stop(start + 0.15);
        });
        break;
      }

      case 'card': {
        // Soft paper card slide + subtle body thump
        const bufferSize = Math.floor(ctx.sampleRate * 0.045);
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }

        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.Q.setValueAtTime(1.2, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(now);

        // Subtle warm low resonance underneath
        const thump = ctx.createOscillator();
        const thumpGain = ctx.createGain();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(210, now);
        thump.frequency.exponentialRampToValueAtTime(120, now + 0.03);
        thumpGain.gain.setValueAtTime(0.035, now);
        thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        thump.connect(thumpGain);
        thumpGain.connect(ctx.destination);
        thump.start(now);
        thump.stop(now + 0.035);
        break;
      }

      case 'open': {
        // Subtle upward pop for slide-up sheets
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(360, now + 0.045);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case 'close': {
        // Subtle downward settle for dismissing sheets
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(200, now + 0.04);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }
    }
  } catch {
    // Audio playback is purely optional; fail silently on restricted devices
  }
}
