'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  ChevronDown,
  ExternalLink,
  Flag,
  Plus,
  Repeat,
  Trash2,
  Trophy,
} from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';
import type { GameGuide, HouseRule } from '@/types/game';

interface QuickRulesProps {
  guide: GameGuide;
  houseRules: HouseRule[];
  isSavingHouseRules?: boolean;
  onAddHouseRule: (text: string) => Promise<void> | void;
  onDeleteHouseRule: (ruleId: string) => Promise<void> | void;
}

export default function QuickRules({
  guide,
  houseRules,
  isSavingHouseRules = false,
  onAddHouseRule,
  onDeleteHouseRule,
}: QuickRulesProps) {
  const { quickRules, sources } = guide;
  const [isHouseRulesOpen, setIsHouseRulesOpen] = useState(
    houseRules.length > 0
  );
  const [newRuleText, setNewRuleText] = useState('');
  const [ruleError, setRuleError] = useState<string | null>(null);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRuleText.trim();
    if (!trimmed) return;
    if (houseRules.length >= 25) {
      setRuleError('Up to 25 house rules can be saved per game.');
      return;
    }

    setRuleError(null);
    triggerFeedback('check');
    setNewRuleText('');
    try {
      await onAddHouseRule(trimmed);
    } catch {
      setRuleError('Could not sync house rule right now.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Goal */}
      <section className="space-y-2">
        <h2 className="font-display text-base font-bold text-[#F5EFE6] flex items-center gap-2">
          <Flag className="w-4 h-4 text-[#E5A03E]" />
          <span>Goal</span>
        </h2>
        <p className="text-[15px] leading-[1.65] text-[#E6DED2]">
          {quickRules.goal}
        </p>
      </section>

      <hr className="border-[#26221D]" />

      {/* On Your Turn */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#F5EFE6] flex items-center gap-2">
          <Repeat className="w-4 h-4 text-[#E5A03E]" />
          <span>On Your Turn</span>
        </h2>
        <ul className="space-y-2.5">
          {quickRules.onYourTurn.map((bullet, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-[15px] leading-relaxed text-[#DED5C8]"
            >
              <span className="mt-0.5 text-xs font-semibold text-[#E5A03E] tabular-nums shrink-0 w-4">
                {idx + 1}.
              </span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      </section>

      <hr className="border-[#26221D]" />

      {/* Key Edge Cases */}
      <section className="rounded-2xl bg-[#221B12] border border-[#47361E] p-4 space-y-3">
        <h2 className="font-display text-base font-bold text-[#F5D39E] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[#E5A03E]" />
          <span>Key Edge Cases</span>
        </h2>
        <ul className="space-y-2.5">
          {quickRules.keyEdgeCases.map((edge, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-[14px] leading-relaxed text-[#E2D6C3]"
            >
              <span
                className="text-[#E5A03E] font-bold shrink-0"
                aria-hidden="true"
              >
                –
              </span>
              <span>{edge}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* How to Win */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#F5EFE6] flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#E5A03E]" />
          <span>How to Win &amp; Scoring</span>
        </h2>
        <ul className="space-y-2.5">
          {quickRules.howToWin.map((rule, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 text-[15px] leading-relaxed text-[#DED5C8]"
            >
              <span
                className="text-[#E5A03E] font-bold shrink-0"
                aria-hidden="true"
              >
                –
              </span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Collapsible Group House Rules & Table Notes */}
      <section className="rounded-2xl bg-[#1A1714] border border-[#2D2823] overflow-hidden">
        <button
          type="button"
          onClick={() => {
            triggerFeedback('tap');
            setIsHouseRulesOpen((prev) => !prev);
          }}
          aria-expanded={isHouseRulesOpen}
          className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#211D19] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BookMarked className="w-4 h-4 text-[#E5A03E] shrink-0" />
            <div className="min-w-0">
              <span className="font-display text-[15px] font-bold text-[#F5EFE6] block truncate">
                House Rules &amp; Table Notes
              </span>
              <span className="text-[11px] text-[#9C9184] block truncate">
                {houseRules.length > 0
                  ? `${houseRules.length} saved · Active in Ask a Rule`
                  : 'Add custom table rules for Ask a Rule'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {houseRules.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[#2A2218] border border-[#47361E] text-[11px] font-semibold text-[#E5A03E] tabular-nums">
                {houseRules.length}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-[#9C9184] transition-transform duration-200 ${
                isHouseRulesOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {isHouseRulesOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-[#26221D] space-y-3">
            <p className="text-xs text-[#9C9184] leading-relaxed">
              Saved for {guide.gameName}. Ask a Rule automatically respects
              these custom rules when settling table disputes.
            </p>

            {houseRules.length > 0 ? (
              <ul className="space-y-2">
                {houseRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-start justify-between gap-2 rounded-xl bg-[#141210] border border-[#2A2520] pl-3.5 pr-1.5 py-2"
                  >
                    <span className="text-[14px] leading-snug text-[#EAE2D6] py-1.5 break-words min-w-0">
                      {rule.text}
                    </span>
                    <button
                      type="button"
                      disabled={isSavingHouseRules}
                      onClick={() => {
                        triggerFeedback('uncheck');
                        void onDeleteHouseRule(rule.id);
                      }}
                      aria-label={`Delete house rule: ${rule.text}`}
                      className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#7F7568] hover:text-[#F8B4AA] hover:bg-[#2A1917] transition-colors shrink-0 disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl bg-[#141210]/70 border border-dashed border-[#2F2A24] px-3.5 py-3 text-xs text-[#8C8275]">
                No custom rules yet. Add a table twist below.
              </div>
            )}

            {ruleError && (
              <p className="text-xs text-[#F8B4AA]">{ruleError}</p>
            )}

            <form onSubmit={handleAddSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                maxLength={240}
                placeholder="e.g. Friendly robber until 3 points…"
                aria-label="Add a custom house rule"
                className="flex-1 min-h-[44px] rounded-xl bg-[#141210] border border-[#302B25] focus:border-[#E5A03E]/70 px-3 text-[14px] text-[#F5EFE6] placeholder:text-[#7A7064] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newRuleText.trim() || isSavingHouseRules}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] disabled:opacity-35 text-[#141210] text-sm font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Grounded Rulebook Sources */}
      {sources.length > 0 && (
        <section className="pt-4 border-t border-[#26221D] space-y-2">
          <h3 className="text-xs font-semibold text-[#8C8275]">
            Rule references checked
          </h3>
          <div className="flex flex-col gap-1.5">
            {sources.map((src) => (
              <a
                key={src.uri}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-[#B8AEA0] hover:text-[#E5A03E] inline-flex items-center gap-1.5 truncate transition-colors py-1"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{src.title}</span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
