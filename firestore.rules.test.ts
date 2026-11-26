/**
 * TableHost Firestore Security Rules — Dirty Dozen Verification Suite
 *
 * Defines the 12 adversarial payloads from security_spec.md that must evaluate
 * to PERMISSION_DENIED under firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_TESTS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Cache Read',
    operation: 'get',
    path: '/game_guides/catan_4_en',
    authUid: null,
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isSignedIn() gate on /game_guides/{guideId}',
  },
  {
    id: 2,
    name: 'ID Poisoning on Cache Create',
    operation: 'create',
    path: '/game_guides/invalid!id$with*chars',
    authUid: 'anon-user-1',
    payload: { id: 'invalid!id$with*chars' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(guideId) regex ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on GameGuideCache',
    operation: 'create',
    path: '/game_guides/catan_4_en',
    authUid: 'anon-user-1',
    payload: {
      id: 'catan_4_en',
      gameSlug: 'catan',
      gameName: 'Catan',
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly(...) in isValidGameGuide()',
  },
  {
    id: 4,
    name: 'Author Spoofing on Create',
    operation: 'create',
    path: '/game_guides/catan_4_en',
    authUid: 'anon-user-1',
    payload: {
      id: 'catan_4_en',
      authorUid: 'victim-uid',
      updatedBy: 'anon-user-1',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().authorUid == request.auth.uid on create',
  },
  {
    id: 5,
    name: 'Client-Spoofed Timestamp on Create',
    operation: 'create',
    path: '/game_guides/catan_4_en',
    authUid: 'anon-user-1',
    payload: {
      id: 'catan_4_en',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 6,
    name: 'Immutable Field Mutation on Update',
    operation: 'update',
    path: '/game_guides/catan_4_en',
    authUid: 'anon-user-2',
    payload: {
      authorUid: 'anon-user-2',
      playerCount: '2',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy:
      'authorUid/playerCount/language/createdAt immutability + affectedKeys().hasOnly(...)',
  },
  {
    id: 7,
    name: 'Value Poisoning on Update',
    operation: 'update',
    path: '/game_guides/catan_4_en',
    authUid: 'anon-user-1',
    payload: {
      gameName: 'X'.repeat(500),
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidGameGuide() checks data.gameName.size() <= 160',
  },
  {
    id: 8,
    name: 'Unbounded Array Exhaustion on HouseRules',
    operation: 'update',
    path: '/house_rules/catan',
    authUid: 'anon-user-1',
    payload: {
      rules: Array.from({ length: 30 }, (_, i) => ({
        id: `r-${i}`,
        text: 'Rule',
        authorUid: 'anon-user-1',
        createdAtMs: 1700000000000,
      })),
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'data.rules.size() <= 25 in isValidHouseRules()',
  },
  {
    id: 9,
    name: 'Blanket List Scraping on GameGuides',
    operation: 'list',
    path: '/game_guides',
    authUid: 'anon-user-1',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow list requires resource.data.authorUid == request.auth.uid',
  },
  {
    id: 10,
    name: 'Cross-User Recent Game Hijack',
    operation: 'delete',
    path: '/user_recent_games/otherUser_catan_4_en',
    authUid: 'anon-user-1',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().ownerUid == request.auth.uid',
  },
  {
    id: 11,
    name: 'Orphaned Recent Game Pointer',
    operation: 'create',
    path: '/user_recent_games/anon-user-1_nonexistent_4_en',
    authUid: 'anon-user-1',
    payload: {
      guideId: 'nonexistent_4_en',
      ownerUid: 'anon-user-1',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy:
      'exists(/databases/$(database)/documents/game_guides/$(incoming().guideId))',
  },
  {
    id: 12,
    name: 'Shadow Field Update on Recent Game',
    operation: 'update',
    path: '/user_recent_games/anon-user-1_catan_4_en',
    authUid: 'anon-user-1',
    payload: {
      verified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy:
      'isValidUserRecentGame() hasOnly + affectedKeys().hasOnly(...) action gate',
  },
  {
    id: 13,
    name: 'Unbounded Array Exhaustion on Scoreboard',
    operation: 'update',
    path: '/scoreboards/anon-user-1_catan',
    authUid: 'anon-user-1',
    payload: {
      players: Array.from({ length: 15 }, (_, i) => ({
        id: `p-${i}`,
        name: `Player ${i + 1}`,
        score: 0,
        color: 'amber',
      })),
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'data.players.size() <= 12 in isValidScoreboard()',
  },
  {
    id: 14,
    name: 'Cross-User Scoreboard Hijack',
    operation: 'update',
    path: '/scoreboards/otherUser_catan',
    authUid: 'anon-user-1',
    payload: {
      round: 5,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().ownerUid == request.auth.uid on /scoreboards',
  },
];
