# Testing & Benchmark Report — Oops! Found It

**Verification Date:** December 11, 2026  
**Test Runners:** Node.js Built-in Test Runner (`node --test --experimental-test-coverage`) & Playwright / Headless Chromium CDP

---

## 1. Automated Unit, Business-Logic & Security Tests

**Command:** `npm run test:coverage` (`node --test --experimental-test-coverage tests/*.test.mjs`)  
**Result:** **32 consolidated suites/tests executed · 32 passed · 0 failed · 0 skipped**

| Suite File | Cases Verified | Focus Areas |
|---|---|---|
| `tests/business-logic.test.mjs` | 14 tests | Tokenization/stop-word filtering, substring stem overlap, missing visual fallback multiplier, `"Other"` category scoring, monotonic timeline decay, 5-factor separation, $O(n)$ constant per-pair efficiency (`250` vs `1,500` batches), zero-leak verification questions, partial-recall grading, Gemini prompt contracts, specialist object-recognition normalization (`Phone`/`Apparel`/`Logo`/`Other`), latest-listing sorting (`10:30 PM` before `10:00 PM`), chat matching/draft helpers & validation helpers |
| `tests/security-and-api.test.mjs` | 9 tests | AES-256-GCM tamper checks, `scrypt` & `timingSafeEqual`, SSRF & magic-byte validation, `isValidSandboxUid` & CSRF `validateSameOrigin`, prototype-pollution stripping & trusted IP headers, `guardApiRoute`, live RS256 Firebase JWT verification, `firestore-server` sandbox & REST loaders, mocked AI + deterministic Gemini paths, and direct HTTP testing across **all 10 API routes** (`/api/chat`, `/api/demo-auth`, `/api/seal-clues`, `/api/upload`, `/api/analyze-image`, `/api/local-media/[filename]`, `/api/match`, `/api/verify/questions`, `/api/verify/evaluate`, `/api/sandbox`) |
| `tests/sandbox.test.mjs` | 3 tests | Spoofed vs valid PNG magic-byte storage writes, concurrent local DB writes, end-to-end sandbox account, report privacy, matching, `5`-attempt cap, handoff approval & recovery lifecycle |
| `tests/config-and-ui.test.mjs` | 6 tests | `envInt` / `envFloat` override validation, weight summation & `timeBuckets` monotonicity invariants, Light/Dark theme resolution helpers, `buildSampleFoundCaseInput`, `getDemoShortDisplayName`, Firebase error formatting, `deriveDemoSecret`, structured PII-safe API logging & owner name redaction |

---

## 2. Measured Code Coverage (Exercised API Routes, Services, Config & Utils)

Coverage measured via Node's native V8 collector after the final edit (`npm run test:coverage`):

