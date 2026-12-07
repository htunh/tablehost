# TableHost

Fast, zero-typing board game companion for cafes. Scan a game box, get a
2-minute setup tailored to your player count, walk through Turn 1, translate
foreign cards, and settle rules fast.

Supported output languages: English, Vietnamese, Korean.

## Features

- **Box scan:** identify a game from a photo of its box.
- **Piece scan:** identify a token, tile, or card, and translate printed text.
- **Setup guide:** a player-count-specific setup and Turn 1 walkthrough.
- **Rules chat:** ask rules questions, grounded in Google Search results.
- **House rules, timer, and scorekeeper:** saved per game.

## Tech stack

- [Next.js](https://nextjs.org) 15 (App Router) and React 19
- [Google Gemini API](https://ai.google.dev) via `@google/genai`, called only from server routes
- [Firebase](https://firebase.google.com) Anonymous Auth and Cloud Firestore
- Tailwind CSS 4

## Getting started

### Prerequisites

- [Bun](https://bun.sh) 1.3+ and Node.js 22+
- A [Gemini API key](https://aistudio.google.com/apikey)
- A [Firebase](https://console.firebase.google.com) project
- Java 11+ only if you run the rules tests

### 1. Install

```bash
bun install
```

### 2. Configure the Gemini key

```bash
cp .env.example .env.local
# then set GEMINI_API_KEY in .env.local
```

The key is read only on the server. Never expose it with a `NEXT_PUBLIC_` prefix.

### 3. Configure Firebase

1. In the Firebase console, create a project and add a **Web app**.
2. Enable **Authentication > Sign-in method > Anonymous**.
3. Create a **Cloud Firestore** database.
4. Copy your web app config values into `.env.local` as the
   `NEXT_PUBLIC_FIREBASE_*` variables from `.env.example`. Set
   `NEXT_PUBLIC_FIREBASE_DATABASE_ID` only if you use a named database. These
   values are inlined at build time, so set them in your build environment too.
5. Deploy the security rules:

   ```bash
   bunx firebase login
   bunx firebase deploy --only firestore:rules --project <your-project-id>
   ```

   If you use a named database, add `"database": "<your-database-id>"` under
   `"firestore"` in `firebase.json`.

### 4. Run

```bash
bun run dev          # http://localhost:3000
```

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the dev server |
| `bun run build` | Production build |
| `bun run start` | Serve the production build |
| `bun run lint` | ESLint, including Firebase security-rule checks |
| `bun run typecheck` | TypeScript check |
| `bun run test:rules` | Run the Firestore rules tests in the local emulator |

## Deployment

TableHost builds to a standalone Next.js server (`output: 'standalone'`), so it
runs on any Node.js host, such as Cloud Run, Vercel, or a VPS.

Before you go live:

- Set `GEMINI_API_KEY` in the server environment.
- Set a budget and alert on the Gemini API project.
- Restrict the Firebase web API key to your domains in Google Cloud.
- Enable Firebase App Check for Firestore and the API routes.
- Run `bun run test:rules` and deploy `firestore.rules`.

### Rate limiting

The `/api/*` routes allow 20 requests per minute per client IP by default. Set
`RATE_LIMIT_PER_MINUTE` to change it. The limiter is in memory and per server
instance (see [lib/rate-limit.ts](lib/rate-limit.ts)), so it limits casual
abuse but is not a global quota.

## Privacy

- Photos you scan and rules questions are sent to the Gemini API to produce results.
- The app stores game guides, house rules, scorekeeper data, and recent games in
  Firestore, keyed to an anonymous Firebase user ID. The data model stores no
  names, emails, or other personal identifiers (see [security_spec.md](security_spec.md)).
- The app asks for camera access to scan photos.

## Project layout

```
app/            Next.js routes and API handlers (app/api/*)
components/     UI components
lib/            Gemini, Firebase, storage, rate limiting, helpers
types/          Shared TypeScript types
tests/          Firestore rules tests (run in the emulator)
firestore.rules Firestore security rules
security_spec.md Data invariants and adversarial test cases
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security issue, see
[SECURITY.md](SECURITY.md).

## License

Licensed under the Apache License 2.0. See [LICENSE](LICENSE).
