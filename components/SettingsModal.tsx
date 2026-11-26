'use client';

import React from 'react';
import {
  Globe,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useSound } from '@/hooks/use-sound';
import { useHaptics } from '@/hooks/use-haptics';
import { triggerFeedback } from '@/lib/feedback';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/types/game';

interface SettingsModalProps {
  isOpen: boolean;
  language: SupportedLanguage;
  activeGameName?: string;
  onSelectLanguage: (language: SupportedLanguage) => void;
  onClose: () => void;
}

export default function SettingsModal({
  isOpen,
  language,
  activeGameName,
  onSelectLanguage,
  onClose,
}: SettingsModalProps) {
  const { isMuted, toggleMute } = useSound();
  const {
    isEnabled: isHapticsEnabled,
    isSupported: isVibrationSupported,
    toggleEnabled: toggleHaptics,
  } = useHaptics();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[480px] max-h-[88dvh] flex flex-col rounded-t-3xl bg-[#161412] border-t border-x border-[#302B25] shadow-2xl overflow-hidden">
        {/* Grab Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#3A342E]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3 flex items-center justify-between gap-3 border-b border-[#26221D] shrink-0">
          <div>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-bold text-[#F5EFE6]"
            >
              Table Preferences
            </h2>
            <p className="text-xs text-[#9C9184]">
              Language and tactile feedback for your table
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#B0A699] hover:text-[#F5EFE6] hover:bg-[#24201C] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Preferences Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Guide Language Switcher */}
          <section className="space-y-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
                <Globe className="w-4 h-4 text-[#E5A03E]" />
                <span>Guide Language</span>
              </div>
              <p className="text-xs text-[#9C9184] leading-relaxed">
                {activeGameName
                  ? `Tap a language to reload ${activeGameName} without rescanning.`
                  : 'Choose the language used for guides, card translations, and rules answers.'}
              </p>
            </div>

            <div
              role="radiogroup"
              aria-label="Guide language"
              className="grid grid-cols-3 gap-2"
            >
              {SUPPORTED_LANGUAGES.map((lang) => {
                const active = language === lang.value;
                return (
                  <button
                    key={lang.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      triggerFeedback('tap');
                      onSelectLanguage(lang.value);
                    }}
                    className={`min-h-[44px] rounded-xl px-2.5 text-[13px] font-medium transition-all duration-150 whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
                      active
                        ? 'bg-[#E5A03E] text-[#141210] font-semibold shadow-sm'
                        : 'bg-[#1C1916] text-[#D4C9BC] border border-[#2F2A24] hover:bg-[#25211D]'
                    }`}
                  >
                    {lang.nativeLabel}
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-[#26221D]" />

          {/* Tactile Feedback Toggles */}
          <section className="space-y-3">
            {/* Cafe Sound Effects */}
            <button
              type="button"
              role="switch"
              aria-checked={!isMuted}
              onClick={toggleMute}
              className="w-full text-left rounded-2xl bg-[#1C1916] hover:bg-[#231F1B] border border-[#2F2A24] p-4 flex items-center justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#26211B] flex items-center justify-center shrink-0 mt-0.5">
                  {isMuted ? (
                    <VolumeX className="w-5 h-5 text-[#8C8275]" />
                  ) : (
                    <Volume2 className="w-5 h-5 text-[#E5A03E]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#F5EFE6]">
                    Tap Sounds
                  </div>
                  <p className="text-xs text-[#9C9184] leading-relaxed mt-0.5">
                    Soft wooden clicks and chimes for buttons, card flips, and setup checks.
                  </p>
                </div>
              </div>

              <span
                aria-hidden="true"
                className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                  !isMuted ? 'bg-[#E5A03E] justify-end' : 'bg-[#302B25] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#141210] shadow-sm block" />
              </span>
            </button>

            {/* Haptic Vibration */}
            <button
              type="button"
              role="switch"
              aria-checked={isHapticsEnabled}
              onClick={toggleHaptics}
              className="w-full text-left rounded-2xl bg-[#1C1916] hover:bg-[#231F1B] border border-[#2F2A24] p-4 flex items-center justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#26211B] flex items-center justify-center shrink-0 mt-0.5">
                  <Smartphone
                    className={`w-5 h-5 ${
                      isHapticsEnabled ? 'text-[#E5A03E]' : 'text-[#8C8275]'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#F5EFE6]">
                    Haptic Vibration
                  </div>
                  <p className="text-xs text-[#9C9184] leading-relaxed mt-0.5">
                    Gentle vibration pulses on buttons and setup checklist toggles.
                  </p>
                  {!isVibrationSupported && (
                    <p className="text-[11px] text-[#B89B72] mt-1">
                      Your current browser does not expose vibration hardware; preference is saved for supported phones.
                    </p>
                  )}
                </div>
              </div>

              <span
                aria-hidden="true"
                className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 flex items-center ${
                  isHapticsEnabled
                    ? 'bg-[#E5A03E] justify-end'
                    : 'bg-[#302B25] justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#141210] shadow-sm block" />
              </span>
            </button>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="px-5 pt-3 pb-safe border-t border-[#26221D] bg-[#161412] flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => triggerFeedback('check')}
            className="flex-1 min-h-[48px] rounded-xl bg-[#24201C] hover:bg-[#2F2A24] border border-[#342E27] text-sm font-semibold text-[#F5EFE6] transition-colors active:scale-[0.985]"
          >
            Test Tactile Feel
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-6 rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210] font-display text-sm font-bold transition-colors active:scale-[0.985]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
