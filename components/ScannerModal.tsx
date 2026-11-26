'use client';

import React, { useRef, useState } from 'react';
import {
  Archive,
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Languages,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { compressImageFile } from '@/lib/image';
import { fetchJsonWithRetry } from '@/lib/api-fetch';
import { triggerFeedback } from '@/lib/feedback';
import type {
  PieceScanResult,
  PlayerCount,
  SupportedLanguage,
} from '@/types/game';

interface ScannerModalProps {
  isOpen: boolean;
  gameName: string;
  playerCount: PlayerCount;
  language: SupportedLanguage;
  onClose: () => void;
}

export default function ScannerModal({
  isOpen,
  gameName,
  playerCount,
  language,
  onClose,
}: ScannerModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [result, setResult] = useState<PieceScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetScan = () => {
    setPreviewUrl(null);
    setResult(null);
    setError(null);
    setRetryStatus(null);
    setIsAnalyzing(false);
  };

  const handleClose = () => {
    onClose();
  };

  const handleCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setResult(null);
    setRetryStatus(null);
    setIsAnalyzing(true);

    try {
      const compressed = await compressImageFile(file, 1280, 0.85);
      setPreviewUrl(compressed.previewUrl);

      const data = await fetchJsonWithRetry<{ result: PieceScanResult }>(
        '/api/scan-piece',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gameName,
            playerCount,
            language,
            imageBase64: compressed.base64,
            mimeType: compressed.mimeType,
          }),
          maxRetries: 3,
          initialDelayMs: 1500,
          maxDelayMs: 9000,
          onRetry: ({ attempt, maxRetries, delayMs }) => {
            const seconds = Math.max(1, Math.round(delayMs / 1000));
            setRetryStatus(
              `High demand — retrying in ${seconds}s (attempt ${attempt + 1} of ${maxRetries + 1})…`
            );
          },
        }
      );

      setResult(data.result);
      triggerFeedback('complete');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to analyze the photo.'
      );
    } finally {
      setIsAnalyzing(false);
      setRetryStatus(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-[480px] max-h-[88dvh] flex flex-col rounded-t-3xl bg-[#161412] border-t border-x border-[#302B25] shadow-2xl overflow-hidden">
        {/* Sheet Drag Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#3A342E]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3 flex items-center justify-between gap-3 border-b border-[#26221D] shrink-0">
          <div className="min-w-0">
            <h2
              id="scanner-modal-title"
              className="font-display text-lg font-bold text-[#F5EFE6] truncate"
            >
              Scan Piece or Card
            </h2>
            <p className="text-xs text-[#9C9184] truncate">
              {gameName} · {language}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close scanner"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#B0A699] hover:text-[#F5EFE6] hover:bg-[#24201C] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleCapture}
          className="hidden"
          aria-label="Snap photo of piece or card"
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          onChange={handleCapture}
          className="hidden"
          aria-label="Upload photo of piece or card"
        />

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {!previewUrl && !isAnalyzing && !result && (
            <div className="space-y-4">
              <p className="text-[15px] leading-relaxed text-[#C9BFB2]">
                Snap any mystery token, tile, or foreign-language card. TableHost
                will identify it, check if it&apos;s from an expansion, and
                translate it.
              </p>

              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="w-full min-h-[56px] rounded-2xl bg-[#E5A03E] hover:bg-[#EEAE52] active:scale-[0.985] text-[#141210] font-display text-base font-bold px-5 flex items-center justify-center gap-2.5 transition-all"
              >
                <Camera className="w-5 h-5" />
                <span>Take Photo of Piece / Card</span>
              </button>

              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                className="w-full min-h-[48px] rounded-2xl bg-[#1E1B18] hover:bg-[#27231F] border border-[#302B25] text-[#E6DED2] text-sm font-semibold px-4 flex items-center justify-center gap-2 transition-colors"
              >
                <ImagePlus className="w-4 h-4 text-[#E5A03E]" />
                <span>Choose Photo from Library</span>
              </button>
            </div>
          )}

          {/* Photo Preview */}
          {previewUrl && (
            <div className="relative rounded-2xl overflow-hidden bg-[#0E0D0C] border border-[#2B2621] max-h-52 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Scanned board game component"
                referrerPolicy="no-referrer"
                className="w-full max-h-52 object-contain"
              />
            </div>
          )}

          {/* Analyzing Spinner */}
          {isAnalyzing && (
            <div className="rounded-2xl bg-[#1C1916] border border-[#2D2823] p-5 flex items-center gap-3.5">
              <Loader2 className="w-5 h-5 text-[#E5A03E] animate-spin shrink-0" />
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-[#F5EFE6]">
                  Inspecting component…
                </div>
                <div className="text-xs text-[#9C9184]">
                  {retryStatus ??
                    `Checking ${gameName} components & translating text`}
                </div>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="rounded-2xl bg-[#2A1917] border border-[#5C2B25] p-4 space-y-3">
              <p className="text-sm text-[#F8B4AA] leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={resetScan}
                className="min-h-[40px] px-4 rounded-xl bg-[#3D221F] hover:bg-[#4B2926] text-xs font-semibold text-[#F5EFE6] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Try another photo</span>
              </button>
            </div>
          )}

          {/* Scan Result */}
          {result && (
            <div className="space-y-4">
              {/* 1. What it is + Expansion / Leave-in-box status */}
              <div className="rounded-2xl bg-[#1D1A17] border border-[#302B25] p-4 space-y-2.5">
                <div className="text-xs font-medium text-[#9C9184]">
                  {result.itemType}
                  {result.isExpansion && result.expansionName
                    ? ` · ${result.expansionName}`
                    : ''}
                </div>
                <h3 className="font-display text-xl font-bold text-[#F5EFE6]">
                  {result.itemName}
                </h3>

                {result.leaveInBox || result.isExpansion ? (
                  <div className="pt-2 border-t border-[#2D2823] flex items-start gap-2.5 text-sm text-[#F5D39E]">
                    <Archive className="w-4 h-4 text-[#E5A03E] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">
                        {result.leaveInBox
                          ? 'Leave in the box'
                          : 'Expansion component'}
                      </span>
                      {result.leaveInBoxReason && (
                        <span className="text-[#D8CBB8]">
                          {' '}
                          — {result.leaveInBoxReason}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-[#2D2823] flex items-center gap-2 text-xs font-semibold text-[#4ADE80]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Base game component — keep on the table</span>
                  </div>
                )}
              </div>

              {/* 2. Translation (if foreign text detected) */}
              {result.translation && (
                <div className="rounded-2xl bg-[#221D16] border border-[#453621] p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E5A03E]">
                    <Languages className="w-4 h-4" />
                    <span>
                      Translation
                      {result.originalLanguage
                        ? ` (${result.originalLanguage} → ${language})`
                        : ''}
                    </span>
                  </div>
                  <p className="text-[15px] leading-relaxed text-[#F5EFE6]">
                    {result.translation}
                  </p>
                </div>
              )}

              {/* 3. How it works (1-sentence explanation) */}
              <div className="space-y-1.5 px-1">
                <div className="text-xs font-semibold text-[#9C9184]">
                  How it works
                </div>
                <p className="text-[16px] leading-[1.6] text-[#F5EFE6] font-medium">
                  {result.howItWorks}
                </p>
              </div>

              {/* Sources */}
              {result.sources.length > 0 && (
                <div className="pt-2 border-t border-[#26221D] space-y-1">
                  {result.sources.slice(0, 2).map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#9C9184] hover:text-[#E5A03E] inline-flex items-center gap-1.5 truncate max-w-full"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Action Footer when result shown */}
        {result && (
          <div className="px-5 pt-3 pb-safe border-t border-[#26221D] bg-[#161412] flex gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="flex-1 min-h-[48px] rounded-xl bg-[#E5A03E] hover:bg-[#EEAE52] text-[#141210] font-display text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Scan Another</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[48px] px-5 rounded-xl bg-[#24201C] hover:bg-[#2F2A24] text-[#F5EFE6] text-sm font-semibold transition-colors"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
