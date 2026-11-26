'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Loader2,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Users,
  Zap,
} from 'lucide-react';
import { triggerFeedback } from '@/lib/feedback';
import { useFirebase } from '@/components/FirebaseProvider';
import Home from '@/components/Home';
import GameSetup from '@/components/GameSetup';
import TurnGuide from '@/components/TurnGuide';
import QuickRules from '@/components/QuickRules';
import ScannerModal from '@/components/ScannerModal';
import RulesChat from '@/components/RulesChat';
import SettingsModal from '@/components/SettingsModal';
import FloatingActionBar from '@/components/TableTimer';
import {
  PLAYER_COUNTS,
  type ChatMessage,
  type GameGuide,
  type HouseRule,
  type PlayerCount,
  type RecentGame,
  type ScoreboardState,
  type SupportedLanguage,
} from '@/types/game';
import {
  loadLocalHouseRules,
  loadLocalScoreboard,
  loadRecentGames,
  removeRecentGame,
  saveLocalHouseRules,
  saveLocalScoreboard,
  saveRecentGame,
  updateRecentGameChecklist,
} from '@/lib/storage';
import {
  deleteUserRecentGame,
  getCachedGameGuide,
  saveCachedGameGuide,
  saveHouseRules,
  saveScoreboard,
  subscribeHistoricalPlayerNames,
  subscribeHouseRules,
  subscribeScoreboard,
  subscribeUserRecentGames,
  updateUserRecentChecklist,
  upsertUserRecentGame,
} from '@/lib/firestore-service';
import {
  buildGuideCacheKey,
  buildTableShareUrl,
  normalizeGameSlug,
  parseLanguageParam,
  parsePlayerCountParam,
  slugToDisplayName,
} from '@/lib/game-slug';
import { fetchJsonWithRetry } from '@/lib/api-fetch';
import type { CompressedImage } from '@/lib/image';

type ActiveTab = 'setup' | 'turn1' | 'rules';

interface DeepLinkParams {
  gameSlug: string;
  playerCount: PlayerCount;
  language: SupportedLanguage;
  cacheKey: string;
}

function parseDeepLinkFromLocation(): DeepLinkParams | null {
  if (typeof window === 'undefined') return null;
  const search = new URLSearchParams(window.location.search);
  const rawGame = search.get('game')?.trim();
  if (!rawGame) return null;

  const gameSlug = normalizeGameSlug(rawGame);
  const playerCount = parsePlayerCountParam(search.get('players')) ?? '4';
  const language = parseLanguageParam(search.get('lang')) ?? 'English';
  const cacheKey = buildGuideCacheKey(gameSlug, playerCount, language);
  return { gameSlug, playerCount, language, cacheKey };
}

