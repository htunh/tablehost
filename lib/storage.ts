import { buildGuideCacheKey, normalizeGameSlug } from '@/lib/game-slug';
import type {
  GameGuide,
  HouseRule,
  RecentGame,
  ScoreboardState,
} from '@/types/game';

const STORAGE_KEY = 'tablehost_recent_games_v1';
const HOUSE_RULES_PREFIX = 'tablehost_house_rules_v1_';
const SCOREBOARD_PREFIX = 'tablehost_scoreboard_v1_';
const MAX_RECENT = 12;

function isValidRecentGame(item: unknown): item is RecentGame {
  if (!item || typeof item !== 'object') return false;
  const r = item as Partial<RecentGame>;
  return (
    typeof r.id === 'string' &&
    typeof r.gameName === 'string' &&
    r.gameName.trim().length > 0 &&
    typeof r.playerCount === 'string' &&
    typeof r.language === 'string'
  );
}

export function loadRecentGames(): RecentGame[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecentGame);
  } catch {
    return [];
  }
}

export function saveRecentGame(
  guide: GameGuide | undefined | null,
  checkedSetupIds?: string[]
): RecentGame[] {
  if (typeof window === 'undefined') return [];
  const current = loadRecentGames();
  if (!guide || typeof guide.gameName !== 'string' || !guide.gameName.trim()) {
    return current;
  }

  const gameSlug = guide.gameSlug
    ? normalizeGameSlug(guide.gameSlug)
    : normalizeGameSlug(guide.gameName);
  const canonicalId = buildGuideCacheKey(
    gameSlug,
    guide.playerCount,
    guide.language
  );
  const normalizedName = guide.gameName.trim().toLowerCase();

  // Deduplicate by canonicalId OR gameName + playerCount + language
  const existing = current.find(
    (item) =>
      item.id === canonicalId ||
      (typeof item.gameName === 'string' &&
        item.gameName.trim().toLowerCase() === normalizedName &&
        item.playerCount === guide.playerCount &&
        item.language === guide.language)
  );

  const normalizedGuide: GameGuide = {
    ...guide,
    id: canonicalId,
    gameSlug,
  };

  const entry: RecentGame = {
    id: canonicalId,
    gameSlug,
    gameName: guide.gameName,
    playerCount: guide.playerCount,
    language: guide.language,
    estimatedPlayTime: guide.estimatedPlayTime,
    savedAt: Date.now(),
    guide: normalizedGuide,
    checkedSetupIds:
      checkedSetupIds !== undefined
        ? checkedSetupIds
        : (existing?.checkedSetupIds ?? []),
  };

  const next = [
    entry,
    ...current.filter(
      (item) =>
        item.id !== canonicalId &&
        !(
          item.gameName.trim().toLowerCase() === normalizedName &&
          item.playerCount === guide.playerCount &&
          item.language === guide.language
        )
    ),
  ].slice(0, MAX_RECENT);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
  return next;
}

export function updateRecentGameChecklist(
  gameId: string,
  checkedSetupIds: string[]
): void {
  if (typeof window === 'undefined') return;
  const current = loadRecentGames();
  const next = current.map((item) =>
    item.id === gameId ? { ...item, checkedSetupIds } : item
  );
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function removeRecentGame(gameId: string): RecentGame[] {
  if (typeof window === 'undefined') return [];
  const next = loadRecentGames().filter((item) => item.id !== gameId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadLocalHouseRules(gameSlug: string): HouseRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(
      `${HOUSE_RULES_PREFIX}${normalizeGameSlug(gameSlug)}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HouseRule =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.text === 'string'
    );
  } catch {
    return [];
  }
}

export function saveLocalHouseRules(
  gameSlug: string,
  rules: HouseRule[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${HOUSE_RULES_PREFIX}${normalizeGameSlug(gameSlug)}`,
      JSON.stringify(rules.slice(0, 25))
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalScoreboard(
  gameSlug: string
): ScoreboardState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      `${SCOREBOARD_PREFIX}${normalizeGameSlug(gameSlug)}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ScoreboardState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.players)) {
      return null;
    }
    return {
      id: typeof parsed.id === 'string' ? parsed.id : normalizeGameSlug(gameSlug),
      gameSlug: normalizeGameSlug(gameSlug),
      gameName: typeof parsed.gameName === 'string' ? parsed.gameName : 'Board Game',
      players: parsed.players
        .filter(
          (p) =>
            Boolean(p) &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.score === 'number'
        )
        .slice(0, 12),
      round:
        typeof parsed.round === 'number' && parsed.round >= 1
          ? Math.min(999, Math.floor(parsed.round))
          : 1,
      lowestWins: Boolean(parsed.lowestWins),
      updatedAtMs:
        typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveLocalScoreboard(
  gameSlug: string,
  scoreboard: ScoreboardState
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${SCOREBOARD_PREFIX}${normalizeGameSlug(gameSlug)}`,
      JSON.stringify({
        ...scoreboard,
        players: scoreboard.players.slice(0, 12),
      })
    );
  } catch {
    // Ignore storage errors
  }
}
