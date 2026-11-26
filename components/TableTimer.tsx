'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  ChevronRight,
  MessageCircleQuestion,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';
import type { PlayerCount } from '@/types/game';

type TimerMode = 'countdown' | 'countup';
type OpenTray = 'none' | 'timer' | 'players';

const COUNTDOWN_PRESETS_SEC = [
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '3m', seconds: 180 },
  { label: '5m', seconds: 300 },
  { label: '15m', seconds: 900 },
];

function getInitialPlayerCount(playerCount: PlayerCount): number {
  if (playerCount === '6+') return 6;
  const parsed = Number(playerCount);
  return Number.isFinite(parsed) && parsed >= 2 ? parsed : 4;
}

function buildDefaultPlayers(playerCount: PlayerCount): string[] {
  const count = getInitialPlayerCount(playerCount);
  return Array.from({ length: count }, (_, idx) => `Player ${idx + 1}`);
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

interface FloatingActionBarProps {
  playerCount: PlayerCount;
  onOpenScanner: () => void;
  onOpenRulesChat: () => void;
}

export default function FloatingActionBar({
  playerCount,
  onOpenScanner,
  onOpenRulesChat,
}: FloatingActionBarProps) {
  const [openTray, setOpenTray] = useState<OpenTray>('none');

  // Turn tracker state ("Who's turn?")
  const [players, setPlayers] = useState<string[]>(() =>
    buildDefaultPlayers(playerCount)
  );
  const [currentTurnIndex, setCurrentTurnIndex] = useState<number>(0);

  // Timer state
  const [mode, setMode] = useState<TimerMode>('countdown');
  const [presetSeconds, setPresetSeconds] = useState<number>(120);
  const [displaySeconds, setDisplaySeconds] = useState<number>(120);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);

  // Wall-clock refs so timing stays accurate even if mobile browser throttles timers
  const anchorMsRef = useRef<number>(0);
  const baseSecondsRef = useRef<number>(120);

  useEffect(() => {
    if (!isRunning) return;

    const tick = () => {
      const elapsedSec = (Date.now() - anchorMsRef.current) / 1000;
      if (mode === 'countdown') {
        const remaining = Math.ceil(baseSecondsRef.current - elapsedSec);
        if (remaining <= 0) {
          setDisplaySeconds(0);
          setIsRunning(false);
          setIsFinished(true);
          baseSecondsRef.current = 0;
          triggerFeedback('complete');
        } else {
          setDisplaySeconds(remaining);
        }
      } else {
        const total = Math.floor(baseSecondsRef.current + elapsedSec);
        setDisplaySeconds(total);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [isRunning, mode]);

  const safeTurnIndex =
    players.length > 0 ? currentTurnIndex % players.length : 0;
  const activePlayerName =
    players[safeTurnIndex]?.trim() || `Player ${safeTurnIndex + 1}`;

  const handleCycleTurn = () => {
    if (players.length === 0) return;
    triggerFeedback('card');
    setCurrentTurnIndex((prev) => (prev + 1) % players.length);
  };

  const handleToggleTray = (target: 'timer' | 'players') => {
    const next = openTray === target ? 'none' : target;
    triggerFeedback(next === 'none' ? 'close' : 'open');
    setOpenTray(next);
  };

  const handleRenamePlayer = (index: number, nextName: string) => {
    setPlayers((prev) => prev.map((name, i) => (i === index ? nextName : name)));
  };

  const handleAddPlayer = () => {
    if (players.length >= 10) return;
    triggerFeedback('tap');
    setPlayers((prev) => [...prev, `Player ${prev.length + 1}`]);
  };

  const handleRemovePlayer = (index: number) => {
    if (players.length <= 2) return;
    triggerFeedback('uncheck');
    setPlayers((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setCurrentTurnIndex((curr) =>
        curr >= next.length ? 0 : curr > index ? curr - 1 : curr
      );
      return next;
    });
  };

  const handleSwitchMode = (nextMode: TimerMode) => {
    if (nextMode === mode) return;
    triggerFeedback('tap');
    setIsRunning(false);
    setIsFinished(false);
    setMode(nextMode);
    if (nextMode === 'countdown') {
      baseSecondsRef.current = presetSeconds;
      setDisplaySeconds(presetSeconds);
    } else {
      baseSecondsRef.current = 0;
      setDisplaySeconds(0);
    }
  };

  const handleSelectPreset = (seconds: number) => {
    triggerFeedback('tap');
    setIsRunning(false);
    setIsFinished(false);
    setPresetSeconds(seconds);
    baseSecondsRef.current = seconds;
    setDisplaySeconds(seconds);
  };

  const handleToggleStartPause = () => {
    if (isRunning) {
      const elapsedSec = (Date.now() - anchorMsRef.current) / 1000;
      const snapped =
        mode === 'countdown'
          ? Math.max(0, Math.ceil(baseSecondsRef.current - elapsedSec))
          : Math.floor(baseSecondsRef.current + elapsedSec);
      baseSecondsRef.current = snapped;
      setDisplaySeconds(snapped);
      setIsRunning(false);
      triggerFeedback('uncheck');
      return;
    }

    let startBase = baseSecondsRef.current;
    if (mode === 'countdown' && startBase <= 0) {
      startBase = presetSeconds;
      baseSecondsRef.current = startBase;
      setDisplaySeconds(startBase);
    }
    setIsFinished(false);
    anchorMsRef.current = Date.now();
    setIsRunning(true);
    triggerFeedback('check');
  };

  const handleReset = () => {
    triggerFeedback('uncheck');
    setIsRunning(false);
    setIsFinished(false);
    const resetTo = mode === 'countdown' ? presetSeconds : 0;
    baseSecondsRef.current = resetTo;
    setDisplaySeconds(resetTo);
  };

  const handleNextTurn = () => {
    triggerFeedback('card');
    setIsFinished(false);
    setCurrentTurnIndex((prev) =>
      players.length > 0 ? (prev + 1) % players.length : 0
    );
    const resetTo = mode === 'countdown' ? presetSeconds : 0;
    baseSecondsRef.current = resetTo;
    setDisplaySeconds(resetTo);
    anchorMsRef.current = Date.now();
    setIsRunning(true);
  };

  const formatted = formatDuration(displaySeconds);
  const isLowWarning =
    mode === 'countdown' &&
    isRunning &&
    displaySeconds > 0 &&
    displaySeconds <= 15;

  return (
    <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-40 px-4 pt-3 pb-safe bg-gradient-to-t from-[#141210] via-[#141210]/95 to-transparent pointer-events-none">
      {/* Expandable Trays (Timer OR Edit Player Names) */}
      <AnimatePresence mode="wait">
        {openTray === 'timer' && (
          <motion.div
            key="timer-tray"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="region"
            aria-label="Game and turn timer controls"
            className="pointer-events-auto mb-2.5 rounded-2xl bg-[#1C1916]/98 backdrop-blur-md border border-[#383129] shadow-[0_16px_44px_rgba(0,0,0,0.75)] p-4 space-y-3.5"
          >
            {/* Mode Switch + Close */}
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Timer mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#141210] border border-[#2A2520] flex-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'countdown'}
                  onClick={() => handleSwitchMode('countdown')}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'countdown'
                      ? 'bg-[#E5A03E] text-[#141210]'
                      : 'text-[#A89E90] hover:text-[#F5EFE6]'
                  }`}
                >
                  Turn Countdown
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'countup'}
                  onClick={() => handleSwitchMode('countup')}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'countup'
                      ? 'bg-[#E5A03E] text-[#141210]'
                      : 'text-[#A89E90] hover:text-[#F5EFE6]'
                  }`}
                >
                  Game Stopwatch
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleToggleTray('timer')}
                aria-label="Hide timer controls"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#9C9184] hover:text-[#F5EFE6] hover:bg-[#28231E] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Time Display + Status */}
            <div className="flex items-baseline justify-between gap-3 px-1">
              <div
                className={`font-display text-3xl font-bold tracking-tight tabular-nums ${
                  isFinished
                    ? 'text-[#F8B4AA]'
                    : isLowWarning
                      ? 'text-[#F59E0B]'
                      : isRunning
                        ? 'text-[#E5A03E]'
                        : 'text-[#F5EFE6]'
                }`}
              >
                {formatted}
              </div>
              <span className="text-xs text-[#9C9184] truncate">
                {isFinished
                  ? `${activePlayerName} — time is up`
                  : isRunning
                    ? mode === 'countdown'
                      ? `${activePlayerName}'s turn`
                      : 'Tracking game time'
                    : mode === 'countdown'
                      ? `Up next: ${activePlayerName}`
                      : 'Paused'}
              </span>
            </div>

            {/* Quick Presets (Countdown mode) */}
            {mode === 'countdown' && (
              <div className="grid grid-cols-5 gap-1.5">
                {COUNTDOWN_PRESETS_SEC.map((preset) => {
                  const active = presetSeconds === preset.seconds;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleSelectPreset(preset.seconds)}
                      className={`min-h-[38px] rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-[#F5EFE6] text-[#141210]'
                          : 'bg-[#25211C] text-[#C9BFB2] hover:bg-[#302A24]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Playback Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleStartPause}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] active:scale-[0.985] text-[#141210] font-display text-sm font-bold px-4 inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
              >
                {isRunning ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>{isFinished ? 'Restart' : 'Start'}</span>
                  </>
                )}
              </button>

              {mode === 'countdown' && (
                <button
                  type="button"
                  onClick={handleNextTurn}
                  title="Advance to next player and restart countdown"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#29241E] hover:bg-[#342E27] border border-[#3B342C] text-xs font-semibold text-[#F5EFE6] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.985]"
                >
                  <SkipForward className="w-3.5 h-3.5 text-[#E5A03E]" />
                  <span>Next Turn</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset timer"
                title="Reset timer"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#24201C] hover:bg-[#2F2A24] border border-[#342E27] text-[#C9BFB2] hover:text-[#F5EFE6] flex items-center justify-center transition-colors shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {openTray === 'players' && (
          <motion.div
            key="players-tray"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="region"
            aria-label="Edit player names and turn order"
            className="pointer-events-auto mb-2.5 rounded-2xl bg-[#1C1916]/98 backdrop-blur-md border border-[#383129] shadow-[0_16px_44px_rgba(0,0,0,0.75)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-display text-sm font-bold text-[#F5EFE6]">
                  Turn Order &amp; Names
                </div>
                <div className="text-[11px] text-[#9C9184]">
                  Tap a dot to set who goes now, or edit names
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleTray('players')}
                aria-label="Close player editor"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#9C9184] hover:text-[#F5EFE6] hover:bg-[#28231E] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 pr-0.5">
              {players.map((name, idx) => {
                const isActive = idx === safeTurnIndex;
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerFeedback('tap');
                        setCurrentTurnIndex(idx);
                      }}
                      aria-label={`Set ${name || `Player ${idx + 1}`} as current player`}
                      className={`min-h-[40px] min-w-[36px] rounded-xl flex items-center justify-center border transition-colors shrink-0 ${
                        isActive
                          ? 'bg-[#2C2214] border-[#E5A03E]'
                          : 'bg-[#141210] border-[#2C2722] hover:border-[#423B33]'
                      }`}
                    >
                      <span
                        className={`rounded-full transition-all ${
                          isActive
                            ? 'w-2.5 h-2.5 bg-[#E5A03E]'
                            : 'w-2 h-2 bg-[#574E45]'
                        }`}
                      />
                    </button>

                    <input
                      type="text"
                      value={name}
                      onChange={(e) => handleRenamePlayer(idx, e.target.value)}
                      placeholder={`Player ${idx + 1}`}
                      maxLength={24}
                      aria-label={`Player ${idx + 1} name`}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#141210] border border-[#2E2924] focus:border-[#E5A03E]/70 px-3 text-sm text-[#F5EFE6] placeholder:text-[#73695D] focus:outline-none"
                    />

                    {players.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(idx)}
                        aria-label={`Remove ${name || `Player ${idx + 1}`}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#8C8275] hover:text-[#F8B4AA] hover:bg-[#2A1917] transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleAddPlayer}
                disabled={players.length >= 10}
                className="min-h-[40px] px-3 rounded-xl bg-[#25211C] hover:bg-[#302A24] disabled:opacity-40 border border-[#342E27] text-xs font-semibold text-[#E6DED2] inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#E5A03E]" />
                <span>Add Player</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleTray('players')}
                className="min-h-[40px] px-5 rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210] font-display text-xs font-bold transition-colors"
              >
                Done
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Floating Action Bar Card */}
      <div className="pointer-events-auto rounded-2xl bg-[#1E1B18]/95 backdrop-blur-md border border-[#342E27] shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Compact "Who's turn?" Indicator Strip — cycles on tap */}
        <div className="flex items-center border-b border-[#2B2620] px-1.5 py-1">
          <button
            type="button"
            onClick={handleCycleTurn}
            aria-label={`Current turn: ${activePlayerName}. Tap to advance to next player.`}
            className="flex-1 min-h-[38px] rounded-xl hover:bg-[#26221D] active:bg-[#2D2822] px-2.5 flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-medium text-[#9C9184] whitespace-nowrap shrink-0">
                Who&apos;s turn?
              </span>
              <span className="font-display text-[13px] font-bold text-[#F5EFE6] truncate">
                {activePlayerName}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Small indicator dot for each player */}
              <div
                aria-hidden="true"
                className="flex items-center gap-1"
              >
                {players.map((_, idx) => {
                  const isActive = idx === safeTurnIndex;
                  return (
                    <span
                      key={idx}
                      className={`rounded-full transition-all duration-150 ${
                        isActive
                          ? 'w-3.5 h-1.5 bg-[#E5A03E]'
                          : 'w-1.5 h-1.5 bg-[#4D453C]'
                      }`}
                    />
                  );
                })}
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-[#8C8275]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleToggleTray('players')}
            aria-label="Edit player names"
            aria-expanded={openTray === 'players'}
            title="Edit player names"
            className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
              openTray === 'players'
                ? 'bg-[#2C2214] text-[#E5A03E]'
                : 'text-[#8C8275] hover:text-[#F5EFE6] hover:bg-[#26221D]'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom 3-Action Row */}
        <div className="flex items-center gap-1.5 p-1.5">
          <button
            type="button"
            onClick={() => {
              setOpenTray('none');
              onOpenScanner();
            }}
            className="flex-1 min-h-[46px] rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] active:scale-[0.985] text-[#141210] font-display text-[13px] font-bold px-2.5 inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5EFE6]"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Scan Piece</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenTray('none');
              onOpenRulesChat();
            }}
            className="flex-1 min-h-[46px] rounded-xl bg-[#2A2520] hover:bg-[#352F29] active:scale-[0.985] text-[#F5EFE6] font-display text-[13px] font-bold px-2.5 inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
          >
            <MessageCircleQuestion className="w-4 h-4 text-[#E5A03E] shrink-0" />
            <span>Ask a Rule</span>
          </button>

          <button
            type="button"
            onClick={() => handleToggleTray('timer')}
            aria-label={`Game timer: ${formatted}${isRunning ? ', running' : ''}`}
            aria-expanded={openTray === 'timer'}
            className={`min-h-[46px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 font-display text-[13px] font-bold tabular-nums transition-all whitespace-nowrap shrink-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
              isFinished
                ? 'bg-[#2E1B18] border-[#6E352D] text-[#F8B4AA]'
                : isLowWarning
                  ? 'bg-[#2B2012] border-[#78511A] text-[#F59E0B]'
                  : isRunning || openTray === 'timer'
                    ? 'bg-[#282117] border-[#594424] text-[#E5A03E]'
                    : 'bg-[#24201C] border-[#332D26] text-[#DDD4C8] hover:bg-[#2F2A24]'
            }`}
          >
            <Timer className="w-4 h-4 shrink-0" />
            <span>{isFinished ? 'Done' : formatted}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
