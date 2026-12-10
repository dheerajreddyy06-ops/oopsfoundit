# Testing & Benchmark Report — Oops! Found It

**Verification Date:** December 10, 2026  
**Test Runners:** Node.js Built-in Test Runner (`node --test --experimental-test-coverage`) & Playwright / Headless Chromium CDP

---

## 1. Automated Unit, Business-Logic & Security Tests

**Command:** `npm run test:coverage` (`node --test --experimental-test-coverage tests/*.test.mjs`)  
**Result:** **52 tests executed · 52 passed · 0 failed · 0 skipped** (`584.59ms` total coverage run)

| Suite File | Cases Verified | Focus Areas |
|---|---|---|
| `tests/business-logic.test.mjs` | 9 tests | Tokenization/stop-word filtering, substring stem overlap, missing visual fallback multiplier, category `"Other"` score, monotonic timeline decay (grace window + buckets), weighted score clamping, verification fallback verdicts (`likely_owner`/`uncertain`/`unlikely`), validation helpers, 500-pair linear matching benchmark |
| `tests/business-logic-efficiency.test.mjs` | 5 tests | Constant linear $O(n)$ per-pair benchmark across 250 vs 1,500 candidate pairs, weight sum `1.0` & `[0, 1]` bounds, zero-leak deterministic verification questions, partial-recall grading invariants, Gemini prompt role-separation contracts |
| `tests/api-routes-and-guard.test.mjs` | 6 tests | `guardApiRoute` (`403`/`401`/`429`/`400`), prototype-pollution key stripping & trusted IP priority, live RS256 Firebase JWT signature + expiry validation with mocked certs, `firestore-server` sandbox & REST loaders, mocked Gemini AI + fallback branches, HTTP Route Handlers (`/api/demo-auth`, `/api/seal-clues`, `/api/analyze-image`, `/api/local-media/[filename]`, `/api/verify/questions`, `/api/sandbox`) |
| `tests/theme-and-demo.test.mjs` | 8 tests | Light/Dark theme persistence & toggle helpers (`src/utils/theme.ts`), `buildSampleFoundCaseInput`, `formatAuthError` codes, non-WebCrypto `deriveDemoSecret`, structured JSON API logging (`logApiEvent`), malformed `scrypt` rejection & rate-limit windows, JPEG/WebP & invalid size handling, `formatPublicOwnerName` demo label formatting |
| `tests/api-security.test.mjs` | 5 tests | `isValidSandboxUid` traversal/control guards, `validateSameOrigin` CSRF/Origin/`Sec-Fetch-Site`/`ALLOWED_ORIGINS`, `sealClues` fail-closed check in production runtime without `VERIFICATION_SECRET`, `createSafeErrorBody` exception redaction & SHA-256 `uidHash` logging, `readBoundedJson` & `getClientIp` |
| `tests/security.test.mjs` | 5 tests | AES-256-GCM round-trip & tamper rejection, `scrypt` salt uniqueness & mismatch checks, SSRF URL allowlist, JPEG/PNG/WebP magic-byte enforcement, PII name minimization & rate limiter cap |
| `tests/matching.test.mjs` | 3 tests | Configurable weights sum = `1.0`, 5-factor candidate separation above `candidateMin`, multi-week timeline decay |
| `tests/auth-helpers.test.mjs` | 3 tests | Firebase error mapping, safe JSON recovery, deterministic PBKDF2 demo credential derivation |
| `tests/verification.test.mjs` | 3 tests | Verification fallback partial recall grading, `FIELD_LIMITS` clamping, local date normalization & category mapping |
| `tests/config-limits.test.mjs` | 2 tests | `envInt` / `envFloat` override validation, weight summation invariant (`1.0`), coverage factor invariant (`1.0`), monotonic `timeBuckets`, configured endpoints & security constants |
| `tests/sandbox-store.test.mjs` | 2 tests | Spoofed vs valid PNG magic-byte storage writes, serialized concurrent local DB writes |
| `tests/sandbox-handlers.test.mjs` | 1 test (lifecycle) | End-to-end sandbox account registration, credential failure (`401`), private clue sanitization on public reads, report matching, verification `5`-attempt cap, handoff approval & recovery completion |

---

## 2. Measured Code Coverage (Exercised Domain, Security & Sandbox Modules)

Coverage measured via Node's native V8 collector after the final edit (`npm run test:coverage`):

