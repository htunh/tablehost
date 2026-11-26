'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  Crown,
  History,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';
import type {
  PlayerCount,
  ScoreboardState,
  ScorekeeperColor,
  ScorekeeperPlayer,
} from '@/types/game';

const TOKEN_COLORS: {
  id: ScorekeeperColor;
  label: string;
  swatchClass: string;
  ringClass: string;
}[] = [
  {
    id: 'amber',
    label: 'Amber',
    swatchClass: 'bg-[#E5A03E]',
    ringClass: 'ring-[#E5A03E]/40',
  },
  {
    id: 'terracotta',
    label: 'Terracotta',
    swatchClass: 'bg-[#E07A5F]',
    ringClass: 'ring-[#E07A5F]/40',
  },
  {
    id: 'sage',
    label: 'Sage',
    swatchClass: 'bg-[#6BBF8A]',
    ringClass: 'ring-[#6BBF8A]/40',
  },
  {
    id: 'sky',
    label: 'Sky',
    swatchClass: 'bg-[#6BAED6]',
    ringClass: 'ring-[#6BAED6]/40',
  },
  {
    id: 'plum',
    label: 'Plum',
    swatchClass: 'bg-[#B589D6]',
    ringClass: 'ring-[#B589D6]/40',
  },
  {
    id: 'cream',
    label: 'Cream',
    swatchClass: 'bg-[#EAE2D6]',
    ringClass: 'ring-[#EAE2D6]/40',
  },
];

function getTokenSwatch(color: ScorekeeperColor) {
  return (
    TOKEN_COLORS.find((c) => c.id === color) ?? TOKEN_COLORS[0]
  );
}

function parseNumericPlayerCount(playerCount: PlayerCount): number {
  if (playerCount === '6+') return 6;
  const parsed = Number(playerCount);
  return Number.isFinite(parsed) && parsed >= 2 ? parsed : 4;
}

