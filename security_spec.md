# TableHost Firestore Security Specification

## 1. Data Invariants
1. **Zero-Login Anonymous Auth Gate**: Every read and write requires a valid Firebase Authentication session (`request.auth != null`), provisioned transparently via Anonymous Authentication. Unauthenticated requests are unconditionally rejected.
2. **Default-Deny Catch-All**: Any path not explicitly matched (`/game_guides/{guideId}`, `/house_rules/{gameSlug}`, `/user_recent_games/{recentId}`, `/scoreboards/{scoreboardId}`) is denied for both read and write.
3. **No Blanket List Scraping**:
   - `/game_guides` only allows single-document `get` by exact cache key (`{slug}_{players}_{langCode}`) and restricts `list` strictly to `resource.data.authorUid == request.auth.uid`.
   - `/house_rules` only allows single-document `get` by exact `gameSlug` (no `list`).
   - `/user_recent_games` and `/scoreboards` restrict `get`, `list`, `update`, and `delete` strictly to `resource.data.ownerUid == request.auth.uid`.
4. **Path Variable & Field Hardening**: All document IDs (`guideId`, `gameSlug`, `recentId`, `scoreboardId`) must pass `isValidId()` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`). Every string and array field enforces strict `.size()` upper bounds (e.g. `players.size() <= 12`, player `name.size() <= 40`) to prevent resource poisoning.
5. **Relational Integrity**: Creating a `/user_recent_games/{recentId}` record requires `exists(/databases/$(database)/documents/game_guides/$(incoming().guideId))` so no orphaned recent-game pointer can be created.
6. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on both create and update. `authorUid`, `ownerUid`, `id`, `gameSlug`, and `guideId` are immutable after creation.
7. **Zero PII**: No emails, phone numbers, addresses, or personal identifiers are stored in any collection.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Cache Read**: `get /game_guides/catan_4_en` with `auth = null` -> `PERMISSION_DENIED`.
2. **ID Poisoning**: `create /game_guides/invalid!id$with*chars` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection (GameGuideCache)**: `create /game_guides/catan_4_en` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Author Spoofing on Create**: `create /game_guides/catan_4_en` where `authorUid != request.auth.uid` -> `PERMISSION_DENIED`.
5. **Client-Spoofed Timestamp**: `create /game_guides/catan_4_en` with `createdAt` set to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
6. **Immutable Field Mutation**: `update /game_guides/catan_4_en` attempting to change `authorUid` or `createdAt` -> `PERMISSION_DENIED`.
7. **Value Poisoning on Update**: `update /game_guides/catan_4_en` setting `gameName` to a 500-character string or non-string -> `PERMISSION_DENIED`.
8. **Unbounded Array Exhaustion (HouseRules & Scoreboards)**: `update /house_rules/catan` with 30 rules (`rules.size() > 25`) or `update /scoreboards/{uid}_catan` with 20 players (`players.size() > 12`) -> `PERMISSION_DENIED`.
9. **Blanket List Scraping (GameGuides & Scoreboards)**: `list /game_guides` without filtering by `authorUid == request.auth.uid`, or `list /scoreboards` without `ownerUid == request.auth.uid` -> `PERMISSION_DENIED`.
10. **Cross-User Hijack**: `get` or `delete /user_recent_games/{otherUid}_catan_4_en` or `/scoreboards/{otherUid}_catan` as a different user -> `PERMISSION_DENIED`.
11. **Orphaned Recent Game Pointer**: `create /user_recent_games/{uid}_nonexistent_4_en` when `/game_guides/nonexistent_4_en` does not exist -> `PERMISSION_DENIED`.
12. **Shadow Field Update**: `update /user_recent_games/{uid}_catan_4_en` or `/scoreboards/{uid}_catan` adding ghost field `verified: true` -> `PERMISSION_DENIED`.
