'use client';

import React from 'react';
import {
  Archive,
  ArrowRight,
  Check,
  PackageX,
  RotateCcw,
} from 'lucide-react';
import type { GameGuide } from '@/types/game';

interface GameSetupProps {
  guide: GameGuide;
  checkedIds: string[];
  onToggleItem: (id: string) => void;
  onResetChecklist: () => void;
  onContinueToTurnOne: () => void;
}

export default function GameSetup({
  guide,
  checkedIds,
  onToggleItem,
  onResetChecklist,
  onContinueToTurnOne,
}: GameSetupProps) {
  const total = guide.setupChecklist.length;
  const completed = guide.setupChecklist.filter((item) =>
    checkedIds.includes(item.id)
  ).length;
  const progressPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const allDone = total > 0 && completed === total;

  return (
    <div className="space-y-5">
      {/* Progress Header */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-[#C9BFB2] tabular-nums">
            <span className="font-semibold text-[#F5EFE6]">
              {completed} of {total}
            </span>{' '}
            steps ready for {guide.playerCount} players
          </div>

          {completed > 0 && (
            <button
              type="button"
              onClick={onResetChecklist}
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#A89E90] hover:text-[#F5EFE6] hover:bg-[#231F1B] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#24201C] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#E5A03E] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Player Count Special Variant Note */}
      {guide.playerCountNote && (
        <div className="rounded-2xl bg-[#1E1A16] border border-[#342E27] px-4 py-3 text-sm text-[#DDD4C8] leading-relaxed">
          <span className="font-semibold text-[#E5A03E]">
            {guide.playerCount}-player note:{' '}
          </span>
          {guide.playerCountNote}
        </div>
      )}

      {/* Expansion / Mixed Box Heads-Up */}
      {guide.expansionWarning && (
        <div className="rounded-2xl bg-[#251D13] border border-[#4D3A1F] px-4 py-3.5 flex items-start gap-3">
          <PackageX className="w-5 h-5 text-[#E5A03E] shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-sm">
            <div className="font-semibold text-[#F5D39E]">
              Leave expansions in the box
            </div>
            <p className="text-[#D8CBB8] leading-relaxed">
              {guide.expansionWarning}
            </p>
          </div>
        </div>
      )}

      {/* Tap-to-Check Setup List */}
      <div className="space-y-2.5">
        {guide.setupChecklist.map((item, idx) => {
          const isChecked = checkedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              role="checkbox"
              aria-checked={isChecked}
              onClick={() => onToggleItem(item.id)}
              className={`w-full text-left rounded-2xl p-4 border transition-all duration-150 flex items-start gap-3.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
                isChecked
                  ? 'bg-[#171512] border-[#26221D] opacity-65'
                  : 'bg-[#1C1916] border-[#2F2A24] hover:border-[#423B33]'
              }`}
            >
              {/* Tactile Checkbox */}
              <span
                className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                  isChecked
                    ? 'bg-[#4ADE80] border-[#4ADE80] text-[#12100E]'
                    : 'bg-[#141210] border-[#4A433B] text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </span>

              {/* Step Content */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-[15px] leading-snug font-medium ${
                      isChecked
                        ? 'line-through text-[#8E8478]'
                        : 'text-[#F5EFE6]'
                    }`}
                  >
                    <span className="text-[#8E8478] tabular-nums mr-1.5 font-normal">
                      {idx + 1}.
                    </span>
                    {item.step}
                  </span>
                </div>

                {(item.quantityNote || item.leaveInBox) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs pt-0.5">
                    {item.quantityNote && (
                      <span className="font-semibold text-[#E5A03E] tabular-nums">
                        {item.quantityNote}
                      </span>
                    )}
                    {item.quantityNote && item.leaveInBox && (
                      <span className="text-[#6F665B]" aria-hidden="true">
                        ·
                      </span>
                    )}
                    {item.leaveInBox && (
                      <span className="inline-flex items-center gap-1 text-[#E3B878] font-medium">
                        <Archive className="w-3.5 h-3.5" />
                        <span>Leave in box</span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Next Stage CTA */}
      <div className="pt-2">
        <button
          type="button"
          onClick={onContinueToTurnOne}
          className={`w-full min-h-[52px] rounded-2xl px-5 font-display text-base font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5EFE6] ${
            allDone
              ? 'bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210]'
              : 'bg-[#25211C] hover:bg-[#2F2A24] text-[#F5EFE6] border border-[#38322B]'
          }`}
        >
          <span>
            {allDone ? 'Board is set — Start Turn 1' : 'Next: Turn 1 Walkthrough'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