function syncBrowserUrl(guide: GameGuide | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!guide) {
      if (window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      return;
    }
    const shareUrl = buildTableShareUrl(guide);
    const parsed = new URL(shareUrl);
    const nextRelative = `${parsed.pathname}${parsed.search}`;
    const currentRelative = `${window.location.pathname}${window.location.search}`;
    if (nextRelative !== currentRelative) {
      window.history.replaceState({}, '', nextRelative);
    }
  } catch {
    // Ignore history API errors inside restricted iframes
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function mergeRecentGames(
  localRecents: RecentGame[],
  cloudRecents: RecentGame[]
): RecentGame[] {
  const byId = new Map<string, RecentGame>();

  for (const item of localRecents) {
    byId.set(item.id, item);
  }

  for (const cloud of cloudRecents) {
    const existing = byId.get(cloud.id);
    if (existing) {
      byId.set(cloud.id, {
        ...existing,
        ...cloud,
        // Preserve full local guide object if already cached locally
        guide: existing.guide,
        savedAt: Math.max(existing.savedAt, cloud.savedAt),
        checkedSetupIds:
          cloud.savedAt >= existing.savedAt
            ? cloud.checkedSetupIds
            : existing.checkedSetupIds,
      });
    } else {
      byId.set(cloud.id, cloud);
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, 12);
}

export default function TableHostApp() {
  const { uid, authReady, isFirebaseReady } = useFirebase();

  const [playerCount, setPlayerCount] = useState<PlayerCount>('4');
  const [language, setLanguage] = useState<SupportedLanguage>('English');
  const [localRecents, setLocalRecents] = useState<RecentGame[]>([]);
  const [cloudRecents, setCloudRecents] = useState<RecentGame[]>([]);

  const [activeGuide, setActiveGuide] = useState<GameGuide | null>(null);
  const [checkedSetupIds, setCheckedSetupIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('setup');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [houseRules, setHouseRules] = useState<HouseRule[]>([]);
  const [isSavingHouseRules, setIsSavingHouseRules] = useState(false);

  const [scoreboard, setScoreboard] = useState<ScoreboardState | null>(null);
  const [suggestedPlayerNames, setSuggestedPlayerNames] = useState<string[]>(
    []
  );
  const [isSavingScoreboard, setIsSavingScoreboard] = useState(false);

  const [isLoadingGuide, setIsLoadingGuide] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [loadingPreviewUrl, setLoadingPreviewUrl] = useState<string | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isRulesChatOpen, setIsRulesChatOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showPlayerSwitcher, setShowPlayerSwitcher] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const deepLinkTriggeredRef = useRef(false);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const recentGames = useMemo(
    () => mergeRecentGames(localRecents, cloudRecents),
    [localRecents, cloudRecents]
  );

  const activeGameSlug = useMemo(() => {
    if (!activeGuide) return null;
    return activeGuide.gameSlug
      ? normalizeGameSlug(activeGuide.gameSlug)
      : normalizeGameSlug(activeGuide.gameName);
  }, [activeGuide]);

  // Initial localStorage load + immediate deep-link loading indicator
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setLocalRecents(loadRecentGames());
      const deepLink = parseDeepLinkFromLocation();
      if (deepLink && !deepLinkTriggeredRef.current) {
        setPlayerCount(deepLink.playerCount);
        setLanguage(deepLink.language);
        setIsLoadingGuide(true);
        setLoadingLabel(
          `Opening ${slugToDisplayName(deepLink.gameSlug)} (${deepLink.playerCount}p · ${deepLink.language})…`
        );
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Cleanup share button timer
  useEffect(() => {
    return () => {
      if (shareTimerRef.current) {
        clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  // Sync user's Recent Games from Firestore once anonymous auth is ready
  useEffect(() => {
    if (!isFirebaseReady || !uid) return;
    const unsubscribe = subscribeUserRecentGames(
      uid,
      (items) => {
        setCloudRecents(items);
      },
      () => {
        // Keep local recents working seamlessly if Firestore listener fails
      }
    );
    return () => unsubscribe();
  }, [isFirebaseReady, uid]);

  // Sync common player names from previous Firestore-synced scoreboard sessions
  useEffect(() => {
    if (!isFirebaseReady || !uid) return;
    const unsubscribe = subscribeHistoricalPlayerNames(
      uid,
      (names) => {
        setSuggestedPlayerNames(names);
      },
      () => {
        // Auto-suggest degrades gracefully if offline or unavailable
      }
    );
    return () => unsubscribe();
  }, [isFirebaseReady, uid]);

  // Real-time House Rules subscription for the active game slug
  useEffect(() => {
    if (!activeGameSlug) {
      const id = window.requestAnimationFrame(() => {
        setHouseRules([]);
      });
      return () => window.cancelAnimationFrame(id);
    }

    const frameId = window.requestAnimationFrame(() => {
      setHouseRules(loadLocalHouseRules(activeGameSlug));
    });

    if (!isFirebaseReady) {
      return () => window.cancelAnimationFrame(frameId);
    }

    const unsubscribe = subscribeHouseRules(
      activeGameSlug,
      (rules) => {
        setHouseRules(rules);
        saveLocalHouseRules(activeGameSlug, rules);
      },
      () => {
        // Fallback to local house rules silently
      }
    );

    return () => {
      window.cancelAnimationFrame(frameId);
      unsubscribe();
    };
  }, [activeGameSlug, isFirebaseReady]);

  // Real-time Scoreboard subscription for the active game slug
  const activeGameName = activeGuide?.gameName ?? '';
  useEffect(() => {
    if (!activeGameSlug) {
      const id = window.requestAnimationFrame(() => {
        setScoreboard(null);
      });
      return () => window.cancelAnimationFrame(id);
    }

    const frameId = window.requestAnimationFrame(() => {
      setScoreboard(loadLocalScoreboard(activeGameSlug));
    });

    if (!isFirebaseReady || !uid) {
      return () => window.cancelAnimationFrame(frameId);
    }

    const unsubscribe = subscribeScoreboard(
      uid,
      activeGameSlug,
      activeGameName,
      (cloudScoreboard) => {
        if (cloudScoreboard) {
          setScoreboard(cloudScoreboard);
          saveLocalScoreboard(activeGameSlug, cloudScoreboard);
        }
      },
      () => {
        // Fallback to local scoreboard silently
      }
    );

    return () => {
      window.cancelAnimationFrame(frameId);
      unsubscribe();
    };
  }, [activeGameSlug, activeGameName, isFirebaseReady, uid]);

  const openGuideInState = useCallback(
    (
      guide: GameGuide,
      nextPlayers: PlayerCount,
      nextLanguage: SupportedLanguage,
      options?: {
        initialCheckedIds?: string[];
        resetChecklist?: boolean;
        preserveTab?: boolean;
      }
    ) => {
      const gameSlug = guide.gameSlug
        ? normalizeGameSlug(guide.gameSlug)
        : normalizeGameSlug(guide.gameName);
      const canonicalId = buildGuideCacheKey(
        gameSlug,
        nextPlayers,
        nextLanguage
      );
      const normalizedGuide: GameGuide = {
        ...guide,
        id: canonicalId,
        gameSlug,
      };

      const existingRecent = recentGames.find((r) => r.id === canonicalId);
      const resolvedCheckedIds = options?.resetChecklist
        ? []
        : (options?.initialCheckedIds ?? existingRecent?.checkedSetupIds ?? []);

      const updatedLocal = saveRecentGame(normalizedGuide, resolvedCheckedIds);
      setLocalRecents(updatedLocal);
      setActiveGuide(normalizedGuide);
      setCheckedSetupIds(resolvedCheckedIds);
      setChatMessages([]);
      if (!options?.preserveTab) {
        setActiveTab('setup');
      }
      setPlayerCount(nextPlayers);
      setLanguage(nextLanguage);
      syncBrowserUrl(normalizedGuide);

      // Sync recent game entry to Firestore in background
      if (isFirebaseReady && uid) {
        void upsertUserRecentGame(uid, normalizedGuide, resolvedCheckedIds).catch(
          () => {
            // Non-blocking background sync
          }
        );
      }
    },
    [isFirebaseReady, recentGames, uid]
  );

  const requestGuide = useCallback(
    async (params: {
      gameName?: string;
      image?: CompressedImage;
      targetPlayers?: PlayerCount;
      targetLanguage?: SupportedLanguage;
      forceRefresh?: boolean;
      explicitCacheKey?: string;
      initialCheckedIds?: string[];
      preserveTab?: boolean;
    }) => {
      const nextPlayers = params.targetPlayers ?? playerCount;
      const nextLanguage = params.targetLanguage ?? language;
      const forceRefresh = Boolean(params.forceRefresh);

      setErrorMessage(null);
      setShowPlayerSwitcher(false);
      setIsLoadingGuide(true);
      setLoadingPreviewUrl(params.image?.previewUrl ?? null);

      try {
        let resolvedSearchName = params.gameName?.trim();

        // 1. If scanning/uploading a box photo and NOT forcing refresh, identify the box first
        //    so we can check Firestore cache BEFORE generating a full guide.
        if (params.image && !forceRefresh) {
          setLoadingLabel('Identifying game box…');
          const identified = await fetchJsonWithRetry<{ gameName: string }>(
            '/api/identify-box',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                imageBase64: params.image.base64,
                mimeType: params.image.mimeType,
              }),
              maxRetries: 2,
              initialDelayMs: 700,
            }
          );
          if (identified?.gameName?.trim()) {
            resolvedSearchName = identified.gameName.trim();
          }
        }

        // 2. FIRESTORE-FIRST CACHE CHECK
        const lookupKey =
          params.explicitCacheKey ??
          (resolvedSearchName
            ? buildGuideCacheKey(resolvedSearchName, nextPlayers, nextLanguage)
            : null);

        if (!forceRefresh && lookupKey && isFirebaseReady) {
          setLoadingLabel(
            `Checking instant cache for ${resolvedSearchName ?? 'game'}…`
          );
          try {
            const cached = await getCachedGameGuide(lookupKey);
            if (cached) {
              openGuideInState(
                { ...cached, loadedFromCache: true },
                nextPlayers,
                nextLanguage,
                {
                  initialCheckedIds: params.initialCheckedIds,
                  preserveTab: params.preserveTab,
                }
              );
              triggerFeedback('complete');
              return;
            }
          } catch {
            // If cache lookup fails, gracefully fall through to Gemini generation
          }
        }

        // 3. CACHE MISS OR FORCE REFRESH -> Generate via Gemini
        setLoadingLabel(
          forceRefresh
            ? `Refreshing ${nextPlayers}-player guide for ${resolvedSearchName ?? 'game'}…`
            : params.image && !resolvedSearchName
              ? `Identifying box & checking ${nextPlayers}-player setup…`
              : `Checking official ${nextPlayers}-player rules for ${resolvedSearchName}…`
        );

        const data = await fetchJsonWithRetry<{ guide: GameGuide }>(
          '/api/guide',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              gameName: resolvedSearchName,
              imageBase64: params.image?.base64,
              mimeType: params.image?.mimeType,
              playerCount: nextPlayers,
              language: nextLanguage,
            }),
            maxRetries: 3,
            initialDelayMs: 900,
            onRetry: ({ attempt, maxRetries, status }) => {
              setLoadingLabel(
                status === 503
                  ? `High demand on Gemini — retrying (${attempt}/${maxRetries})…`
                  : `Connection hiccup — retrying (${attempt}/${maxRetries})…`
              );
            },
          }
        );

        const guide = data?.guide;
        if (
          !guide ||
          typeof guide.gameName !== 'string' ||
          !guide.gameName.trim()
        ) {
          throw new Error(
            'Could not load a valid guide for that game. Please try again.'
          );
        }

        // 4. Save generated guide to Firestore cache
        let finalizedGuide: GameGuide = {
          ...guide,
          gameSlug: guide.gameSlug || normalizeGameSlug(guide.gameName),
          id: buildGuideCacheKey(guide.gameName, nextPlayers, nextLanguage),
          loadedFromCache: false,
        };

        if (isFirebaseReady && uid) {
          try {
            finalizedGuide = await saveCachedGameGuide(finalizedGuide, uid, {
              forceOverwrite: forceRefresh,
              aliasQueryName: resolvedSearchName,
            });
          } catch {
            // Non-blocking: still show freshly generated guide even if cache write fails
          }
        }

        openGuideInState(finalizedGuide, nextPlayers, nextLanguage, {
          initialCheckedIds: params.initialCheckedIds,
          resetChecklist: forceRefresh,
          preserveTab: params.preserveTab,
        });
        triggerFeedback('complete');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Something went wrong.'
        );
      } finally {
        setIsLoadingGuide(false);
        setLoadingPreviewUrl(null);
      }
    },
    [isFirebaseReady, language, openGuideInState, playerCount, uid]
  );

  // Auto-open shared deep link (`?game=taco-vs-burrito&players=4&lang=en`) once auth is ready
  useEffect(() => {
    if (!authReady || deepLinkTriggeredRef.current) return;
    const deepLink = parseDeepLinkFromLocation();
    if (!deepLink) return;

    deepLinkTriggeredRef.current = true;
    const frameId = window.requestAnimationFrame(() => {
      void requestGuide({
        gameName: slugToDisplayName(deepLink.gameSlug),
        explicitCacheKey: deepLink.cacheKey,
        targetPlayers: deepLink.playerCount,
        targetLanguage: deepLink.language,
      });
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [authReady, requestGuide]);

  const handleOpenRecent = (recent: RecentGame) => {
    if (!recent?.gameName) return;
    setErrorMessage(null);

    if (recent.guide?.gameName) {
      openGuideInState(
        { ...recent.guide, loadedFromCache: true },
        recent.playerCount,
        recent.language,
        { initialCheckedIds: recent.checkedSetupIds ?? [] }
      );
      return;
    }

    // Reopen instantly from Firestore cache when loaded from cloud Recents
    void requestGuide({
      gameName: recent.gameName,
      explicitCacheKey: recent.id,
      targetPlayers: recent.playerCount,
      targetLanguage: recent.language,
      initialCheckedIds: recent.checkedSetupIds ?? [],
    });
  };

  const handleDeleteRecent = (id: string) => {
    setLocalRecents(removeRecentGame(id));
    setCloudRecents((prev) => prev.filter((item) => item.id !== id));
    if (isFirebaseReady && uid) {
      void deleteUserRecentGame(uid, id).catch(() => {
        // Non-blocking cleanup
      });
    }
  };

  const handleToggleSetupItem = (itemId: string) => {
    if (!activeGuide) return;
    const isCurrentlyChecked = checkedSetupIds.includes(itemId);
    const next = isCurrentlyChecked
      ? checkedSetupIds.filter((id) => id !== itemId)
      : [...checkedSetupIds, itemId];

    const totalSteps = activeGuide.setupChecklist.length;
    const completedCount = activeGuide.setupChecklist.filter((item) =>
      next.includes(item.id)
    ).length;

    if (isCurrentlyChecked) {
      triggerFeedback('uncheck');
    } else if (totalSteps > 0 && completedCount === totalSteps) {
      triggerFeedback('complete');
    } else {
      triggerFeedback('check');
    }

    setCheckedSetupIds(next);
    updateRecentGameChecklist(activeGuide.id, next);
    setLocalRecents(loadRecentGames());

    if (isFirebaseReady && uid) {
      void updateUserRecentChecklist(uid, activeGuide.id, next).catch(() => {
        // Non-blocking sync
      });
    }
  };

  const handleResetChecklist = () => {
    if (!activeGuide) return;
    triggerFeedback('uncheck');
    setCheckedSetupIds([]);
    updateRecentGameChecklist(activeGuide.id, []);
    setLocalRecents(loadRecentGames());

    if (isFirebaseReady && uid) {
      void updateUserRecentChecklist(uid, activeGuide.id, []).catch(() => {
        // Non-blocking sync
      });
    }
  };

  const handleAddHouseRule = async (text: string) => {
    if (!activeGuide || !activeGameSlug) return;
    const trimmed = text.trim().slice(0, 240);
    if (!trimmed) return;

    const newRule: HouseRule = {
      id: `hr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      authorUid: uid ?? 'local',
      createdAtMs: Date.now(),
    };
    const nextRules = [...houseRules, newRule].slice(0, 25);

    setHouseRules(nextRules);
    saveLocalHouseRules(activeGameSlug, nextRules);

    if (isFirebaseReady && uid) {
      setIsSavingHouseRules(true);
      try {
        await saveHouseRules(
          activeGameSlug,
          activeGuide.gameName,
          nextRules,
          uid
        );
      } finally {
        setIsSavingHouseRules(false);
      }
    }
  };

  const handleDeleteHouseRule = async (ruleId: string) => {
    if (!activeGuide || !activeGameSlug) return;
    const nextRules = houseRules.filter((r) => r.id !== ruleId);

    setHouseRules(nextRules);
    saveLocalHouseRules(activeGameSlug, nextRules);

    if (isFirebaseReady && uid) {
      setIsSavingHouseRules(true);
      try {
        await saveHouseRules(
          activeGameSlug,
          activeGuide.gameName,
          nextRules,
          uid
        );
      } finally {
        setIsSavingHouseRules(false);
      }
    }
  };

  const handleUpdateScoreboard = async (nextScoreboard: ScoreboardState) => {
    if (!activeGameSlug) return;
    setScoreboard(nextScoreboard);
    saveLocalScoreboard(activeGameSlug, nextScoreboard);

    if (isFirebaseReady && uid) {
      setIsSavingScoreboard(true);
      try {
        await saveScoreboard(uid, nextScoreboard);
      } finally {
        setIsSavingScoreboard(false);
      }
    }
  };

  const handleShareToTable = async () => {
    if (!activeGuide) return;
    const shareUrl = buildTableShareUrl(activeGuide);
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      triggerFeedback('complete');
      setShareCopied(true);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      shareTimerRef.current = setTimeout(() => {
        setShareCopied(false);
      }, 2400);
    }
  };

  const handleRefreshGuide = () => {
    if (!activeGuide) return;
    triggerFeedback('tap');
    void requestGuide({
      gameName: activeGuide.gameName,
      targetPlayers: activeGuide.playerCount,
      targetLanguage: activeGuide.language,
      forceRefresh: true,
      preserveTab: true,
    });
  };

  const handleBackHome = () => {
    triggerFeedback('tap');
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setActiveGuide(null);
    setIsScannerOpen(false);
    setIsRulesChatOpen(false);
    setShowPlayerSwitcher(false);
    setShareCopied(false);
    syncBrowserUrl(null);
  };

  const handleSwitchPlayersInGuide = (nextCount: PlayerCount) => {
    triggerFeedback('tap');
    if (!activeGuide || nextCount === activeGuide.playerCount) {
      setShowPlayerSwitcher(false);
      return;
    }
    void requestGuide({
      gameName: activeGuide.gameName,
      targetPlayers: nextCount,
      targetLanguage: activeGuide.language,
    });
  };

  const handleSelectLanguageInSettings = (nextLanguage: SupportedLanguage) => {
    setIsSettingsOpen(false);
    setLanguage(nextLanguage);

    if (!activeGuide || nextLanguage === activeGuide.language) {
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    // Reopen instantly if we already saved this exact game + player count + language locally
    const targetKey = buildGuideCacheKey(
      activeGuide.gameName,
      activeGuide.playerCount,
      nextLanguage
    );
    const cachedMatch = recentGames.find((item) => item.id === targetKey);

    if (cachedMatch?.guide) {
      handleOpenRecent(cachedMatch);
      return;
    }

    // Otherwise check Firestore cache first, falling back to Gemini
    void requestGuide({
      gameName: activeGuide.gameName,
      targetPlayers: activeGuide.playerCount,
      targetLanguage: nextLanguage,
    });
  };

  return (
    <div className="min-h-dvh w-full bg-[#0C0B0A] flex justify-center sm:py-4">
      <div className="relative w-full max-w-[480px] min-h-dvh sm:min-h-[calc(100dvh-2rem)] bg-[#141210] sm:rounded-[28px] sm:border sm:border-[#2A2520] sm:shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-x-clip flex flex-col">
        {/* LOADING OVERLAY SCREEN */}
        {isLoadingGuide ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center gap-6">
            {loadingPreviewUrl && (
              <div className="w-40 h-40 rounded-2xl overflow-hidden border border-[#302B25] bg-[#0E0D0C] shadow-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={loadingPreviewUrl}
                  alt="Scanned game box preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="w-14 h-14 rounded-2xl bg-[#221D16] border border-[#3E311E] flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-[#E5A03E] animate-spin" />
            </div>

            <div className="space-y-2 max-w-xs">
              <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
                Setting up your table…
              </h2>
              <p className="text-sm text-[#B0A699] leading-relaxed">
                {loadingLabel}
              </p>
            </div>
          </div>
        ) : !activeGuide ? (
          /* SCREEN 1: HOME */
          <Home
            playerCount={playerCount}
            language={language}
            recentGames={recentGames}
            errorMessage={errorMessage}
            onPlayerCountChange={setPlayerCount}
            onLanguageChange={setLanguage}
            onSubmitName={(name) => void requestGuide({ gameName: name })}
            onSubmitPhoto={(image) => void requestGuide({ image })}
            onOpenRecent={handleOpenRecent}
            onDeleteRecent={handleDeleteRecent}
            onClearError={() => setErrorMessage(null)}
            onPhotoError={(msg) => setErrorMessage(msg)}
            onOpenSettings={() => {
              triggerFeedback('open');
              setIsSettingsOpen(true);
            }}
          />
        ) : (
          /* SCREEN 2: GAME GUIDE + FLOATING ACTION BAR */
          <>
            {/* Compact Sticky Top App Bar */}
            <header className="sticky top-0 z-30 bg-[#141210]/94 backdrop-blur-md border-b border-[#26221D]">
              <div className="h-[56px] px-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleBackHome}
                  aria-label="Back to Home"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#D8CFC2] hover:text-[#F5EFE6] hover:bg-[#221E1A] transition-colors shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <div className="flex-1 min-w-0 text-center">
                  <h1 className="font-display text-base font-bold text-[#F5EFE6] truncate leading-tight">
                    {activeGuide.gameName}
                  </h1>
                  <div className="text-[11px] text-[#9C9184] truncate tabular-nums">
                    {activeGuide.playerCount} players ·{' '}
                    {activeGuide.estimatedPlayTime} · {activeGuide.language}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      triggerFeedback('open');
                      setIsSettingsOpen(true);
                    }}
                    aria-label="Table settings"
                    title="Table settings"
                    className="min-h-[44px] min-w-[40px] rounded-xl flex items-center justify-center text-[#B0A699] hover:text-[#F5EFE6] hover:bg-[#221E1A] transition-colors"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-[#E5A03E]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerFeedback('tap');
                      setShowPlayerSwitcher((prev) => !prev);
                    }}
                    aria-label="Change player count"
                    aria-expanded={showPlayerSwitcher}
                    className="min-h-[40px] px-2.5 rounded-xl bg-[#1E1B18] hover:bg-[#28231E] border border-[#2F2A24] text-xs font-semibold text-[#E5A03E] inline-flex items-center gap-1 tabular-nums transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{activeGuide.playerCount}</span>
                  </button>
                </div>
              </div>

              {/* Integrated Header Action Bar: Cache Indicator, Share to Table & Refresh Guide */}
              <div className="px-4 py-1.5 border-t border-[#221E1A] bg-[#171411]/90 flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center">
                  {activeGuide.loadedFromCache ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D6B178] truncate">
                      <Zap className="w-3 h-3 text-[#E5A03E] shrink-0" />
                      <span className="truncate">
                        Loaded instantly from cache
                      </span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#8C8275] truncate">
                      Verified table guide
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleShareToTable()}
                    aria-label="Share to Table"
                    className={`min-h-[34px] px-2.5 rounded-lg border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      shareCopied
                        ? 'bg-[#263222] border-[#3E5835] text-[#B7E4A6]'
                        : 'bg-[#1F1C18] hover:bg-[#2A2520] border-[#302B25] text-[#EAE2D6]'
                    }`}
                  >
                    {shareCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Link Copied!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5 text-[#E5A03E] shrink-0" />
                        <span>Share to Table</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleRefreshGuide}
                    aria-label="Refresh Guide"
                    title="Refresh Guide with Gemini"
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1F1C18] hover:bg-[#2A2520] border border-[#302B25] text-[#B8AEA0] hover:text-[#E5A03E] inline-flex items-center justify-center transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </header>

            {/* Quick Player Count Re-filter Dropdown */}
            {showPlayerSwitcher && (
              <div className="px-5 py-3.5 bg-[#1B1815] border-b border-[#2E2924] space-y-2">
                <div className="text-xs font-medium text-[#B0A699]">
                  Someone join the table? Recalculate setup for:
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {PLAYER_COUNTS.map((count) => {
                    const active = activeGuide.playerCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handleSwitchPlayersInGuide(count)}
                        className={`min-h-[42px] rounded-xl font-display text-sm font-semibold tabular-nums transition-colors ${
                          active
                            ? 'bg-[#E5A03E] text-[#141210]'
                            : 'bg-[#25211D] text-[#E6DED2] hover:bg-[#302B25]'
                        }`}
                      >
                        {count}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scrollable Guide Body */}
            <main className="flex-1 px-5 pt-4 pb-36 space-y-5">
              {/* Error Banner if re-fetch failed */}
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#2A1917] border border-[#5C2B25] px-4 py-3 text-sm text-[#F8B4AA] flex items-center justify-between gap-2"
                >
                  <span>{errorMessage}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMessage(null)}
                    className="text-xs font-semibold text-[#F5EFE6] underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Subtle Game Hook */}
              {activeGuide.subtitle && (
                <p className="text-sm text-[#A89E90] leading-snug">
                  {activeGuide.subtitle}
                </p>
              )}

              {/* 3-Tab Segmented Navigation */}
              <nav
                aria-label="Game guide sections"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#1C1916] border border-[#2C2722]"
              >
                {(
                  [
                    { id: 'setup', label: '2-Min Setup' },
                    { id: 'turn1', label: 'Turn 1' },
                    { id: 'rules', label: 'Quick Rules' },
                  ] as const
                ).map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (activeTab !== tab.id) {
                          triggerFeedback('tap');
                          setActiveTab(tab.id);
                        }
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`min-h-[44px] rounded-xl px-2 text-[13px] font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A03E] ${
                        isActive
                          ? 'bg-[#E5A03E] text-[#141210] shadow-sm'
                          : 'text-[#B8AEA0] hover:text-[#F5EFE6]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </nav>

              {/* Active Tab Panel */}
              {activeTab === 'setup' && (
                <GameSetup
                  guide={activeGuide}
                  checkedIds={checkedSetupIds}
                  onToggleItem={handleToggleSetupItem}
                  onResetChecklist={handleResetChecklist}
                  onContinueToTurnOne={() => {
                    triggerFeedback('tap');
                    setActiveTab('turn1');
                  }}
                />
              )}

              {activeTab === 'turn1' && (
                <TurnGuide
                  key={activeGuide.id}
                  guide={activeGuide}
                  onFinishToRules={() => {
                    triggerFeedback('tap');
                    setActiveTab('rules');
                  }}
                />
              )}

              {activeTab === 'rules' && (
                <QuickRules
                  guide={activeGuide}
                  gameSlug={activeGameSlug ?? normalizeGameSlug(activeGuide.gameName)}
                  houseRules={houseRules}
                  isSavingHouseRules={isSavingHouseRules}
                  onAddHouseRule={handleAddHouseRule}
                  onDeleteHouseRule={handleDeleteHouseRule}
                  scoreboard={scoreboard}
                  suggestedPlayerNames={suggestedPlayerNames}
                  isSavingScoreboard={isSavingScoreboard}
                  onUpdateScoreboard={handleUpdateScoreboard}
                />
              )}
            </main>

            {/* SCREEN 3: FLOATING ACTION BAR WITH TURN TRACKER & TABLE TIMER */}
            <FloatingActionBar
              key={`bar-${activeGuide.id}`}
              playerCount={activeGuide.playerCount}
              onOpenScanner={() => {
                triggerFeedback('open');
                setIsScannerOpen(true);
              }}
              onOpenRulesChat={() => {
                triggerFeedback('open');
                setIsRulesChatOpen(true);
              }}
            />

            {/* Modals / Slide-Up Drawers */}
            <ScannerModal
              key={activeGuide.id}
              isOpen={isScannerOpen}
              gameName={activeGuide.gameName}
              playerCount={activeGuide.playerCount}
              language={activeGuide.language}
              onClose={() => {
                triggerFeedback('close');
                setIsScannerOpen(false);
              }}
            />

            <RulesChat
              isOpen={isRulesChatOpen}
              gameName={activeGuide.gameName}
              playerCount={activeGuide.playerCount}
              language={activeGuide.language}
              suggestedQuestions={activeGuide.suggestedQuestions}
              houseRules={houseRules}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
              onClose={() => {
                triggerFeedback('close');
                setIsRulesChatOpen(false);
              }}
            />
          </>
        )}

        {/* Global Table Preferences Panel */}
        <SettingsModal
          isOpen={isSettingsOpen}
          language={activeGuide ? activeGuide.language : language}
          activeGameName={activeGuide?.gameName}
          onSelectLanguage={handleSelectLanguageInSettings}
          onClose={() => {
            triggerFeedback('close');
            setIsSettingsOpen(false);
          }}
        />
      </div>
    </div>
  );
}
