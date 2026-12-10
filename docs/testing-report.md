# Testing & Benchmark Report — Oops! Found It

**Verification Date:** December 10, 2026  
**Test Runners:** Node.js Built-in Test Runner (`node --test --experimental-test-coverage`) & Playwright / Headless Chromium CDP

---

## 1. Automated Unit, Business-Logic & Security Tests

**Command:** `npm run test:coverage` (`node --test --experimental-test-coverage tests/*.test.mjs`)  
**Result:** **41 tests executed · 41 passed · 0 failed · 0 skipped** (`341.06ms` total coverage run)

| Suite File | Cases Verified | Focus Areas |
|---|---|---|
| `tests/business-logic.test.mjs` | 9 tests | Tokenization/stop-word filtering, substring stem overlap, missing visual fallback multiplier, category `"Other"` score, monotonic timeline decay (grace window + buckets), weighted score clamping, verification fallback verdicts (`likely_owner`/`uncertain`/`unlikely`), validation helpers, 500-pair linear matching benchmark |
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
| `src/utils/scoring.ts` | **100.00%** | 94.83% | 100.00% | Critical deterministic matching & evaluation engine |
| `src/utils/crypto.ts` | **100.00%** | 82.35% | 100.00% | Critical AES-256-GCM clue sealing cipher |
| `src/utils/logger.ts` | **100.00%** | 75.00% | 100.00% | Structured SHA-256 UID audit logger |
| `src/utils/theme.ts` | **100.00%** | 100.00% | 100.00% | Theme storage, OS resolution & toggle helpers |
| `src/config/demo.ts` | **100.00%** | 100.00% | 100.00% | Demo persona & sample-case payload factory |
| `src/config/limits.ts` | **100.00%** | 73.68% | 100.00% | Centralized bounds, endpoints & env parsing |
| `src/config/matching.ts` | **100.00%** | 50.00% | 100.00% | Matching weights, thresholds & `SCORING_CONFIG` |
| `src/utils/auth-helpers.ts` | **99.07%** | 86.67% | 100.00% | Auth formatting & demo crypto helpers |
| `src/utils/api-security.ts` | **98.80%** | 92.86% | 100.00% | CSRF Origin guard, UID hygiene & error redaction |
| `src/utils/validation.ts` | **98.62%** | 81.43% | 100.00% | SSRF allowlist, sanitization & magic bytes |
| `src/services/local-store.ts` | **97.47%** | 42.86% | 75.00% | Serialized JSON storage lock |
| `src/services/sandbox-handlers.ts` | **95.89%** | 72.86% | 91.30% | Extracted sandbox auth, CRUD, claim & verification handlers |
| `src/utils/password.ts` | **93.65%** | 77.78% | 100.00% | Scrypt + `timingSafeEqual` |
| `src/utils/rate-limit.ts` | **90.74%** | 85.71% | 83.33% | Sliding-window rate limit & bounded JSON |
| `src/services/storage.ts` | **85.54%** | 80.00% | 100.00% | Local upload path; cloud `@vercel/blob` branch skipped locally |
| `tests/helpers/ts-loader.mjs` | **97.44%** | 90.00% | 100.00% | TypeScript test loader helper |
| **All Exercised Files Total** | **97.27%** | **81.05%** | **95.88%** | Across all instrumented files above |

### Modules Outside Unit V8 Instrumentation
- **React Client Pages & UI Components (`src/app/**/*.tsx`, `src/components/**/*.tsx`):** Verified against a live `next start` production build using Playwright interactive E2E journeys and `axe-core` WCAG 2.1 AA audits across desktop (`1440px`) and mobile (`390px`) in both Light and Dark themes.
- **External Network Adapters (`src/services/gemini.ts`, `src/services/firestore-server.ts`, `src/services/auth-verify.ts`, `src/services/data-client/*`):** Core validation, scoring, encryption, and security functions are `95–100%` covered in Node unit tests; HTTP flows are verified live in local Sandbox mode. Live third-party cloud network retries remain gated behind live credentials.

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
