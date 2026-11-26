'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Flag,
  Hash,
  Plus,
  Repeat,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';
import Scorekeeper from '@/components/Scorekeeper';
import type {
  GameGuide,
  HouseRule,
  QuickRules as QuickRulesData,
  ScoreboardState,
} from '@/types/game';

type QuickRulesSubTab = 'rules' | 'scorekeeper';

interface QuickWinSummary {
  objective: string;
  conditions: string[];
  tieOrEndNote: string | null;
}

const ENDGAME_KEYWORDS_RE =
  /\b(tie|tie-?break|tiebreaker|draw|win|wins|winner|victory|end\s?game|endgame|final\s?round|last\s?round)\b/i;

function extractConciseGoal(goal: string): string {
  const cleaned = goal.trim();
  if (!cleaned) return 'Follow the game objective to claim victory.';
  if (cleaned.length <= 160) return cleaned;
  // Split on English, CJK, or Myanmar sentence terminators cleanly
  const match = cleaned.match(/^(.{25,180}?[.!?。။])(?:\s|$)/);
  if (match && match[1]) return match[1].trim();
  return `${cleaned.slice(0, 157).trimEnd()}…`;
}

function buildQuickWinSummary(quickRules: QuickRulesData): QuickWinSummary {
  const objective = extractConciseGoal(quickRules.goal);

  const seen = new Set<string>();
  const conditions: string[] = [];
  for (const item of quickRules.howToWin) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    conditions.push(trimmed);
  }

  const tieOrEndNote =
    quickRules.keyEdgeCases.find((edge) => {
      const trimmed = edge.trim();
      return (
        trimmed.length > 0 &&
        ENDGAME_KEYWORDS_RE.test(trimmed) &&
        !seen.has(trimmed.toLowerCase())
      );
    }) ?? null;

  return {
    objective,
    conditions,
    tieOrEndNote,
  };
}

interface QuickRulesProps {
  guide: GameGuide;
  gameSlug: string;
  houseRules: HouseRule[];
  isSavingHouseRules?: boolean;
  onAddHouseRule: (text: string) => Promise<void> | void;
  onDeleteHouseRule: (ruleId: string) => Promise<void> | void;
  scoreboard: ScoreboardState | null;
  suggestedPlayerNames?: string[];
  isSavingScoreboard?: boolean;
  onUpdateScoreboard: (next: ScoreboardState) => Promise<void> | void;
}

export default function QuickRules({
  guide,
  gameSlug,
  houseRules,
  isSavingHouseRules = false,
  onAddHouseRule,
  onDeleteHouseRule,
  scoreboard,
  suggestedPlayerNames = [],
  isSavingScoreboard = false,
  onUpdateScoreboard,
}: QuickRulesProps) {
  const { quickRules, sources } = guide;
  const [subTab, setSubTab] = useState<QuickRulesSubTab>('rules');
  const [isQuickWinOpen, setIsQuickWinOpen] = useState(false);
  const [isHouseRulesOpen, setIsHouseRulesOpen] = useState(
    houseRules.length > 0
  );
  const [newRuleText, setNewRuleText] = useState('');
  const [ruleError, setRuleError] = useState<string | null>(null);

  const playerBadgeCount = scoreboard?.players.length ?? 0;
  const winSummary = useMemo(
    () => buildQuickWinSummary(quickRules),
    [quickRules]
  );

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
    <div className="space-y-5">
      {/* QuickRules Sub-Tab Bar: Rules & Scoring vs Scorekeeper */}
      <div
        role="tablist"
        aria-label="Quick Rules views"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#1A1714] border border-[#2C2722]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'rules'}
          onClick={() => {
            if (subTab !== 'rules') {
              triggerFeedback('tap');
              setSubTab('rules');
            }
          }}
          className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            subTab === 'rules'
              ? 'bg-[#2B251E] text-[#F5EFE6] border border-[#3E352B]'
              : 'text-[#9C9184] hover:text-[#EAE2D6]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 text-[#E5A03E]" />
          <span>Rules &amp; Notes</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'scorekeeper'}
          onClick={() => {
            if (subTab !== 'scorekeeper') {
              triggerFeedback('tap');
              setSubTab('scorekeeper');
            }
          }}
          className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            subTab === 'scorekeeper'
              ? 'bg-[#2B251E] text-[#F5EFE6] border border-[#3E352B]'
              : 'text-[#9C9184] hover:text-[#EAE2D6]'
          }`}
        >
          <Hash className="w-3.5 h-3.5 text-[#E5A03E]" />
          <span>Scorekeeper</span>
          {playerBadgeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#E5A03E]/20 text-[#E5A03E] text-[10px] font-bold tabular-nums leading-none">
              {playerBadgeCount}
            </span>
          )}
        </button>
      </div>

      {/* Quick Win Check Trigger & Simplified Victory Summary */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setIsQuickWinOpen((prev) => {
              const next = !prev;
              triggerFeedback(next ? 'open' : 'close');
              return next;
            });
          }}
          aria-expanded={isQuickWinOpen}
          aria-controls="quick-win-check-panel"
          className={`w-full min-h-[44px] rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
            isQuickWinOpen
              ? 'bg-[#2C2214] border-[#E5A03E]/60 text-[#F5EFE6]'
              : 'bg-[#1D1914] hover:bg-[#241E17] border-[#382E22] text-[#F5EFE6]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-[#E5A03E] shrink-0" />
            <span className="font-display text-xs font-bold tracking-wide truncate">
              Quick Win Check
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C9B390] shrink-0">
            <span>{isQuickWinOpen ? 'Hide' : 'End-game goals'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#E5A03E] transition-transform duration-200 ${
                isQuickWinOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        <AnimatePresence initial={false}>
          {isQuickWinOpen && (
            <motion.section
              id="quick-win-check-panel"
              aria-label="Simplified victory conditions"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-2xl bg-[#221B12] border border-[#594424] p-4 space-y-3 shadow-[0_10px_28px_rgba(0,0,0,0.4)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E5A03E]">
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span>Victory Summary</span>
                  </div>
                  <p className="text-[14px] font-medium leading-snug text-[#F5EFE6]">
                    {winSummary.objective}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerFeedback('close');
                    setIsQuickWinOpen(false);
                  }}
                  aria-label="Close Quick Win Check"
                  className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[#9C9184] hover:text-[#F5EFE6] hover:bg-[#2F251A] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {winSummary.conditions.length > 0 && (
                <ul className="space-y-2 pt-1 border-t border-[#3B2E1C]">
                  {winSummary.conditions.map((condition, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-[13.5px] leading-snug text-[#E6DED2]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#E5A03E] shrink-0 mt-0.5" />
                      <span>{condition}</span>
                    </li>
                  ))}
                </ul>
              )}

              {winSummary.tieOrEndNote && (
                <div className="rounded-xl bg-[#19140E] border border-[#3A2E1E] px-3 py-2 flex items-start gap-2 text-xs leading-relaxed text-[#D8C7AE]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#E5A03E] shrink-0 mt-0.5" />
                  <span>{winSummary.tieOrEndNote}</span>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      {subTab === 'scorekeeper' ? (
        <Scorekeeper
          gameSlug={gameSlug}
          gameName={guide.gameName}
          playerCount={guide.playerCount}
          scoreboard={scoreboard}
          suggestedPlayerNames={suggestedPlayerNames}
          isSaving={isSavingScoreboard}
          onUpdateScoreboard={onUpdateScoreboard}
        />
      ) : (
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

                <form
                  onSubmit={handleAddSubmit}
                  className="flex items-center gap-2"
                >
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
      )}
    </div>
  );
}
