# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report them privately through GitHub's
[private vulnerability reporting](https://github.com/htunh/tablehost/security/advisories/new).
Include the affected file or route, steps to reproduce, and the impact you expect.
You should get an initial response within 7 days.

## Scope

In scope:

- The Next.js API routes under `app/api/`
- The Firestore rules in `firestore.rules`, checked against `security_spec.md`
- Client code that handles API keys, user data, or camera images

Out of scope:

- Your own deployment's Google Cloud, Firebase, or Gemini API settings
- Rate limits and quotas on Google's side

## Operator checklist

If you deploy TableHost yourself:

- Keep `GEMINI_API_KEY` on the server only. Never use a `NEXT_PUBLIC_` prefix for it.
- Restrict the Firebase web API key to your domains in Google Cloud.
- Set a budget and alert on the Gemini API project.
- Enable Firebase App Check for Firestore and the API routes.
- Deploy `firestore.rules` and run `bun run test:rules` before each release.
