# Oops! Found It

An AI-powered Lost & Found platform that connects people who have lost belongings with finders through visual attribute extraction, explainable 5-factor matching, and privacy-preserving ownership verification.

## Core User Journey

`Report Lost Item -> Report Found Item -> AI Matching -> Ownership Verification -> Notification -> Item Recovery`

## Architecture & Tech Stack

- **Frontend, Observability & Server API:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4 (full-width accessible editorial canvas with Light & Dark themes), `@vercel/analytics/next`
- **Theme & Role Switching:** Persistent WCAG 2.1 AA Light/Dark theme system (`src/utils/theme.ts`, `src/components/layout/ThemeProvider.tsx`, CSS custom properties in `src/app/globals.css`) and Demo User 1 / Demo User 2 workspace testing (`src/services/demo-session.ts`, `src/components/layout/AuthProvider.tsx`)
- **Modular Feature Architecture:** Cleanly grouped components (`src/components/{chat,dashboard,layout,matches,report,tutorial,ui}`), shared domain data client (`src/services/data-client/{index,queries,reports,shared,verification}.ts`), extracted Gemini prompts (`src/services/gemini-prompts.ts`), unified API route guard (`src/services/api-guard.ts`), and decoupled sandbox handlers (`src/services/sandbox-handlers.ts`)
- **Accessibility:** Semantic HTML5 landmarks (`header`, `nav`, `main`, `search`, `section`, `article`, `aside`, `fieldset`, `ol`/`ul`, `footer`), Arrow Left/Right keyboard tab navigation, focus-trapped modals with focus restoration, keyboard `Escape` support, dual Light/Dark contrast compliance (`0` violations across `20` `axe-core` WCAG 2.1 AA scans), and `prefers-reduced-motion` support
- **AI Intelligence & Object Recognition:** Google Gemini API (`@google/genai`) via server-only Route Handlers (`/api/analyze-image`, `/api/match`, `/api/verify/*`) with strict factual object classification (`Phone`, `Apparel`, `Logo`, `Other`), `[PLACEHOLDER]` verification guards, auto-filling report form suggestions, bounded parallel batching, timeout protection, and a deterministic NLP fallback engine (`src/utils/scoring.ts`)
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

# 2. Run strict typecheck and zero-warning linter
npm run typecheck
npm run lint

# 3. Run unit, business-logic, route & efficiency tests (32/32 tests across 4 cohesive suites, 89.81% line coverage)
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
| `POST /api/chat` | Optional (Guest or signed-in) | Same-Origin, Rate limit, magic-byte & payload caps | Conversational Lost/Found assistant & inline image analysis |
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
├── docs/                           # PRD, architecture, deployment, quality, security, test & WCAG reports
├── public/                         # Brand vector assets
├── scripts/eval-matching.mjs       # Offline 16-case matching precision/recall benchmark
├── src/
│   ├── app/                        # Next.js 15 App Router pages & hardened Route Handlers (/api/*)
│   ├── components/
│   │   ├── chat/                     # Detective Assistant UI, chat-helpers, inline publish & photo attachment
│   │   ├── dashboard/                # Extracted dashboard KPIs, match cards & alerts panels
│   │   ├── layout/                   # Navbar, BrandLogo, ThemeProvider, AuthProvider & WelcomeTutorialModal
│   │   ├── matches/                  # Recovery stepper, Claimant Q&A, Finder gate & Pickup pass
│   │   ├── report/                   # Report fields, ImageUploadExtractor, CaseCard, Claim/Found modals & hooks
│   │   ├── tutorial/                 # Shared plain-English walkthrough steps & Tutorial guide data
│   │   └── ui/                       # Accessible PromptInputBox, RectangleButtons & WordmarkFooter
│   ├── config/                     # Zero-hardcoded bounds, API endpoints, media policy, Firebase & weights
│   ├── services/                   # API guard, RSA-SHA256 JWT verifier, Gemini, Firestore, Blob & Sandbox
│   ├── types.ts                    # Shared domain TypeScript interfaces
│   └── utils/                      # Scoring, AES-256-GCM crypto, scrypt, prototype-safe JSON, CSRF/SSRF & theme utils
├── tests/                          # Consolidated business-logic, security/API, sandbox & UI/config test suites
├── Dockerfile                      # Multi-stage production container image
├── firestore.rules                 # Zero-trust Firestore security rules for reports, secrets & matches
└── next.config.ts                  # CSP, HSTS, X-Frame-Options & image/storage configuration
```

## Quality, Security, & Deployment Documentation

- [Product Requirements Document (PRD)](docs/PRD.md)
- [Architecture Overview](docs/architecture.md)
- [Deployment Guide (Docker / Cloud Run / Render / Vercel)](docs/deployment.md)
- [Code Quality Report](docs/code-quality-report.md)
- [Security Report](docs/security-report.md)
- [Testing & Coverage Report](docs/testing-report.md)
- [Accessibility Report (WCAG 2.1 AA)](docs/accessibility-report.md)

## CI/CD Pipeline

See [.github/workflows/ci.yml](.github/workflows/ci.yml) — executes `npm ci`, `npm run typecheck`, `npm run lint`, critical dependency audit (`npm audit --omit=dev --audit-level=critical`), `npm run test:coverage`, `npm run eval:matching`, `npm run build`, and `docker build`.