function createPlayerEntry(
  name: string,
  color: ScorekeeperColor,
  offset = 0
): ScorekeeperPlayer {
  const stamp = Date.now() + offset;
  return {
    id: `p-${stamp}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim().slice(0, 40),
    score: 0,
    color,
  };
}

function buildNextScoreboard(
  current: ScoreboardState | null,
  gameSlug: string,
  gameName: string,
  partial: Partial<ScoreboardState>,
  fallbackPlayers: ScorekeeperPlayer[],
  fallbackRound: number,
  fallbackLowestWins: boolean
): ScoreboardState {
  return {
    id: current?.id ?? gameSlug,
    gameSlug,
    gameName,
    players: partial.players ?? fallbackPlayers,
    round: partial.round ?? fallbackRound,
    lowestWins:
      partial.lowestWins !== undefined ? partial.lowestWins : fallbackLowestWins,
    updatedAtMs: Date.now(),
  };
}

const GENERIC_PLACEHOLDER_RE = /^player\s+\d+$/i;

function filterPlayerSuggestions(
  candidates: string[],
  rawQuery: string,
  excludedNames: Set<string>,
  limit = 6
): string[] {
  const query = rawQuery.trim().toLowerCase();
  const effectiveQuery = GENERIC_PLACEHOLDER_RE.test(query) ? '' : query;

  const prefixMatches: string[] = [];
  const substringMatches: string[] = [];

  for (const candidate of candidates) {
    const clean = candidate.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (excludedNames.has(lower)) continue;

    if (!effectiveQuery) {
      prefixMatches.push(clean);
    } else if (lower === effectiveQuery) {
      continue;
    } else if (lower.startsWith(effectiveQuery)) {
      prefixMatches.push(clean);
    } else if (lower.includes(effectiveQuery)) {
      substringMatches.push(clean);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

interface ScorekeeperProps {
  gameSlug: string;
  gameName: string;
  playerCount: PlayerCount;
  scoreboard: ScoreboardState | null;
  suggestedPlayerNames?: string[];
  isSaving?: boolean;
  onUpdateScoreboard: (next: ScoreboardState) => Promise<void> | void;
}

export default function Scorekeeper({
  gameSlug,
  gameName,
  playerCount,
  scoreboard,
  suggestedPlayerNames = [],
  isSaving = false,
  onUpdateScoreboard,
}: ScorekeeperProps) {
  const [newPlayerName, setNewPlayerName] = useState('');
  const [isAddFocused, setIsAddFocused] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [selectedColor, setSelectedColor] = useState<ScorekeeperColor>('amber');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [customEntryId, setCustomEntryId] = useState<string | null>(null);
  const [customDeltaInput, setCustomDeltaInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const players = useMemo(() => scoreboard?.players ?? [], [scoreboard]);
  const round = scoreboard?.round ?? 1;
  const lowestWins = scoreboard?.lowestWins ?? false;
  const defaultCount = parseNumericPlayerCount(playerCount);

  const activeNameSet = useMemo(() => {
    const set = new Set<string>();
    players.forEach((p) => {
      const clean = p.name.trim().toLowerCase();
      if (clean) set.add(clean);
    });
    return set;
  }, [players]);

  const unusedSuggestedNames = useMemo(
    () =>
      filterPlayerSuggestions(suggestedPlayerNames, '', activeNameSet, 8),
    [suggestedPlayerNames, activeNameSet]
  );

  const addAutocompleteMatches = useMemo(
    () =>
      filterPlayerSuggestions(
        suggestedPlayerNames,
        newPlayerName,
        activeNameSet,
        6
      ),
    [suggestedPlayerNames, newPlayerName, activeNameSet]
  );

  const renameAutocompleteMatches = useMemo(() => {
    if (!editingPlayerId) return [];
    const otherNames = new Set<string>();
    players.forEach((p) => {
      if (p.id !== editingPlayerId) {
        const clean = p.name.trim().toLowerCase();
        if (clean) otherNames.add(clean);
      }
    });
    return filterPlayerSuggestions(suggestedPlayerNames, editingName, otherNames, 5);
  }, [editingPlayerId, editingName, players, suggestedPlayerNames]);

  const commitChange = async (partial: Partial<ScoreboardState>) => {
    setErrorMessage(null);
    const nextState = buildNextScoreboard(
      scoreboard,
      gameSlug,
      gameName,
      partial,
      players,
      round,
      lowestWins
    );
    try {
      await onUpdateScoreboard(nextState);
    } catch {
      setErrorMessage('Could not sync scores to cloud right now.');
    }
  };

  const handleQuickPopulate = () => {
    triggerFeedback('complete');
    const generated: ScorekeeperPlayer[] = Array.from(
      { length: defaultCount },
      (_, idx) =>
        createPlayerEntry(
          `Player ${idx + 1}`,
          TOKEN_COLORS[idx % TOKEN_COLORS.length].id,
          idx
        )
    );
    setSelectedColor(
      TOKEN_COLORS[generated.length % TOKEN_COLORS.length].id
    );
    void commitChange({ players: generated, round: 1 });
  };

  const handleQuickPopulateFromHistory = () => {
    if (suggestedPlayerNames.length === 0) return;
    triggerFeedback('complete');
    const chosenNames = suggestedPlayerNames.slice(0, defaultCount);
    const generated: ScorekeeperPlayer[] = chosenNames.map((name, idx) =>
      createPlayerEntry(
        name,
        TOKEN_COLORS[idx % TOKEN_COLORS.length].id,
        idx
      )
    );
    setSelectedColor(
      TOKEN_COLORS[generated.length % TOKEN_COLORS.length].id
    );
    void commitChange({ players: generated, round: 1 });
  };

  const addNamedPlayer = (rawName: string) => {
    if (players.length >= 12) {
      setErrorMessage('Up to 12 players can be tracked in one game.');
      return;
    }
    const trimmed = rawName.trim().slice(0, 40);
    const resolvedName = trimmed || `Player ${players.length + 1}`;

    triggerFeedback('check');
    const added = createPlayerEntry(resolvedName, selectedColor);
    const nextPlayers = [...players, added];
    setNewPlayerName('');
    setActiveSuggestionIdx(-1);
    setSelectedColor(
      TOKEN_COLORS[nextPlayers.length % TOKEN_COLORS.length].id
    );
    void commitChange({ players: nextPlayers });
  };

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      isAddFocused &&
      activeSuggestionIdx >= 0 &&
      activeSuggestionIdx < addAutocompleteMatches.length
    ) {
      addNamedPlayer(addAutocompleteMatches[activeSuggestionIdx]);
      return;
    }
    addNamedPlayer(newPlayerName);
  };

  const handleAddKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isAddFocused || addAutocompleteMatches.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev < addAutocompleteMatches.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev > 0 ? prev - 1 : addAutocompleteMatches.length - 1
      );
    } else if (e.key === 'Escape') {
      setIsAddFocused(false);
      setActiveSuggestionIdx(-1);
    }
  };

  const handleAdjustScore = (playerId: string, delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    triggerFeedback(delta > 0 ? 'check' : 'uncheck');
    const nextPlayers = players.map((p) =>
      p.id === playerId ? { ...p, score: p.score + delta } : p
    );
    void commitChange({ players: nextPlayers });
  };

  const handleApplyCustomDelta = (playerId: string) => {
    const parsed = Number(customDeltaInput.trim());
    if (!Number.isFinite(parsed) || parsed === 0) {
      setCustomEntryId(null);
      setCustomDeltaInput('');
      return;
    }
    handleAdjustScore(playerId, parsed);
    setCustomEntryId(null);
    setCustomDeltaInput('');
  };

  const handleStartRename = (player: ScorekeeperPlayer) => {
    triggerFeedback('tap');
    setEditingPlayerId(player.id);
    setEditingName(player.name);
  };

  const handleSaveRename = (playerId: string, overrideName?: string) => {
    const trimmed = (overrideName ?? editingName).trim().slice(0, 40);
    setEditingPlayerId(null);
    if (!trimmed) return;
    const nextPlayers = players.map((p) =>
      p.id === playerId ? { ...p, name: trimmed } : p
    );
    triggerFeedback('tap');
    void commitChange({ players: nextPlayers });
  };

  const handleDeletePlayer = (playerId: string) => {
    triggerFeedback('uncheck');
    const nextPlayers = players.filter((p) => p.id !== playerId);
    if (editingPlayerId === playerId) setEditingPlayerId(null);
    if (customEntryId === playerId) setCustomEntryId(null);
    void commitChange({ players: nextPlayers });
  };

  const handleResetScores = () => {
    if (players.length === 0) return;
    triggerFeedback('uncheck');
    const resetPlayers = players.map((p) => ({ ...p, score: 0 }));
    void commitChange({ players: resetPlayers, round: 1 });
  };

  const handleAdjustRound = (delta: number) => {
    const nextRound = Math.max(1, Math.min(999, round + delta));
    if (nextRound === round) return;
    triggerFeedback('tap');
    void commitChange({ round: nextRound });
  };

  const handleToggleLowestWins = () => {
    triggerFeedback('tap');
    void commitChange({ lowestWins: !lowestWins });
  };

  // Determine leader score (only highlight if at least two players differ in score)
  const scores = players.map((p) => p.score);
  const allScoresEqual =
    scores.length > 0 && scores.every((s) => s === scores[0]);
  const leadingScore =
    scores.length > 0 && !allScoresEqual
      ? lowestWins
        ? Math.min(...scores)
        : Math.max(...scores)
      : null;

  return (
    <div className="space-y-4">
      {/* Top Round & Scoring Mode Controls */}
      <div className="rounded-2xl bg-[#1A1714] border border-[#2D2823] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleAdjustRound(-1)}
            disabled={round <= 1}
            aria-label="Previous round"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#24201C] hover:bg-[#2F2A24] disabled:opacity-35 border border-[#322C26] text-[#DDD4C8] flex items-center justify-center transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <div className="px-2.5 text-center min-w-[78px]">
            <div className="text-[10px] uppercase tracking-wider text-[#8C8275] font-semibold">
              Round
            </div>
            <div className="font-display text-base font-bold text-[#F5EFE6] tabular-nums leading-tight">
              {round}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleAdjustRound(1)}
            disabled={round >= 999}
            aria-label="Next round"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[#24201C] hover:bg-[#2F2A24] disabled:opacity-35 border border-[#322C26] text-[#E5A03E] flex items-center justify-center transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleLowestWins}
            aria-pressed={lowestWins}
            title="Toggle high score vs low score wins"
            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              lowestWins
                ? 'bg-[#261E14] border-[#594121] text-[#E5A03E]'
                : 'bg-[#221E1A] border-[#322C26] text-[#C9BFB2] hover:text-[#F5EFE6]'
            }`}
          >
            <ArrowDownUp className="w-3.5 h-3.5" />
            <span>{lowestWins ? 'Lowest wins' : 'Highest wins'}</span>
          </button>

          {players.length > 0 && (
            <button
              type="button"
              onClick={handleResetScores}
              title="Reset all scores to 0"
              aria-label="Reset all scores to 0"
              className="min-h-[38px] px-2.5 rounded-xl bg-[#221E1A] hover:bg-[#2E2822] border border-[#322C26] text-xs font-medium text-[#A89E90] hover:text-[#F5EFE6] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Zero</span>
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-[#2A1917] border border-[#5C2B25] px-3.5 py-2.5 text-xs text-[#F8B4AA]"
        >
          {errorMessage}
        </div>
      )}

      {/* Empty State: Quick Setup */}
      {players.length === 0 ? (
        <div className="rounded-2xl bg-[#1A1714] border border-[#2D2823] p-5 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-[#241E16] border border-[#3F321E] flex items-center justify-center mx-auto">
            <Users className="w-5 h-5 text-[#E5A03E]" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-[#F5EFE6]">
              Track scores for {gameName}
            </h3>
            <p className="text-xs text-[#9C9184] leading-relaxed max-w-xs mx-auto">
              Create your player list below. Scores save automatically as you play.
            </p>
          </div>

          <div className="space-y-2">
            {suggestedPlayerNames.length >= 2 && (
              <button
                type="button"
                onClick={handleQuickPopulateFromHistory}
                className="w-full min-h-[46px] rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] active:scale-[0.985] text-[#141210] font-display text-sm font-bold px-4 inline-flex items-center justify-center gap-2 transition-all"
              >
                <History className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Fill with Recent ({suggestedPlayerNames.slice(0, 3).join(', ')}
                  {suggestedPlayerNames.length > 3 ? '…' : ''})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleQuickPopulate}
              className={`w-full min-h-[44px] rounded-xl font-display text-sm font-bold px-4 inline-flex items-center justify-center gap-2 transition-all active:scale-[0.985] ${
                suggestedPlayerNames.length >= 2
                  ? 'bg-[#24201C] hover:bg-[#2F2A24] border border-[#342E27] text-[#E6DED2]'
                  : 'bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Quick-fill {defaultCount} Players</span>
            </button>
          </div>
        </div>
      ) : (
        /* Active Players List */
        <div className="space-y-3">
          {players.map((player) => {
            const swatch = getTokenSwatch(player.color);
            const isLeader =
              leadingScore !== null && player.score === leadingScore;
            const isEditing = editingPlayerId === player.id;
            const isCustomOpen = customEntryId === player.id;

            return (
              <div
                key={player.id}
                className={`rounded-2xl border p-3.5 space-y-3 transition-colors ${
                  isLeader
                    ? 'bg-[#211B13] border-[#594322]'
                    : 'bg-[#1A1714] border-[#2C2722]'
                }`}
              >
                {/* Row 1: Token Dot, Player Name, Edit/Delete, Score Total */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`w-3.5 h-3.5 rounded-full shrink-0 ring-4 ${swatch.swatchClass} ${swatch.ringClass}`}
                      aria-hidden="true"
                    />

                    {isEditing ? (
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveRename(player.id);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onBlur={() => handleSaveRename(player.id)}
                            maxLength={40}
                            autoFocus
                            aria-label={`Rename ${player.name}`}
                            className="w-full min-h-[36px] rounded-lg bg-[#141210] border border-[#E5A03E]/70 px-2.5 text-sm font-semibold text-[#F5EFE6] focus:outline-none"
                          />
                          <button
                            type="submit"
                            aria-label="Save name"
                            className="min-h-[36px] min-w-[36px] rounded-lg bg-[#E5A03E] text-[#141210] flex items-center justify-center shrink-0"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </form>

                        {renameAutocompleteMatches.length > 0 && (
                          <div
                            role="listbox"
                            aria-label="Suggested player names"
                            className="flex flex-wrap items-center gap-1"
                          >
                            {renameAutocompleteMatches.map((suggested) => (
                              <button
                                key={suggested}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() =>
                                  handleSaveRename(player.id, suggested)
                                }
                                className="px-2 py-1 rounded-md bg-[#25211C] hover:bg-[#312A22] border border-[#3B332A] text-[11px] font-medium text-[#E5A03E] inline-flex items-center gap-1 transition-colors"
                              >
                                <History className="w-2.5 h-2.5 opacity-80" />
                                <span>{suggested}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-display text-base font-bold text-[#F5EFE6] truncate">
                          {player.name}
                        </span>
                        {isLeader && (
                          <Crown
                            className="w-4 h-4 text-[#E5A03E] shrink-0"
                            aria-label="Leading score"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => handleStartRename(player)}
                        aria-label={`Edit ${player.name}'s name`}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#8C8275] hover:text-[#F5EFE6] hover:bg-[#25211C] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeletePlayer(player.id)}
                      aria-label={`Remove ${player.name}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#7F7568] hover:text-[#F8B4AA] hover:bg-[#2A1917] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    <div
                      className={`min-w-[54px] text-right font-display text-2xl font-bold tabular-nums pl-1 ${
                        isLeader ? 'text-[#E5A03E]' : 'text-[#F5EFE6]'
                      }`}
                    >
                      {player.score}
                    </div>
                  </div>
                </div>

                {/* Row 2: Quick Point Adjustments */}
                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAdjustScore(player.id, -5)}
                    aria-label={`Subtract 5 points from ${player.name}`}
                    className="min-h-[42px] rounded-xl bg-[#24201C] hover:bg-[#2E2924] active:scale-[0.97] border border-[#312B25] text-xs font-bold text-[#D8CFC2] tabular-nums transition-all"
                  >
                    -5
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustScore(player.id, -1)}
                    aria-label={`Subtract 1 point from ${player.name}`}
                    className="min-h-[42px] rounded-xl bg-[#24201C] hover:bg-[#2E2924] active:scale-[0.97] border border-[#312B25] text-sm font-bold text-[#F5EFE6] tabular-nums transition-all"
                  >
                    -1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustScore(player.id, 1)}
                    aria-label={`Add 1 point to ${player.name}`}
                    className="min-h-[42px] rounded-xl bg-[#2C2418] hover:bg-[#382E1E] active:scale-[0.97] border border-[#4D3B21] text-sm font-bold text-[#E5A03E] tabular-nums transition-all"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustScore(player.id, 5)}
                    aria-label={`Add 5 points to ${player.name}`}
                    className="min-h-[42px] rounded-xl bg-[#2C2418] hover:bg-[#382E1E] active:scale-[0.97] border border-[#4D3B21] text-xs font-bold text-[#E5A03E] tabular-nums transition-all"
                  >
                    +5
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerFeedback('tap');
                      if (isCustomOpen) {
                        setCustomEntryId(null);
                        setCustomDeltaInput('');
                      } else {
                        setCustomEntryId(player.id);
                        setCustomDeltaInput('');
                      }
                    }}
                    aria-expanded={isCustomOpen}
                    aria-label={`Add custom points for ${player.name}`}
                    className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-all ${
                      isCustomOpen
                        ? 'bg-[#E5A03E] border-[#E5A03E] text-[#141210]'
                        : 'bg-[#221E1A] hover:bg-[#2B2621] border-[#312B25] text-[#C9BFB2]'
                    }`}
                  >
                    ± Pts
                  </button>
                </div>

                {/* Optional Custom Delta Input (for end-of-round bulk scoring) */}
                {isCustomOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleApplyCustomDelta(player.id);
                    }}
                    className="flex items-center gap-2 pt-0.5"
                  >
                    <input
                      type="number"
                      inputMode="numeric"
                      value={customDeltaInput}
                      onChange={(e) => setCustomDeltaInput(e.target.value)}
                      placeholder="Add or subtract (e.g. 12 or -4)"
                      autoFocus
                      aria-label={`Custom points change for ${player.name}`}
                      className="flex-1 min-h-[42px] rounded-xl bg-[#141210] border border-[#383129] focus:border-[#E5A03E]/70 px-3 text-sm text-[#F5EFE6] placeholder:text-[#7A7064] focus:outline-none tabular-nums"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210] font-display text-xs font-bold transition-colors shrink-0"
                    >
                      Apply
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Player Form */}
      <form
        onSubmit={handleAddPlayer}
        className="rounded-2xl bg-[#1A1714] border border-[#2C2722] p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#B8AEA0] flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-[#E5A03E]" />
            <span>Add Player</span>
          </span>
          <span className="text-[11px] text-[#8C8275] tabular-nums">
            {isSaving ? 'Saving…' : `${players.length}/12 players`}
          </span>
        </div>

        {/* Token Color Picker */}
        <div
          role="radiogroup"
          aria-label="Player token color"
          className="flex items-center gap-2"
        >
          {TOKEN_COLORS.map((color) => {
            const active = selectedColor === color.id;
            return (
              <button
                key={color.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={color.label}
                onClick={() => {
                  triggerFeedback('tap');
                  setSelectedColor(color.id);
                }}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform ${
                  color.swatchClass
                } ${
                  active
                    ? 'scale-110 ring-2 ring-[#F5EFE6] ring-offset-2 ring-offset-[#1A1714]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              />
            );
          })}
        </div>

        <div className="relative">
          <div className="flex items-center gap-2">
            <input
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={isAddFocused && addAutocompleteMatches.length > 0}
              aria-controls="scorekeeper-name-suggestions"
              value={newPlayerName}
              onFocus={() => setIsAddFocused(true)}
              onBlur={() => {
                setIsAddFocused(false);
                setActiveSuggestionIdx(-1);
              }}
              onKeyDown={handleAddKeyDown}
              onChange={(e) => {
                setNewPlayerName(e.target.value);
                setActiveSuggestionIdx(-1);
              }}
              maxLength={40}
              placeholder={`Player ${players.length + 1} name…`}
              aria-label="New player name"
              className="flex-1 min-h-[44px] rounded-xl bg-[#141210] border border-[#302B25] focus:border-[#E5A03E]/70 px-3 text-[14px] text-[#F5EFE6] placeholder:text-[#7A7064] focus:outline-none"
            />
            <button
              type="submit"
              disabled={players.length >= 12}
              className="min-h-[44px] px-4 rounded-xl bg-[#2A2520] hover:bg-[#362F28] disabled:opacity-35 border border-[#383129] text-[#F5EFE6] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4 text-[#E5A03E]" />
              <span>Add</span>
            </button>
          </div>

          {/* Live Auto-Suggest Dropdown while typing / focused */}
          {isAddFocused &&
            addAutocompleteMatches.length > 0 &&
            players.length < 12 && (
              <div
                id="scorekeeper-name-suggestions"
                role="listbox"
                aria-label="Past player suggestions"
                className="mt-1.5 rounded-xl bg-[#141210] border border-[#3B332A] overflow-hidden divide-y divide-[#24201C] shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
              >
                <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8C8275] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <History className="w-3 h-3 text-[#E5A03E]" />
                    <span>From past sessions</span>
                  </span>
                  <span>Tap to add</span>
                </div>
                {addAutocompleteMatches.map((suggested, idx) => {
                  const highlighted = idx === activeSuggestionIdx;
                  return (
                    <button
                      key={suggested}
                      type="button"
                      role="option"
                      aria-selected={highlighted}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => addNamedPlayer(suggested)}
                      className={`w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left text-sm transition-colors ${
                        highlighted
                          ? 'bg-[#2C2214] text-[#F5EFE6]'
                          : 'text-[#EAE2D6] hover:bg-[#211D18]'
                      }`}
                    >
                      <span className="font-medium truncate">{suggested}</span>
                      <Plus className="w-3.5 h-3.5 text-[#E5A03E] shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
        </div>

        {/* One-Tap Quick-Add for Frequent Past Players when input is idle */}
        {!isAddFocused &&
          unusedSuggestedNames.length > 0 &&
          players.length < 12 && (
            <div className="space-y-1.5 pt-0.5">
              <div className="text-[11px] text-[#8C8275] flex items-center gap-1.5">
                <History className="w-3 h-3 text-[#E5A03E]" />
                <span>Quick-add past players</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {unusedSuggestedNames.slice(0, 6).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => addNamedPlayer(name)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#231F1A] hover:bg-[#2E2821] active:scale-[0.97] border border-[#362E24] text-xs font-medium text-[#E6DED2] inline-flex items-center gap-1 transition-all"
                  >
                    <Plus className="w-3 h-3 text-[#E5A03E]" />
                    <span>{name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
      </form>
    </div>
  );
}
