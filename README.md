# Oops! Found It

An AI-powered Lost & Found platform that connects people who have lost belongings with finders through visual attribute extraction, explainable 5-factor matching, and privacy-preserving ownership verification.

## Core User Journey

`Report Lost Item -> Report Found Item -> AI Matching -> Ownership Verification -> Notification -> Item Recovery`

## Architecture & Tech Stack

- **Frontend & Server API:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4 (full-width accessible editorial canvas with Light & Dark themes)
- **Theme & Role Switching:** Persistent WCAG 2.1 AA Light/Dark theme system (`src/utils/theme.ts`, `ThemeProvider`, CSS custom properties in `src/app/globals.css`) and serialized Owner (`seeker`) / Finder (`finder`) demo switching (`src/services/demo-session.ts`, `AuthProvider` switch mutex)
- **Modular Feature Architecture:** Shared report form & visual attribute chip components (`src/components/ReportDetailsFields.tsx`, `src/components/VisualAttributesEditor.tsx`), extracted dashboard panels (`src/components/dashboard/*`), decomposed recovery flow components (`src/components/matches/*`), split data-client read/write modules (`src/services/data-client/queries.ts`, `src/services/data-client/reports.ts`), extracted Gemini prompt templates (`src/services/gemini-prompts.ts`), unified API route guard (`src/services/api-guard.ts`), and decoupled sandbox handlers (`src/services/sandbox-handlers.ts`)
- **Accessibility:** Semantic HTML5 landmarks (`header`, `nav`, `main`, `search`, `section`, `article`, `aside`, `fieldset`, `ol`/`ul`, `footer`), Arrow Left/Right keyboard tab navigation, focus-trapped modals with focus restoration, keyboard `Escape` support, dual Light/Dark contrast compliance (`0` violations across `20` `axe-core` WCAG 2.1 AA scans), and `prefers-reduced-motion` support
- **AI Intelligence:** Google Gemini API (`@google/genai`, `gemini-3.5-flash-lite`) via server-only Route Handlers with bounded parallel batching, timeout protection, structured logging, and a deterministic NLP fallback engine (`src/utils/scoring.ts`)
- **Security & Auth:** Firebase Authentication (`RS256` JWT validation + `iat`/`auth_time`/`aud`/`iss` checks) + Cloud Firestore + `firestore.rules`; Local Sandbox Mode with `scrypt` + `timingSafeEqual` password hashing, AES-256-GCM server clue encryption (`VERIFICATION_SECRET` enforced in production), Same-Origin / `Sec-Fetch-Site` CSRF validation, strict SSRF host allowlist + remote fetch caps, magic-byte file verification, canonical local-media path containment, and redacted 5xx errors
- **Image Storage:** Vercel Blob (`@vercel/blob`) with authenticated `/api/local-media/[filename]` local fallback

## Environment Configuration

Copy `.env.example` to `.env.local` (for local dev) or inject via container/cloud secret manager:

- `VERIFICATION_SECRET` — **Required in production** (`>= 32` characters, e.g., `openssl rand -hex 32`)
- `GEMINI_API_KEY` — Optional (`deterministic-fallback` runs cleanly if omitted)
- `NEXT_PUBLIC_FIREBASE_*` — Optional (Local Sandbox Mode runs cleanly if omitted)
- `BLOB_READ_WRITE_TOKEN` — Optional (local disk upload adapter runs cleanly if omitted)
- `ENABLE_DEMO_ACCOUNTS` / `NEXT_PUBLIC_ENABLE_DEMO_WORKSPACE` — Toggle Judge Demo Workspace (`true` by default for demos; set `false` in hardened production)

## Quick Start & Commands

```bash
# 1. Install dependencies
npm install

# 2. Run typecheck and linter
npm run typecheck
npm run lint

# 3. Run unit, business-logic, route & efficiency tests (52/52 tests, 94.13% all-file line coverage)
npm test
npm run test:coverage

# 4. Run offline matching precision/recall benchmark (100% F1, 0.544 separation gap)
npm run eval:matching

# 5. Build & run locally
npm run build
npm run start -- -H 127.0.0.1 -p 3000
```

