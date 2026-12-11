# Architecture Overview — Oops! Found It

## 1. High-Level System Architecture

**Oops! Found It** (`oops-found-it`) is a Next.js 15 App Router + TypeScript application supporting dual storage/auth backends (Firebase Auth + Cloud Firestore + Vercel Blob in cloud mode, or `scrypt` + AES-256-GCM + serialized local JSON store in Local Sandbox Mode), persistent Light/Dark theming, serialized Owner/Finder demo persona switching, and Google Gemini AI (`@google/genai`) with deterministic scoring and evaluation fallbacks.

```
Browser UI (Full-width App Router pages, Light/Dark Themes, WCAG 2.1 AA, @vercel/analytics)
  ├── src/components/layout/    -> Navbar, BrandLogo, ThemeProvider, AuthProvider, WelcomeTutorialModal
  ├── src/components/chat/      -> LostAndFoundChatbot, ChatMessageCards, ChatPublishPanel, AttachPhotoToItemBox, chat-helpers
  ├── src/components/report/    -> ReportDetailsFields, ImageUploadExtractor, DetectedObjectsPanel, CaseCard, ClaimModal, FoundResponseModal
  ├── src/components/tutorial/  -> Shared tutorialData walkthrough steps
  ├── src/components/ui/        -> PromptInputBox, RectangleButtons, WordmarkFooter
  ├── / (Editorial overview + Detective Chatbot + recent posts)
  ├── /auth (Email/Password, Google Sign-In, gated Demo Personas)
  ├── /explore (Live <search> filter, CaseCard/Table toggle, ClaimModal & FoundResponseModal)
  ├── /report/lost & /report/found (Photo upload -> AI object recognition & form auto-fill + 2+ clues)
  ├── /tutorial (First-visit & standalone plain-English walkthrough)
  ├── /dashboard -> src/components/dashboard/ (DashboardStats, MatchListCard, NotificationsPanel)
  └── /matches/[id] -> src/components/matches/ (RecoveryStepper, ClaimantVerificationCard, FinderReviewCard, RecoveryPassView)
          │
          ▼  (guardApiRoute: Origin/CSRF, Auth, Rate Limit, prototype-safe JSON, Cache-Control: no-store)
Next.js API Route Handlers (src/app/api/*)
  ├── /api/chat               -> Detective conversational intake + inline image identification
  ├── /api/upload             -> Magic-byte verification + Blob/local-disk adapter
  ├── /api/local-media/[file] -> Canonical path-prefix guard + CORP: same-origin
  ├── /api/analyze-image      -> SSRF URL check + Gemini Vision / timeout fallback
  ├── /api/seal-clues         -> AES-256-GCM clue sealing + question generation
  ├── /api/match              -> Bounded batch pre-scoring + Gemini hybrid ranking
  ├── /api/verify/questions   -> Authoritative match check + non-leaking questions
  ├── /api/verify/evaluate    -> Server clue unsealing + 5-attempt cap + advisory
  ├── /api/sandbox            -> Delegates CRUD/auth to src/services/sandbox-handlers.ts
  └── /api/demo-auth          -> Environment-gated demo capability discovery
          │
          ▼
Domain Services, Centralized Config & Pure Utilities
  ├── src/config/limits.ts       -> API_ENDPOINTS, bounds, rate limits, pagination, media & security policy
  ├── src/config/matching.ts     -> Weights, thresholds, SCORING_CONFIG, model defaults
  ├── src/utils/theme.ts         -> Pure Light/Dark preference resolution & storage helpers
  ├── src/utils/scoring.ts       -> O(n) tokenization, 5-factor scoring, fallback Q&A eval
  ├── src/utils/api-security.ts  -> CSRF Same-Origin, UID validation, no-store headers, redaction
  ├── src/utils/rate-limit.ts    -> Trusted platform IP, sliding-window cap, prototype-safe JSON
  ├── src/utils/crypto.ts        -> Production-fail-closed AES-256-GCM cipher helpers
  ├── src/utils/password.ts      -> Scrypt + crypto.timingSafeEqual
  ├── src/utils/validation.ts    -> SSRF host guard, magic bytes, PII redaction, clamping
  ├── src/services/api-guard.ts  -> Shared Route Handler middleware/guard wrapper
  ├── src/services/gemini-prompts.ts -> Structured Vision, matching, question & advisory prompts
  ├── src/services/data-client/  -> Focused query reads (queries.ts) & mutations (reports.ts)
  └── src/services/*             -> Auth JWT RS256 verification, Firestore REST, Gemini, storage
```

