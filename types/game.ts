export type PlayerCount = '2' | '3' | '4' | '5' | '6+';

export type SupportedLanguage =
  | 'English'
  | 'Vietnamese'
  | 'Korean'
  | 'Japanese'
  | 'Spanish'
  | 'French'
  | 'Myanmar';

export type LanguageCode = 'en' | 'vi' | 'ko' | 'ja' | 'es' | 'fr' | 'my';

export const PLAYER_COUNTS: PlayerCount[] = ['2', '3', '4', '5', '6+'];

export const SUPPORTED_LANGUAGES: {
  value: SupportedLanguage;
  code: LanguageCode;
  nativeLabel: string;
  speechLocale: string;
}[] = [
  { value: 'English', code: 'en', nativeLabel: 'English', speechLocale: 'en-US' },
  { value: 'Vietnamese', code: 'vi', nativeLabel: 'Tiếng Việt', speechLocale: 'vi-VN' },
  { value: 'Korean', code: 'ko', nativeLabel: '한국어', speechLocale: 'ko-KR' },
  { value: 'Japanese', code: 'ja', nativeLabel: '日本語', speechLocale: 'ja-JP' },
  { value: 'Spanish', code: 'es', nativeLabel: 'Español', speechLocale: 'es-ES' },
  { value: 'French', code: 'fr', nativeLabel: 'Français', speechLocale: 'fr-FR' },
  { value: 'Myanmar', code: 'my', nativeLabel: 'မြန်မာ', speechLocale: 'my-MM' },
];

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface SetupItem {
  id: string;
  step: string;
  quantityNote?: string;
  leaveInBox?: boolean;
}

export interface TurnStep {
  stepNumber: number;
  title: string;
  instruction: string;
  example: string;
  tableTip?: string;
}

export interface QuickRules {
  goal: string;
  onYourTurn: string[];
  keyEdgeCases: string[];
  howToWin: string[];
}

export interface GameGuide {
  id: string;
  gameSlug?: string;
  gameName: string;
  subtitle: string;
  estimatedPlayTime: string;
  detectedFromPhoto?: boolean;
  playerCount: PlayerCount;
  playerCountNote?: string;
  language: SupportedLanguage;
  setupChecklist: SetupItem[];
  expansionWarning?: string;
  turnOneWalkthrough: TurnStep[];
  quickRules: QuickRules;
  suggestedQuestions: string[];
  sources: GroundingSource[];
  createdAt: number;
  loadedFromCache?: boolean;
}

export interface HouseRule {
  id: string;
  text: string;
  authorUid: string;
  createdAtMs: number;
}

export interface RecentGame {
  id: string;
  gameSlug?: string;
  gameName: string;
  playerCount: PlayerCount;
  language: SupportedLanguage;
  estimatedPlayTime?: string;
  savedAt: number;
  guide?: GameGuide;
  checkedSetupIds: string[];
  fromFirestore?: boolean;
}

export interface PieceScanResult {
  itemName: string;
  itemType: string;
  isExpansion: boolean;
  expansionName?: string;
  leaveInBox: boolean;
  leaveInBoxReason?: string;
  originalLanguage?: string;
  translation?: string;
  howItWorks: string;
  sources: GroundingSource[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: GroundingSource[];
  timestamp: number;
}

export type ScorekeeperColor =
  | 'amber'
  | 'terracotta'
  | 'sage'
  | 'sky'
  | 'plum'
  | 'cream';

export interface ScorekeeperPlayer {
  id: string;
  name: string;
  score: number;
  color: ScorekeeperColor;
}

export interface ScoreboardState {
  id: string;
  gameSlug: string;
  gameName: string;
  players: ScorekeeperPlayer[];
  round: number;
  lowestWins: boolean;
  updatedAtMs: number;
}