## API Endpoints

| Route | Auth | Protections | Purpose |
|---|---|---|---|
| `POST /api/upload` | Required | Same-Origin, Rate limit, magic-byte & size cap (`5 MB`) | Upload photograph cleanly |
| `GET /api/local-media/[filename]` | Public media URL | Safe filename regex, canonical path containment, `CORP: same-origin` | Serve locally uploaded images |
| `POST /api/analyze-image` | Required | Same-Origin, Rate limit, payload cap, SSRF URL allowlist | Extract item visual attributes |
| `POST /api/seal-clues` | Required | Same-Origin, Rate limit, AES-256-GCM server encryption | Seal private finder clues & generate questions |
| `POST /api/match` | Required | Same-Origin, Rate limit, owner check, bounded concurrency | Score & rank opposite-type matches |
| `POST /api/verify/questions` | Required | Same-Origin, participant check | Generate non-leaking verification prompts |
| `POST /api/verify/evaluate` | Required | Same-Origin, participant check, `5`-attempt cap | Evaluate claimant answers (advisory only) |
| `GET/POST/PATCH /api/sandbox` | Public GET (stripped clues) / Session on write | Same-Origin on POST/PATCH, UID validation, `scrypt` | Local Sandbox persistence & auth |
| `POST /api/demo-auth` | Env-gated | Same-Origin, Rate limit (`20/min`) | Check demo workspace availability |

## Repository Structure

```
oopsfoundit/
├── .github/workflows/ci.yml        # Typecheck, lint, audit, coverage, eval, build & Docker CI
├── docs/                           # Architecture, deployment, quality, security, test & WCAG reports
├── public/                         # Brand vector assets
├── scripts/eval-matching.mjs       # Offline 16-case matching precision/recall benchmark
├── src/
│   ├── app/                        # Next.js 15 App Router pages & hardened Route Handlers (/api/*)
│   ├── components/
│   │   ├── dashboard/              # Extracted dashboard KPIs, match cards & alerts panels
│   │   └── matches/                # Recovery stepper, Claimant Q&A, Finder gate & Pickup pass
│   ├── config/                     # Zero-hardcoded bounds, API endpoints, media policy, Firebase client & weights
│   ├── hooks/                      # Draft persistence & client state hooks
│   ├── services/                   # API guard, RSA-SHA256 JWT verifier, Gemini + prompts, Firestore REST, Blob & Sandbox
│   ├── types/                      # Shared domain TypeScript interfaces
│   └── utils/                      # Scoring, AES-256-GCM crypto, scrypt, prototype-safe JSON, CSRF/SSRF & theme utils
├── tests/                          # Automated unit, business-logic efficiency, HTTP route & security suites (52 tests)
├── Dockerfile                      # Multi-stage production container image
├── firestore.rules                 # Zero-trust Firestore security rules for reports, secrets & matches
└── next.config.ts                  # CSP, HSTS, X-Frame-Options & image/storage configuration
```

## Quality, Security, & Deployment Documentation

- [Architecture Overview](docs/architecture.md)
- [Deployment Guide (Docker / Cloud Run / Render / Vercel)](docs/deployment.md)
- [Code Quality Report](docs/code-quality-report.md)
- [Security Report](docs/security-report.md)
- [Testing & Coverage Report](docs/testing-report.md)
- [Accessibility Report (WCAG 2.1 AA)](docs/accessibility-report.md)

## CI/CD Pipeline

See [.github/workflows/ci.yml](.github/workflows/ci.yml) — executes `npm ci`, `npm run typecheck`, `npm run lint`, critical dependency audit (`npm audit --omit=dev --audit-level=critical`), `npm run test:coverage`, `npm run eval:matching`, `npm run build`, and `docker build`.
