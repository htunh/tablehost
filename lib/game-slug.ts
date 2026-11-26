import {
  PLAYER_COUNTS,
  SUPPORTED_LANGUAGES,
  type LanguageCode,
  type PlayerCount,
  type SupportedLanguage,
} from '@/types/game';

const MAX_SLUG_LENGTH = 64;

function deterministicHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Produces a normalized lowercase Firestore-safe slug (^[a-z0-9-]+$, <= 64 chars)
 * e.g. "Taco vs. Burrito!" -> "taco-vs-burrito"
 */
export function normalizeGameSlug(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return 'game';

  const ascii = trimmed
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  if (ascii.length >= 1) {
    return ascii.slice(0, MAX_SLUG_LENGTH).replace(/-+$/, '') || 'game';
  }

  // Fallback for non-Latin titles (e.g. Burmese, Japanese, Korean)
  return `game-${deterministicHash(trimmed)}`;
}

export function playerCountToKey(playerCount: PlayerCount): string {
  return playerCount === '6+' ? '6plus' : playerCount;
}

export function parsePlayerCountParam(raw: string | null): PlayerCount | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === '6+' || cleaned === '6plus' || cleaned === '6') return '6+';
  if ((PLAYER_COUNTS as string[]).includes(cleaned)) {
    return cleaned as PlayerCount;
  }
  return null;
}

export function languageToCode(language: SupportedLanguage): LanguageCode {
  const found = SUPPORTED_LANGUAGES.find((l) => l.value === language);
  return found?.code ?? 'en';
}

export function parseLanguageParam(
  raw: string | null
): SupportedLanguage | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  const byCode = SUPPORTED_LANGUAGES.find(
    (l) => l.code.toLowerCase() === cleaned
  );
  if (byCode) return byCode.value;
  const byValue = SUPPORTED_LANGUAGES.find(
    (l) => l.value.toLowerCase() === cleaned
  );
  if (byValue) return byValue.value;
  if (cleaned === 'burmese') return 'Myanmar';
  return null;
}

/**
 * Normalized Firestore cache key:
 * `{normalized_game_slug}_{player_count}_{language_code}`
 * e.g. `taco-vs-burrito_4_en`, `catan_6plus_my`
 */
export function buildGuideCacheKey(
  gameNameOrSlug: string,
  playerCount: PlayerCount,
  language: SupportedLanguage
): string {
  const slug = normalizeGameSlug(gameNameOrSlug);
  const playersKey = playerCountToKey(playerCount);
  const langCode = languageToCode(language);
  return `${slug}_${playersKey}_${langCode}`;
}

export function slugToDisplayName(slug: string): string {
  const cleaned = slug.trim().replace(/[-_]+/g, ' ').trim();
  if (!cleaned) return 'Board Game';
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function buildTableShareUrl(params: {
  gameName: string;
  gameSlug?: string;
  playerCount: PlayerCount;
  language: SupportedLanguage;
}): string {
  const slug = params.gameSlug
    ? normalizeGameSlug(params.gameSlug)
    : normalizeGameSlug(params.gameName);
  const langCode = languageToCode(params.language);
  const search = new URLSearchParams({
    game: slug,
    players: params.playerCount,
    lang: langCode,
  });

  if (typeof window === 'undefined') {
    return `/?${search.toString()}`;
  }
  return `${window.location.origin}${window.location.pathname}?${search.toString()}`;
}
