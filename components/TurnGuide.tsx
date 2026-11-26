'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Lightbulb,
  Square,
  Volume2,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, type GameGuide } from '@/types/game';
import { triggerFeedback } from '@/lib/feedback';

interface TurnGuideProps {
  guide: GameGuide;
  onFinishToRules: () => void;
}

const emptySubscribe = () => () => {};
const getSpeechSupportedSnapshot = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;
const getServerSpeechSnapshot = () => false;

function cancelBrowserSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export default function TurnGuide({ guide, onFinishToRules }: TurnGuideProps) {
  const steps = guide.turnOneWalkthrough;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const speechSupported = useSyncExternalStore(
    emptySubscribe,
    getSpeechSupportedSnapshot,
    getServerSpeechSnapshot
  );

  // Clean up speech on unmount
  useEffect(() => {
    return () => {
      cancelBrowserSpeech();
    };
  }, []);

  const stopSpeech = () => {
    cancelBrowserSpeech();
    setIsSpeaking(false);
  };

  const currentStep = steps[currentIndex];
  const totalSteps = steps.length;
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalSteps - 1;

  const goToStep = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= totalSteps || nextIdx === currentIndex) return;
    stopSpeech();
    triggerFeedback('card');
    setDirection(nextIdx > currentIndex ? 1 : -1);
    setCurrentIndex(nextIdx);
  };

  const handleToggleReadAloud = () => {
    if (!speechSupported || !currentStep) return;

    if (isSpeaking) {
      stopSpeech();
      return;
    }

    window.speechSynthesis.cancel();
    const textToRead = [
      `Step ${currentIndex + 1} of ${totalSteps}. ${currentStep.title}.`,
      currentStep.instruction,
      currentStep.example ? `For example: ${currentStep.example}` : '',
      currentStep.tableTip ? currentStep.tableTip : '',
    ]
      .filter(Boolean)
      .join(' ');

    const utterance = new SpeechSynthesisUtterance(textToRead);
    const langMeta = SUPPORTED_LANGUAGES.find(
      (l) => l.value === guide.language
    );
    const locale = langMeta?.speechLocale ?? 'en-US';
    utterance.lang = locale;
    utterance.rate = 0.98;

    const voices = window.speechSynthesis.getVoices();
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) =>
        v.lang.toLowerCase().startsWith(locale.split('-')[0].toLowerCase())
      );
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  if (!currentStep) {
    return (
      <div className="rounded-2xl bg-[#1C1916] border border-[#2F2A24] p-6 text-center text-sm text-[#B0A699]">
        No Turn 1 walkthrough steps were returned for this game.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Step Counter & Read Aloud Control */}
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-semibold text-[#E5A03E] tabular-nums">
            Step {currentIndex + 1} of {totalSteps}
          </div>
          <div className="flex items-center gap-1.5">
            {steps.map((s, idx) => (
              <button
                key={s.stepNumber}
                type="button"
                onClick={() => goToStep(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === currentIndex
                    ? 'w-7 bg-[#E5A03E]'
                    : idx < currentIndex
                      ? 'w-3 bg-[#7D5E30]'
                      : 'w-3 bg-[#322C26]'
                }`}
              />
            ))}
          </div>
        </div>

        {speechSupported && (
          <button
            type="button"
            onClick={handleToggleReadAloud}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
              isSpeaking
                ? 'bg-[#E5A03E] text-[#141210]'
                : 'bg-[#231F1B] hover:bg-[#2E2923] text-[#F5EFE6] border border-[#38322B]'
            }`}
          >
            {isSpeaking ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Audio</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-[#E5A03E]" />
                <span>Read Aloud</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Interactive Turn Card */}
      <div className="overflow-hidden rounded-3xl bg-[#1C1916] border border-[#2F2A24]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentIndex}
            initial={{ opacity: 0, x: direction * 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -20 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="p-6 space-y-5"
          >
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-[#9C9184]">
                Player 1 Walkthrough
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F5EFE6] leading-snug">
                {currentStep.title}
              </h2>
              <p className="text-[16px] leading-[1.65] text-[#E6DED2]">
                {currentStep.instruction}
              </p>
            </div>

            {/* Concrete Table Example */}
            {currentStep.example && (
              <div className="pt-4 border-t border-[#2C2722] space-y-1.5">
                <div className="text-xs font-semibold text-[#E5A03E]">
                  On the table right now
                </div>
                <p className="text-[15px] leading-relaxed text-[#D8CFC2]">
                  {currentStep.example}
                </p>
              </div>
            )}

            {/* Table Tip */}
            {currentStep.tableTip && (
              <div className="pt-4 border-t border-[#2C2722] flex items-start gap-2.5 text-sm text-[#B8AEA0]">
                <Lightbulb className="w-4 h-4 text-[#E5A03E] shrink-0 mt-0.5" />
                <p className="leading-relaxed">{currentStep.tableTip}</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Deck Navigation Controls */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          disabled={isFirst}
          onClick={() => goToStep(currentIndex - 1)}
          className="min-h-[52px] rounded-2xl bg-[#1C1916] hover:bg-[#25211D] disabled:opacity-35 border border-[#2F2A24] px-4 text-sm font-semibold text-[#E6DED2] inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.985]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        {isLast ? (
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onFinishToRules();
            }}
            className="min-h-[52px] rounded-2xl bg-[#E5A03E] hover:bg-[#EEAE52] px-4 font-display text-sm font-bold text-[#141210] inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.985]"
          >
            <BookOpen className="w-4 h-4" />
            <span>Quick Rules</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goToStep(currentIndex + 1)}
            className="min-h-[52px] rounded-2xl bg-[#E5A03E] hover:bg-[#EEAE52] px-4 font-display text-base font-bold text-[#141210] inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.985]"
          >
            <span>Next</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
