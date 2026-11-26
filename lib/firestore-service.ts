import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { buildGuideCacheKey, normalizeGameSlug } from '@/lib/game-slug';
import type {
  GameGuide,
  GroundingSource,
  HouseRule,
  PlayerCount,
  QuickRules,
  RecentGame,
  SetupItem,
  SupportedLanguage,
  TurnStep,
} from '@/types/game';

const GUIDES_COLLECTION = 'game_guides';
const HOUSE_RULES_COLLECTION = 'house_rules';
const USER_RECENTS_COLLECTION = 'user_recent_games';

function clampString(val: unknown, maxLength: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLength);
}

function sanitizeSetupChecklist(items: SetupItem[] | undefined): SetupItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 20).map((item, idx) => {
    const clean: SetupItem = {
      id: clampString(item.id, 64, `step-${idx + 1}`),
      step: clampString(item.step, 500),
      leaveInBox: Boolean(item.leaveInBox),
    };
    const note = clampString(item.quantityNote, 200);
    if (note) clean.quantityNote = note;
    return clean;
  });
}

function sanitizeTurnWalkthrough(steps: TurnStep[] | undefined): TurnStep[] {
  if (!Array.isArray(steps)) return [];
  return steps.slice(0, 10).map((s, idx) => {
    const clean: TurnStep = {
      stepNumber: typeof s.stepNumber === 'number' ? s.stepNumber : idx + 1,
      title: clampString(s.title, 160, `Step ${idx + 1}`),
      instruction: clampString(s.instruction, 800),
      example: clampString(s.example, 600),
    };
    const tip = clampString(s.tableTip, 400);
    if (tip) clean.tableTip = tip;
    return clean;
  });
}

function sanitizeQuickRules(qr: QuickRules | undefined): QuickRules {
  const safeList = (arr: unknown): string[] =>
    Array.isArray(arr)
      ? arr
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 12)
          .map((x) => x.trim().slice(0, 600))
      : [];

  return {
    goal: clampString(qr?.goal, 1200),
    onYourTurn: safeList(qr?.onYourTurn),
    keyEdgeCases: safeList(qr?.keyEdgeCases),
    howToWin: safeList(qr?.howToWin),
  };
}

function sanitizeSources(sources: GroundingSource[] | undefined): GroundingSource[] {
  if (!Array.isArray(sources)) return [];
  return sources
    .filter(
      (s) =>
        s &&
        typeof s.uri === 'string' &&
        s.uri.trim().length > 0 &&
        typeof s.title === 'string'
    )
    .slice(0, 15)
    .map((s) => ({
      title: clampString(s.title, 160, 'Source'),
      uri: clampString(s.uri, 500),
    }));
}

function sanitizeSuggestedQuestions(questions: string[] | undefined): string[] {
  if (!Array.isArray(questions)) return [];
  return questions
    .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
    .slice(0, 10)
    .map((q) => q.trim().slice(0, 300));
}

function timestampToMs(val: unknown, fallback: number): number {
  if (typeof val === 'number') return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as Timestamp).toMillis === 'function'
  ) {
    return (val as Timestamp).toMillis();
  }
  return fallback;
}

/**
 * Checks Firestore FIRST for a cached game guide by normalized key
 * (`{normalized_game_slug}_{player_count}_{language_code}`).
 */
