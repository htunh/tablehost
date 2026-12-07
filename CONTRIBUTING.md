# Contributing to TableHost

Thanks for your interest in TableHost. Bug reports, fixes, and translations are welcome.

## Setup

1. Install [Bun](https://bun.sh) 1.3 or newer and Node.js 22 or newer.
2. Install dependencies with `bun install`.
3. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` and the
   `NEXT_PUBLIC_FIREBASE_*` values from your own Firebase project (see the README).
4. Start the dev server with `bun run dev`.

## Before opening a pull request

Run the same checks CI runs:

```bash
bun run lint
bun run typecheck
bun run test:rules   # needs Java 11+ for the Firestore emulator
bun run build
```

## Guidelines

- Keep changes focused. Open an issue first for large features or design changes.
- Do not commit secrets, `.env*` files (except `.env.example`), or personal Firebase projects.
- If you change Firestore access, update `security_spec.md` and `firestore.rules`, and add or update tests in `tests/`.
- If you add a new API route, call `rateLimitResponse` from `lib/rate-limit.ts` first.
- Keep user-facing text short and plain, and avoid Google- or AI Studio-specific wording.

## Pull requests

- Describe what changed and why.
- Include screenshots for UI changes.
- Make sure CI passes.

By contributing, you agree that your contributions are licensed under the Apache License 2.0 (see [LICENSE](LICENSE)).