| Module | Line % | Branch % | Function % | Scope Note |
|---|---|---|---|---|
| `src/components/chat/chat-helpers.ts` | **96.00%** | 50.00% | 87.50% | Conversational matching & draft attribute builder |
| `src/services/api-guard.ts` | **100.00%** | 83.33% | 100.00% | Shared CSRF/Auth/Rate-Limit/JSON API guard |
| `src/services/gemini-prompts.ts` | **71.76%** | 75.00% | 83.33% | Prompt builders for chat, vision, match & verification |
| `src/app/api/chat/route.ts` | **87.10%** | 66.67% | 85.71% | Conversational chat & inline image identification route |
| `src/app/api/demo-auth/route.ts` | **100.00%** | 62.50% | 100.00% | Gated Demo Workspace capability endpoint |
| `src/app/api/seal-clues/route.ts` | **100.00%** | 54.55% | 50.00% | AES-256-GCM clue sealing & question endpoint |
| `src/utils/scoring.ts` | **100.00%** | 96.83% | 100.00% | Critical deterministic matching & evaluation engine |
| `src/utils/crypto.ts` | **100.00%** | 85.71% | 100.00% | Critical AES-256-GCM clue sealing cipher |
| `src/utils/logger.ts` | **100.00%** | 100.00% | 100.00% | Structured SHA-256 UID audit logger |
| `src/utils/theme.ts` | **100.00%** | 100.00% | 100.00% | Theme storage, OS resolution & toggle helpers |
| `src/config/demo.ts` | **100.00%** | 100.00% | 100.00% | Demo persona & sample-case payload factory |
| `src/config/limits.ts` | **100.00%** | 82.76% | 100.00% | Centralized bounds, endpoints & env parsing |
| `src/config/matching.ts` | **100.00%** | 50.00% | 100.00% | Matching weights, thresholds & `SCORING_CONFIG` |
| `src/utils/auth-helpers.ts` | **99.07%** | 87.50% | 100.00% | Auth formatting & demo crypto helpers |
| `src/utils/api-security.ts` | **98.91%** | 91.11% | 100.00% | CSRF Origin guard, UID hygiene, `no-store` & redaction |
| `src/utils/validation.ts` | **98.26%** | 79.79% | 100.00% | SSRF allowlist, sanitization & magic bytes |
| `src/services/local-store.ts` | **97.47%** | 47.06% | 75.00% | Serialized JSON storage lock |
| `src/services/firestore-server.ts` | **96.66%** | 71.91% | 100.00% | Sandbox & REST Firestore authoritative loaders |
| `src/services/sandbox-handlers.ts` | **96.10%** | 79.31% | 91.30% | Extracted sandbox auth, CRUD, claim & verification handlers |
| `src/utils/password.ts` | **93.65%** | 77.78% | 100.00% | Scrypt + `timingSafeEqual` |
| `src/app/api/local-media/[filename]/route.ts` | **92.59%** | 73.33% | 100.00% | Canonical local image server route |
| `src/services/auth-verify.ts` | **91.81%** | 58.33% | 100.00% | RS256 Firebase JWT verifier & sandbox caller checks |
| `src/utils/rate-limit.ts` | **91.47%** | 76.67% | 85.71% | Trusted IP, sliding-window rate limit & prototype-safe JSON |
| `src/app/api/verify/questions/route.ts` | **86.84%** | 66.67% | 50.00% | Cached & generated verification questions route |
| `src/app/api/analyze-image/route.ts` | **89.69%** | 78.57% | 50.00% | Vision attribute extraction & `INVALID_IMAGE` route |
| `src/app/api/match/route.ts` | **85.59%** | 56.67% | 58.33% | Candidate ranking & Gemini match evaluation route |
| `src/services/storage.ts` | **81.40%** | 50.00% | 100.00% | Local upload path; cloud `@vercel/blob` branch skipped locally |
| `src/services/gemini.ts` | **71.75%** | 45.38% | 90.00% | Gemini Vision, chat, hybrid scoring & verification fallbacks |
| `src/services/image-analysis-mapper.ts` | **88.41%** | 67.39% | 95.65% | Object classification normalizer & Firestore mapper |
| `src/app/api/sandbox/route.ts` | **78.81%** | 60.00% | 100.00% | Sandbox GET/POST/PATCH HTTP route handler |
| `src/app/api/upload/route.ts` | **77.03%** | 42.86% | 50.00% | Image upload endpoint (`400` spoofed content & `200` upload) |
| `src/app/api/verify/evaluate/route.ts` | **70.89%** | 37.50% | 66.67% | Server clue unsealing & advisory verification route |
| `tests/ts-loader.mjs` | **97.62%** | 91.67% | 100.00% | TypeScript & `next/server` test loader helper |
| **All Exercised Files Total** | **89.81%** | **71.06%** | **91.11%** | Across all 33 instrumented modules |

### Modules Outside Unit V8 Instrumentation
- **React Client Pages & UI Components (`src/app/**/*.tsx`, `src/components/**/*.tsx`):** Verified against a live `next start` production build using Playwright interactive E2E journeys and `axe-core` WCAG 2.1 AA audits across desktop (`1440px`) and mobile (`390px`) in both Light and Dark themes.
- **Client Adapters (`src/services/data-client/*`):** Exercised live in end-to-end browser flows against Firebase Auth / Cloud Firestore and Vercel Blob deployments.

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