export async function getCachedGameGuide(
  cacheKey: string
): Promise<GameGuide | null> {
  const path = `${GUIDES_COLLECTION}/${cacheKey}`;
  try {
    const snap = await getDoc(doc(db, GUIDES_COLLECTION, cacheKey));
    if (!snap.exists()) return null;

    const data = snap.data();
    const gameName = clampString(data.gameName, 160);
    if (!gameName) return null;

    return {
      id: clampString(data.id, 100, cacheKey),
      gameSlug: clampString(data.gameSlug, 64, normalizeGameSlug(gameName)),
      gameName,
      subtitle: clampString(data.subtitle, 300),
      estimatedPlayTime: clampString(data.estimatedPlayTime, 60, '30–45 min'),
      detectedFromPhoto: Boolean(data.detectedFromPhoto),
      playerCount: data.playerCount as PlayerCount,
      playerCountNote: clampString(data.playerCountNote, 400) || undefined,
      language: data.language as SupportedLanguage,
      expansionWarning: clampString(data.expansionWarning, 500) || undefined,
      setupChecklist: sanitizeSetupChecklist(data.setupChecklist),
      turnOneWalkthrough: sanitizeTurnWalkthrough(data.turnOneWalkthrough),
      quickRules: sanitizeQuickRules(data.quickRules),
      suggestedQuestions: sanitizeSuggestedQuestions(data.suggestedQuestions),
      sources: sanitizeSources(data.sources),
      createdAt: timestampToMs(data.updatedAt ?? data.createdAt, Date.now()),
      loadedFromCache: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function buildGuidePayload(
  guide: GameGuide,
  cacheKey: string,
  gameSlug: string,
  uid: string
) {
  const base: Record<string, unknown> = {
    id: cacheKey,
    gameSlug,
    gameName: clampString(guide.gameName, 160, 'Board Game'),
    subtitle: clampString(guide.subtitle, 300),
    estimatedPlayTime: clampString(guide.estimatedPlayTime, 60, '30–45 min'),
    detectedFromPhoto: Boolean(guide.detectedFromPhoto),
    playerCount: guide.playerCount,
    language: guide.language,
    setupChecklist: sanitizeSetupChecklist(guide.setupChecklist),
    turnOneWalkthrough: sanitizeTurnWalkthrough(guide.turnOneWalkthrough),
    quickRules: sanitizeQuickRules(guide.quickRules),
    suggestedQuestions: sanitizeSuggestedQuestions(guide.suggestedQuestions),
    sources: sanitizeSources(guide.sources),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  const playerCountNote = clampString(guide.playerCountNote, 400);
  if (playerCountNote) base.playerCountNote = playerCountNote;

  const expansionWarning = clampString(guide.expansionWarning, 500);
  if (expansionWarning) base.expansionWarning = expansionWarning;

  return base;
}

/**
 * Persists a generated GameGuide into Firestore `game_guides/{slug}_{players}_{lang}`.
 * Supports force-refresh updates and optional alias key caching when user search
 * text differs slightly from the canonical recognized title.
 */
export async function saveCachedGameGuide(
  guide: GameGuide,
  uid: string,
  options?: { forceOverwrite?: boolean; aliasQueryName?: string }
): Promise<GameGuide> {
  const canonicalSlug = normalizeGameSlug(guide.gameName);
  const canonicalKey = buildGuideCacheKey(
    canonicalSlug,
    guide.playerCount,
    guide.language
  );

  const normalizedGuide: GameGuide = {
    ...guide,
    id: canonicalKey,
    gameSlug: canonicalSlug,
    loadedFromCache: false,
  };

  const writeGuideAtKey = async (
    targetKey: string,
    targetSlug: string,
    allowOverwrite: boolean
  ) => {
    const path = `${GUIDES_COLLECTION}/${targetKey}`;
    const ref = doc(db, GUIDES_COLLECTION, targetKey);
    try {
      const existing = await getDoc(ref);
      const payload = buildGuidePayload(normalizedGuide, targetKey, targetSlug, uid);

      if (!existing.exists()) {
        await setDoc(ref, {
          ...payload,
          authorUid: uid,
          createdAt: serverTimestamp(),
        });
      } else if (allowOverwrite) {
        // Strip immutable fields so affectedKeys().hasOnly(...) passes strictly
        const updatePayload: Record<string, unknown> = { ...payload };
        delete updatePayload.id;
        delete updatePayload.gameSlug;
        delete updatePayload.playerCount;
        delete updatePayload.language;
        await updateDoc(ref, updatePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  await writeGuideAtKey(
    canonicalKey,
    canonicalSlug,
    Boolean(options?.forceOverwrite)
  );

  // Also cache under the typed query slug if different so future searches hit instantly
  if (options?.aliasQueryName) {
    const aliasSlug = normalizeGameSlug(options.aliasQueryName);
    const aliasKey = buildGuideCacheKey(
      aliasSlug,
      guide.playerCount,
      guide.language
    );
    if (aliasKey !== canonicalKey) {
      await writeGuideAtKey(
        aliasKey,
        aliasSlug,
        Boolean(options?.forceOverwrite)
      );
    }
  }

  return normalizedGuide;
}

/**
 * Real-time subscription to shared House Rules for a specific game slug.
 */
export function subscribeHouseRules(
  gameSlug: string,
  onUpdate: (rules: HouseRule[]) => void,
  onError?: (error: Error) => void
): () => void {
  const safeSlug = normalizeGameSlug(gameSlug);
  const path = `${HOUSE_RULES_COLLECTION}/${safeSlug}`;
  const ref = doc(db, HOUSE_RULES_COLLECTION, safeSlug);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate([]);
        return;
      }
      const raw = snap.data()?.rules;
      if (!Array.isArray(raw)) {
        onUpdate([]);
        return;
      }
      const parsed: HouseRule[] = raw
        .filter(
          (item): item is HouseRule =>
            Boolean(item) &&
            typeof item.id === 'string' &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0
        )
        .slice(0, 25)
        .map((item) => ({
          id: clampString(item.id, 64),
          text: clampString(item.text, 280),
          authorUid: clampString(item.authorUid, 128, 'table'),
          createdAtMs:
            typeof item.createdAtMs === 'number'
              ? item.createdAtMs
              : Date.now(),
        }));
      onUpdate(parsed);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Saves updated House Rules array for a game slug to Firestore.
 */
export async function saveHouseRules(
  gameSlug: string,
  gameName: string,
  rules: HouseRule[],
  uid: string
): Promise<void> {
  const safeSlug = normalizeGameSlug(gameSlug);
  const path = `${HOUSE_RULES_COLLECTION}/${safeSlug}`;
  const ref = doc(db, HOUSE_RULES_COLLECTION, safeSlug);

  const sanitizedRules = rules.slice(0, 25).map((r) => ({
    id: clampString(r.id, 64, `rule-${Date.now()}`),
    text: clampString(r.text, 280),
    authorUid: clampString(r.authorUid, 128, uid),
    createdAtMs:
      typeof r.createdAtMs === 'number' ? r.createdAtMs : Date.now(),
  }));

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        gameSlug: safeSlug,
        gameName: clampString(gameName, 160, 'Board Game'),
        rules: sanitizedRules,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        gameName: clampString(gameName, 160, 'Board Game'),
        rules: sanitizedRules,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildRecentDocId(uid: string, guideId: string): string {
  return `${uid}_${guideId}`;
}

/**
 * Subscribes to the current player's Firestore-synced Recent Games.
 */
export function subscribeUserRecentGames(
  uid: string,
  onUpdate: (recents: RecentGame[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = USER_RECENTS_COLLECTION;
  const q = query(
    collection(db, USER_RECENTS_COLLECTION),
    where('ownerUid', '==', uid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: RecentGame[] = snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();
          return {
            id: clampString(data.guideId, 100),
            gameSlug: clampString(data.gameSlug, 64),
            gameName: clampString(data.gameName, 160),
            playerCount: data.playerCount as PlayerCount,
            language: data.language as SupportedLanguage,
            estimatedPlayTime: clampString(data.estimatedPlayTime, 60),
            savedAt:
              typeof data.savedAtMs === 'number'
                ? data.savedAtMs
                : timestampToMs(data.updatedAt, Date.now()),
            checkedSetupIds: Array.isArray(data.checkedSetupIds)
              ? data.checkedSetupIds
                  .filter((x): x is string => typeof x === 'string')
                  .slice(0, 25)
              : [],
            fromFirestore: true,
          };
        })
        .filter((item) => item.id.length > 0 && item.gameName.length > 0)
        .sort((a, b) => b.savedAt - a.savedAt)
        .slice(0, 12);

      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

/**
 * Upserts a player's recent game entry pointing to a cached /game_guides/{guideId}.
 */
export async function upsertUserRecentGame(
  uid: string,
  guide: GameGuide,
  checkedSetupIds: string[]
): Promise<void> {
  const gameSlug = guide.gameSlug
    ? normalizeGameSlug(guide.gameSlug)
    : normalizeGameSlug(guide.gameName);
  const guideId = buildGuideCacheKey(
    gameSlug,
    guide.playerCount,
    guide.language
  );
  const recentDocId = buildRecentDocId(uid, guideId);
  const path = `${USER_RECENTS_COLLECTION}/${recentDocId}`;
  const ref = doc(db, USER_RECENTS_COLLECTION, recentDocId);

  const sanitizedChecked = checkedSetupIds
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, 25)
    .map((x) => x.trim().slice(0, 64));

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        guideId,
        ownerUid: uid,
        gameSlug,
        gameName: clampString(guide.gameName, 160, 'Board Game'),
        playerCount: guide.playerCount,
        language: guide.language,
        estimatedPlayTime: clampString(guide.estimatedPlayTime, 60, '30–45 min'),
        checkedSetupIds: sanitizedChecked,
        savedAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        gameName: clampString(guide.gameName, 160, 'Board Game'),
        playerCount: guide.playerCount,
        language: guide.language,
        estimatedPlayTime: clampString(guide.estimatedPlayTime, 60, '30–45 min'),
        checkedSetupIds: sanitizedChecked,
        savedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserRecentChecklist(
  uid: string,
  guideId: string,
  checkedSetupIds: string[]
): Promise<void> {
  const recentDocId = buildRecentDocId(uid, guideId);
  const path = `${USER_RECENTS_COLLECTION}/${recentDocId}`;
  const ref = doc(db, USER_RECENTS_COLLECTION, recentDocId);

  const sanitizedChecked = checkedSetupIds
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, 25)
    .map((x) => x.trim().slice(0, 64));

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) return;
    await updateDoc(ref, {
      checkedSetupIds: sanitizedChecked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserRecentGame(
  uid: string,
  guideId: string
): Promise<void> {
  const recentDocId = buildRecentDocId(uid, guideId);
  const path = `${USER_RECENTS_COLLECTION}/${recentDocId}`;
  try {
    await deleteDoc(doc(db, USER_RECENTS_COLLECTION, recentDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