| Module | Line % | Branch % | Function % | Scope Note |
|---|---|---|---|---|
| `src/services/api-guard.ts` | **100.00%** | 83.33% | 100.00% | Shared CSRF/Auth/Rate-Limit/JSON API guard |
| `src/services/gemini-prompts.ts` | **100.00%** | 75.00% | 100.00% | Prompt builders for vision, match & verification |
| `src/app/api/demo-auth/route.ts` | **100.00%** | 62.50% | 100.00% | Gated Demo Workspace capability endpoint |
| `src/app/api/seal-clues/route.ts` | **100.00%** | 54.55% | 50.00% | AES-256-GCM clue sealing & question endpoint |
| `src/utils/scoring.ts` | **100.00%** | 94.83% | 100.00% | Critical deterministic matching & evaluation engine |
| `src/utils/crypto.ts` | **100.00%** | 82.35% | 100.00% | Critical AES-256-GCM clue sealing cipher |
| `src/utils/logger.ts` | **100.00%** | 100.00% | 100.00% | Structured SHA-256 UID audit logger |
| `src/utils/theme.ts` | **100.00%** | 100.00% | 100.00% | Theme storage, OS resolution & toggle helpers |
| `src/config/demo.ts` | **100.00%** | 100.00% | 100.00% | Demo persona & sample-case payload factory |
| `src/config/limits.ts` | **100.00%** | 73.68% | 100.00% | Centralized bounds, endpoints & env parsing |
| `src/config/matching.ts` | **100.00%** | 50.00% | 100.00% | Matching weights, thresholds & `SCORING_CONFIG` |
| `src/utils/auth-helpers.ts` | **99.07%** | 86.67% | 100.00% | Auth formatting & demo crypto helpers |
| `src/utils/api-security.ts` | **98.91%** | 90.91% | 100.00% | CSRF Origin guard, UID hygiene, `no-store` & redaction |
| `src/utils/validation.ts` | **98.62%** | 82.19% | 100.00% | SSRF allowlist, sanitization & magic bytes |
| `src/services/local-store.ts` | **97.47%** | 50.00% | 75.00% | Serialized JSON storage lock |
| `src/services/sandbox-handlers.ts` | **96.32%** | 79.07% | 91.30% | Extracted sandbox auth, CRUD, claim & verification handlers |
| `src/services/firestore-server.ts` | **95.22%** | 67.47% | 94.44% | Sandbox & REST Firestore authoritative loaders |
| `src/utils/password.ts` | **93.65%** | 77.78% | 100.00% | Scrypt + `timingSafeEqual` |
| `src/app/api/local-media/[filename]/route.ts` | **92.59%** | 73.33% | 100.00% | Canonical local image server route |
| `src/services/auth-verify.ts` | **91.81%** | 58.33% | 100.00% | RS256 Firebase JWT verifier & sandbox caller checks |
| `src/utils/rate-limit.ts` | **91.47%** | 79.31% | 85.71% | Trusted IP, sliding-window rate limit & prototype-safe JSON |
| `src/app/api/verify/questions/route.ts` | **86.84%** | 66.67% | 50.00% | Cached & generated verification questions route |
| `src/services/storage.ts` | **86.05%** | 80.00% | 100.00% | Local upload path; cloud `@vercel/blob` branch skipped locally |
| `src/app/api/analyze-image/route.ts` | **85.92%** | 81.82% | 50.00% | Vision attribute extraction route |
| `src/services/gemini.ts` | **79.26%** | 58.62% | 100.00% | Gemini Vision, hybrid scoring & verification fallbacks |
| `src/app/api/sandbox/route.ts` | **78.81%** | 57.14% | 100.00% | Sandbox GET/POST/PATCH HTTP route handler |
| `tests/helpers/ts-loader.mjs` | **97.62%** | 91.67% | 100.00% | TypeScript & `next/server` test loader helper |
| **All Exercised Files Total** | **94.13%** | **76.41%** | **94.70%** | Across all 27 instrumented server, route & utility modules above |

### Modules Outside Unit V8 Instrumentation
- **React Client Pages & UI Components (`src/app/**/*.tsx`, `src/components/**/*.tsx`):** Verified against a live `next start` production build using Playwright interactive E2E journeys and `axe-core` WCAG 2.1 AA audits across desktop (`1440px`) and mobile (`390px`) in both Light and Dark themes.
- **Live Cloud Adapters & Remaining Routes (`/api/upload`, `/api/match`, `/api/verify/evaluate`, `src/services/data-client/*`):** Exercised live in end-to-end server/browser flows; cloud network retries against live Vertex/Firebase endpoints are verified on Vercel deployments.

---

## 3. Matching Algorithm Benchmark Evaluation

**Command:** `npm run eval:matching` (`node scripts/eval-matching.mjs`)  
**Dataset:** 16 realistic lost/found case pairs (`8` true pairs with typos/venue variance/partial photos, `8` negative distractors)

- **Confusion Matrix:** `TP = 8`, `FP = 0`, `TN = 8`, `FN = 0`
- **Precision:** `100.0%` · **Recall:** `100.0%` · **F1 Score:** `100.0%`
- **Score Distribution:** True Match Mean = `0.762` · True Non-Match Mean = `0.219` · **Separation Gap = `0.544`**

---

## 4. End-to-End Integration & Browser Verification

Verified live against `next start` (`http://localhost:3000`):
1. **Light / Dark Theme & Persistence:** Toggled between Light (`rgb(250, 248, 244)`) and Dark (`rgb(18, 19, 17)`) via the Navbar toggle, confirmed reload persistence via `data-theme`, and toggled back cleanly on both desktop and mobile (`overflowX: false`).
2. **Smooth Owner <-> Finder Role Switching:** Switched from unauthenticated -> Finder (`Welcome back, Maya (Finder mode)`) -> Owner (`Welcome back, Alex (Owner mode)`) from Navbar, Dashboard, and `/matches/[id]` without silent failures or stale feedback/error state.
3. **Full Two-Party Recovery Flow:** Seeded demo cases, posted Found item with sealed private clue, claimed item via focus-trapped `ClaimModal` on `/explore`, submitted claimant verification answers, switched to Finder via `Switch to Demo Finder to review →`, approved ownership, and marked item returned (`0` console errors, `0` page errors).
4. **Cross-Account Permission Guard & Recovery Flow:** Verified against a match belonging to an external Firebase Finder account that fake `Switch to Demo Finder` buttons are hidden (displaying the counterparty account label instead) and switching via Navbar clears stale match state cleanly into `"Access restricted for this account"` with working `Switch back to Owner (Alex)` recovery (`0` console errors, `0` page errors).
5. **Dual Light/Dark WCAG 2.1 AA Scan (`axe-core`):** Re-verified after the final edits -> **20/20 scans (`0` violations, `0` incomplete)** across Desktop Light/Dark and Mobile Light/Dark.
