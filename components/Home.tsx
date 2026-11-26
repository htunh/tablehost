'use client';

import React, { useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Clock,
  ImagePlus,
  Search,
  Trash2,
  Users,
  Globe,
  SlidersHorizontal,
} from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';
import {
  PLAYER_COUNTS,
  SUPPORTED_LANGUAGES,
  type PlayerCount,
  type RecentGame,
  type SupportedLanguage,
} from '@/types/game';
import { compressImageFile, type CompressedImage } from '@/lib/image';

interface HomeProps {
  playerCount: PlayerCount;
  language: SupportedLanguage;
  recentGames: RecentGame[];
  errorMessage: string | null;
  onPlayerCountChange: (count: PlayerCount) => void;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onSubmitName: (gameName: string) => void;
  onSubmitPhoto: (image: CompressedImage) => void;
  onOpenRecent: (recent: RecentGame) => void;
  onDeleteRecent: (id: string) => void;
  onClearError: () => void;
  onPhotoError: (message: string) => void;
  onOpenSettings: () => void;
}

const CAFE_QUICK_PICKS = ['Splendor', 'Azul', 'Catan', 'Wingspan'];

function formatRelativeTime(timestamp: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export default function Home({
  playerCount,
  language,
  recentGames,
  errorMessage,
  onPlayerCountChange,
  onLanguageChange,
  onSubmitName,
  onSubmitPhoto,
  onOpenRecent,
  onDeleteRecent,
  onClearError,
  onPhotoError,
  onOpenSettings,
}: HomeProps) {
  const [query, setQuery] = useState('');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    onClearError();
    setIsProcessingPhoto(true);
    try {
      const compressed = await compressImageFile(file);
      onSubmitPhoto(compressed);
    } catch (err) {
      setIsProcessingPhoto(false);
      onPhotoError(
        err instanceof Error
          ? err.message
          : 'Could not read that photo. Please try a JPG or PNG image.'
      );
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    triggerFeedback('tap');
    onClearError();
    onSubmitName(trimmed);
  };

  return (
    <div className="flex flex-col min-h-dvh sm:min-h-[calc(100dvh-2rem)] px-5 pt-6 pb-8">
      {/* Compact Brand Header */}
      <header className="flex items-center justify-between mb-6">
        <span className="font-display text-xl font-bold tracking-tight text-[#F5EFE6] whitespace-nowrap">
          TableHost
        </span>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Table settings"
          className="min-h-[44px] px-3 rounded-xl bg-[#1F1B16] hover:bg-[#27221C] border border-[#332D25] inline-flex items-center gap-1.5 text-xs font-medium text-[#D8CFC2] hover:text-[#F5EFE6] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
        >
          <SlidersHorizontal className="w-4 h-4 text-[#E5A03E]" />
          <span>Settings</span>
        </button>
      </header>

      {/* Main Focal Area */}
      <main className="flex-1 flex flex-col gap-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-[28px] leading-[1.15] font-bold text-[#F5EFE6] tracking-tight">
            Learn any box on the table.
          </h1>
          <p className="text-[15px] leading-relaxed text-[#B0A699]">
            Snap the cover for exact setup counts, a Turn 1 walkthrough, and instant card translations.
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-2xl bg-[#2A1917] border border-[#5C2B25] px-4 py-3.5 text-sm text-[#F8B4AA] flex items-start justify-between gap-3"
          >
            <span className="leading-snug">{errorMessage}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-xs font-semibold text-[#F5EFE6] underline underline-offset-2 shrink-0 min-h-[28px] px-1"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Primary Focal CTA: Scan Game Box */}
        <div className="space-y-2.5">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Take a photo of a board game box"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload a photo of a board game box"
          />

          <button
            type="button"
            disabled={isProcessingPhoto}
            onClick={() => {
              triggerFeedback('tap');
              cameraInputRef.current?.click();
            }}
            className="group relative w-full rounded-2xl bg-[#E5A03E] hover:bg-[#EEAE52] active:scale-[0.985] transition-all duration-150 px-5 py-5 text-left text-[#141210] shadow-[0_12px_32px_-12px_rgba(229,160,62,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5EFE6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141210] disabled:opacity-70"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-13 h-13 rounded-xl bg-[#141210]/12 flex items-center justify-center shrink-0">
                  <Camera className="w-7 h-7 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-xl font-bold leading-tight">
                    {isProcessingPhoto ? 'Preparing photo…' : 'Scan Game Box'}
                  </div>
                  <div className="text-[13px] font-medium text-[#141210]/75 mt-0.5">
                    Works on foreign or missing-rulebook covers
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 shrink-0 opacity-70 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          <button
            type="button"
            disabled={isProcessingPhoto}
            onClick={() => {
              triggerFeedback('tap');
              galleryInputRef.current?.click();
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#1D1A17] hover:bg-[#26221E] border border-[#2E2924] px-4 py-2.5 text-sm font-medium text-[#DDD4C8] flex items-center justify-center gap-2 transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E]"
          >
            <ImagePlus className="w-4 h-4 text-[#E5A03E]" />
            <span>Upload box photo from library</span>
          </button>
        </div>

        {/* Secondary Compact Search Bar */}
        <form onSubmit={handleSearchSubmit} className="relative">
          <div className="flex items-center gap-2 rounded-2xl bg-[#1A1714] border border-[#2E2924] focus-within:border-[#E5A03E]/70 px-3.5 py-1.5 transition-colors">
            <Search className="w-4 h-4 text-[#8C8275] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Or type game name..."
              aria-label="Or type game name"
              className="w-full min-h-[40px] bg-transparent text-[15px] text-[#F5EFE6] placeholder:text-[#7F7568] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!query.trim()}
              className="min-h-[38px] px-4 rounded-xl bg-[#2B2621] hover:bg-[#38312B] disabled:opacity-35 text-sm font-semibold text-[#F5EFE6] transition-colors whitespace-nowrap shrink-0"
            >
              Go
            </button>
          </div>
        </form>

        {/* Table Settings: Player Count + Output Language */}
        <section className="space-y-5 pt-1 border-t border-[#24201C]">
          {/* Player Count */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm font-semibold text-[#E8DFD3]">
                <Users className="w-4 h-4 text-[#E5A03E]" />
                <span>Players at the table</span>
              </label>
              <span className="text-xs text-[#9C9184] tabular-nums">
                Filters exact setup counts
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Player count"
              className="grid grid-cols-5 gap-2"
            >
              {PLAYER_COUNTS.map((count) => {
                const active = playerCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      triggerFeedback('tap');
                      onPlayerCountChange(count);
                    }}
                    className={`min-h-[46px] rounded-xl font-display text-base font-semibold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
                      active
                        ? 'bg-[#E5A03E] text-[#141210] shadow-sm'
                        : 'bg-[#1C1916] text-[#D8CFC2] border border-[#2D2823] hover:bg-[#25211D]'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Output Language */}
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#E8DFD3]">
              <Globe className="w-4 h-4 text-[#E5A03E]" />
              <span>Guide language</span>
            </label>
            <div
              role="radiogroup"
              aria-label="Output language"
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
                      onLanguageChange(lang.value);
                    }}
                    className={`min-h-[44px] rounded-xl px-2.5 text-[13px] font-medium transition-all duration-150 whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
                      active
                        ? 'bg-[#F5EFE6] text-[#141210] font-semibold'
                        : 'bg-[#1C1916] text-[#C9BFB2] border border-[#2D2823] hover:bg-[#25211D]'
                    }`}
                  >
                    {lang.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Recent Games or Quick Cafe Picks */}
        <section className="pt-2 border-t border-[#24201C] space-y-3">
          {recentGames.length > 0 ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F5EFE6] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#E5A03E]" />
                  <span>Recent Games</span>
                </h2>
                <span className="text-xs text-[#8C8275] tabular-nums">
                  {recentGames.length} saved
                </span>
              </div>

              <div className="divide-y divide-[#24201C] rounded-2xl bg-[#1A1714] border border-[#2A2520] overflow-hidden">
                {recentGames.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 pl-4 pr-2 py-2.5 hover:bg-[#221E1A] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        triggerFeedback('tap');
                        onOpenRecent(item);
                      }}
                      className="flex-1 min-w-0 text-left py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] rounded-lg"
                    >
                      <div className="font-display text-[15px] font-semibold text-[#F5EFE6] truncate">
                        {item.gameName}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#9C9184] mt-0.5 tabular-nums">
                        <span>{item.playerCount} players</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.language}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(item.savedAt)}</span>
                      </div>
                    </button>

                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          triggerFeedback('uncheck');
                          onDeleteRecent(item.id);
                        }}
                        aria-label={`Remove ${item.gameName} from recent games`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#7F7568] hover:text-[#F8B4AA] hover:bg-[#2A1917] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerFeedback('tap');
                          onOpenRecent(item);
                        }}
                        aria-label={`Open ${item.gameName}`}
                        className="min-h-[44px] min-w-[36px] flex items-center justify-center text-[#9C9184]"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#B8AEA0]">
                  Popular cafe picks
                </h2>
                <span className="text-xs text-[#7F7568]">Tap to try</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CAFE_QUICK_PICKS.map((title) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => {
                      triggerFeedback('tap');
                      onClearError();
                      onSubmitName(title);
                    }}
                    className="min-h-[46px] rounded-xl bg-[#1A1714] hover:bg-[#24201C] border border-[#2B2621] px-3.5 text-left text-sm font-medium text-[#E5DDD2] flex items-center justify-between transition-colors"
                  >
                    <span className="truncate">{title}</span>
                    <ChevronRight className="w-4 h-4 text-[#8C8275] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