## 2. Core Architectural Decisions

1. **Unified API Route Guard (`src/services/api-guard.ts`) & Decoupled Sandbox Engine (`src/services/sandbox-handlers.ts`):**
   - Route handlers compose a single `guardApiRoute` helper for Same-Origin/CSRF verification, sliding-window rate limits, authenticated user lookup, bounded JSON parsing (`readBoundedJson`), and sanitized error serialization.
   - Local Sandbox business logic (`register`, `signIn`, report CRUD, verification submission, handoff status transitions) is isolated inside `src/services/sandbox-handlers.ts` so it executes and is tested independently of Next.js HTTP adapters (`src/app/api/sandbox/route.ts`).

1. **Concurrency-Safe Owner / Finder Switching (`src/components/layout/AuthProvider.tsx`, `src/services/demo-session.ts`):**
   - `AuthProvider` routes persona switches (`seeker` <-> `finder`) through a serialized promise queue (`switchQueueRef`), exposes `switchingPersona`, `switchError`, and `clearSwitchError`, treats selecting the already-active persona as an immediate no-op, and avoids hiding the switcher on secondary routes when demo mode is enabled.

2. **Zero-Flash Light & Dark Theme Architecture (`src/app/layout.tsx`, `src/app/globals.css`, `src/components/layout/ThemeProvider.tsx`):**
   - An inline pre-hydration script in `src/app/layout.tsx` inspects `localStorage` (`THEME_STORAGE_KEY`) and system `prefers-color-scheme`, setting `data-theme="light" | "dark"` before first paint alongside `suppressHydrationWarning`.
   - All surfaces, text, status alerts, borders, and form controls reference CSS variables in `:root` (warm ivory canvas) and `:root[data-theme="dark"]` (warm obsidian palette) plus shared `.ofi-*` utility classes.

4. **Centralized Configuration with Environment Overrides (`src/config/limits.ts`, `src/config/matching.ts`):**
   - Eliminates magic numbers across API routes, deterministic scoring, UI components, and client validation using `envInt()` and `envFloat()` parsers that fall back cleanly on malformed/out-of-range inputs.
   - Weight invariants (`visual + description + category + location + time = 1.0`) and monotonic time-decay buckets are verified via unit tests (`tests/config-limits.test.mjs`).

5. **Privacy-Preserving Ownership Verification (`src/utils/crypto.ts`, `/api/seal-clues`, `/api/verify/*`):**
   - Private finder clues are encrypted server-side with **AES-256-GCM** into `report_secrets/{id}` and completely omitted from public `reports` listings.
   - Production runtimes (`NODE_ENV === "production"`, excluding `next build`) fail closed unless `VERIFICATION_SECRET` (`>= 32` characters) is provided.
   - Automated answer checking returns **advisory only** confidence verdicts (`likely_owner` / `uncertain` / `unlikely`), capped at `SECURITY_LIMITS.maxVerificationAttempts` (`5` attempts), while manual Finder approval remains mandatory to unlock handoff instructions.

6. **Linear Matching Efficiency (`src/utils/scoring.ts`, `/api/match`):**
   - Deterministic 5-factor pre-scoring runs in `O(n)` per candidate pair using bounded token sets and cutoff filtering before sending only the top `MATCHING_THRESHOLDS.maxCandidatesToEvaluate` (`10`) candidates to Gemini in batches of `SECURITY_LIMITS.matchBatchConcurrency` (`4`) with `SECURITY_LIMITS.geminiPairTimeoutMs` (`12s`) timeouts.
