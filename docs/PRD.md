# Product Requirements Document (PRD)
## Oops! Found It — AI-Powered Lost & Found Platform

---

## 1. Document Control & Executive Summary

| Field | Locked Specification |
|---|---|
| **Product Name** | Oops! Found It (formerly *The Lost & Found Detective*) |
| **Document Version** | 1.1 (Rebranded & Security-Hardened) |
| **Date** | December 10, 2026 |
| **Target Sprint Tier** | Hackathon Sprint (Full P0 + Core P1; P2 Explicitly Deferred) |
| **Frontend & Server** | Next.js 15 (App Router, TypeScript, Tailwind CSS v4) on Vercel |
| **Authentication & Database** | Firebase Authentication (scrypt-hashed) + Cloud Firestore + `report_secrets` clue isolation |
| **Media Storage** | Vercel Blob behind `src/services/storage.ts` adapter (with local fallback in dev) |
| **AI Engine** | Google Gemini API (`gemini-3.5-flash-lite`) strictly via server-side Route Handlers |
| **Design Direction** | Reclaim Editorial Design System (`#FAF8F4` ivory, `#2D4A3E` sage, `#B85D43` terracotta, Newsreader + Plus Jakarta Sans + Source Code Pro) + Yellow Pin Brand Logo |
| **Verification Tools** | Playwright MCP (Desktop & Mobile E2E) + Chrome DevTools MCP (Console, Network, A11y) + Offline Matching Benchmark (`npm run eval:matching`) |
| **Repository Constraint** | Strict `< 10 MB` GitHub repository limit; environment variables only for all secrets |

### Problem Statement

Every day across cities, campuses, cafes, parks, and transit hubs, personal belongings are lost and found by strangers with no intelligent bridge between them. Existing lost-and-found channels—fragmented social posts, physical lost-and-found desks, and static bulletin boards—suffer from three critical failures:

1. **Unstructured Reporting:** Finders and seekers describe the same object differently, making keyword search unreliable.
2. **Manual Matching Bottleneck:** Humans cannot efficiently cross-reference dozens of photos, vague descriptions, locations, and timestamps.
3. **Unsafe Ownership Claims:** Publicly posting identifying details invites fraudulent claims, while withholding all details prevents legitimate owners from recognizing their item.

### Product Vision & Core Value Loop

**Oops! Found It** is an AI-powered, privacy-preserving lost-and-found web application that automates visual attribute extraction, cross-references lost and found reports with transparent confidence scoring, and protects item handoff through private finder-held verification clues and human-in-the-loop approval. All user credentials are masked on input and hashed via Firebase Authentication (server-side scrypt) or `crypto.scryptSync` + `timingSafeEqual` in Local Sandbox Mode, with PBKDF2-derived demo credentials (zero plaintext passwords stored in browser storage).

**Core End-to-End Value Loop:**

`Report Lost Item → Report Found Item → AI Matching → Ownership Verification → Notification → Item Recovery`

---

## 2. Target Domain & User Personas

### Target Domain: General City & Community

The platform is designed for broad community use across **campuses, cafes, transit stations, parks, co-working spaces, and public venues**.

- **Universal Item Categories:**
  - `Electronics`
  - `Wallets & Bags`
  - `Keys`
  - `Documents & IDs`
  - `Jewelry & Accessories`
  - `Clothing`
  - `Other`
- **Structured Location Model:** Every report captures both a **General Area / Neighborhood / Venue** (e.g., `"Central Station"`, `"Downtown Blue Bottle Cafe"`) and a **Specific Landmark / Spot** (e.g., `"Platform 3 bench near south escalator"`), enabling fair geographic comparison without requiring paid map APIs.

### User Personas

| Persona | Goal | Key Pain Point Solved |
|---|---|---|
| **Seeker (Lost-Item Owner)** | Recover a lost belonging quickly without sifting through hundreds of unrelated posts. | AI extracts attributes from their photo/description, ranks top matches with plain-English reasons, and guides them through ownership verification. |
| **Finder** | Return a found item to its rightful owner safely without exposing personal contact details to scammers. | Holds 1–3 private clues hidden from public view; reviews AI-assisted verification evaluations and manually approves handoff only when satisfied. |
| **Hackathon Judge / Evaluator** | Verify the full end-to-end AI workflow live in under 3 minutes without friction. | Uses the gated **Demo Workspace** switcher (`Demo Seeker` / `Demo Finder`) and optional **Load Sample Cases** action backed by real Firestore records and real Gemini inference. |

---

## 3. Locked Feature Scope & Acceptance Criteria

### P0 — Essential Features (Must Ship)

#### P0.1 Authentication & Judge Demo Workspace
- **User Auth:** Firebase Authentication supporting **Email/Password** registration & sign-in and **Google Sign-In**.
- **Judge Demo Workspace (`/api/demo-auth`):**
  - Strictly gated by server environment variable `ENABLE_DEMO_ACCOUNTS=true`.
  - Uses Firebase Admin SDK (`createCustomToken`) to mint real Firebase Auth sessions for `demo-seeker` and `demo-finder` personas—**zero hardcoded passwords** in client or server code.
  - Clearly labeled in the UI as **Demo Workspace** so evaluators can switch between Seeker and Finder perspectives seamlessly.
  - Optional **"Load Sample Cases"** button (`/api/seed-demo`) populates realistic city/community lost and found reports in Firestore and triggers real Gemini attribute extraction and matching.

#### P0.2 Lost Item Reporting
- Form fields:
  - Item Title (required)
  - Category (required, from universal category list)
  - Description (required)
  - Photograph Upload (validated image type/size; uploaded to Vercel Blob via `/api/upload`)
  - **Gemini Auto-Extracted Visual Attributes** (triggered on upload via `/api/analyze-image`: primary colors, material, brand/model cues, distinguishing marks, suggested category, summary) — **editable by the user** before final submission
  - Date & Time Lost (required)
  - General Location + Specific Landmark (required)
- On submit: saves report to Firestore (`reports` collection, `type: "lost"`), then triggers `/api/match` against active `found` reports.

#### P0.3 Found Item Reporting
- Form fields:
  - Same core fields as Lost Item Reporting (`type: "found"`), including editable Gemini visual attribute extraction.
  - **Private Finder-Held Verification Clues (1–3 clues, required):** Hidden identifying details not visible in the public listing (e.g., *"Lock screen wallpaper is a golden retriever"*, *"Inside zippered pocket contains a red library card"*). Stored exclusively in `reports/{reportId}/private/verification`.
  - **Optional Handoff Contact Note:** Pickup/contact instructions stored privately in `reports/{reportId}/private/verification` and unlocked **only** after the finder manually approves a match.
- On submit: saves public report + restricted private verification doc, then triggers `/api/match` against active `lost` reports.

#### P0.4 Two-Stage Hybrid AI Matching Engine
- **Stage 1 (On Upload):** `/api/analyze-image` invokes `gemini-3.5-flash-lite` to extract structured JSON visual attributes and a concise visual summary.
- **Stage 2 (On Report Submit or Manual Re-Match):** `/api/match` filters opposite-type active reports, computes configurable weighted sub-scores (`src/config/matching.ts`), and calls `gemini-3.5-flash-lite` on top candidates to produce semantic similarity reasoning, a calibrated confidence score (`0.00–1.00`), and a clear human-readable explanation.
- **Deterministic Fallback Mode:** If `GEMINI_API_KEY` is missing, quota-limited, or errors out, the engine seamlessly executes deterministic weighted scoring (token overlap, category match, location token overlap, time proximity) and attaches `mode: "deterministic-fallback"` so the UI displays a transparent **Fallback Mode** badge rather than faking AI output.

#### P0.5 Match Results & Explanations UI
- Displays ranked candidate matches with:
  - Overall confidence percentage and tier badge (`High Confidence` ≥ `75%`, `Potential Match` ≥ `45%`)
  - Sub-score breakdown (Visual, Description, Category, Location, Time)
  - Plain-English AI explanation (or clearly labeled Fallback explanation)
  - Engine mode badge (`Gemini AI` vs. `Deterministic Fallback`)
  - Direct CTA to initiate or review Ownership Verification

#### P0.6 Privacy-Preserving Ownership Verification & Recovery
- **Question Generation (`/api/verify/questions`):** When a claimant requests verification on a match, the server reads the finder's private clues from `reports/{foundReportId}/private/verification` and prompts Gemini to generate **2–3 safe verification questions** that test ownership **without leaking the hidden answers**.
- **Claim Submission & Advisory Evaluation (`/api/verify/evaluate`):** The claimant submits answers. Gemini evaluates the answers against the private clues and produces an **advisory match assessment** (`advisoryScore`, `advisoryVerdict`, `reasoningSummary`).
- **Mandatory Human Confirmation Gate (`/api/verify/decision`):**
  - AI **never** auto-approves ownership or discloses contact details.
  - The finder receives an in-app notification, reviews the claimant's answers alongside Gemini's advisory assessment, and clicks **Approve Ownership** or **Reject Claim**.
  - On **Approve**: match status becomes `verified`, private handoff contact instructions are unlocked for the verified seeker, and the **Mark as Recovered** action becomes available.
  - On **Mark as Recovered**: match transitions to `recovered`, and both linked lost and found reports update to `recovered` so they no longer appear in active matching.

#### P0.7 User Dashboard
- Unified workspace displaying:
  - **My Lost Reports** (status, match counts, quick link to matches)
  - **My Found Reports** (status, incoming verification requests requiring review)
  - **Potential Matches** (ranked matches across user's reports)
  - **Verification Queue** (pending actions for both claimant and finder)
  - **Recovery History** (verified & recovered items)

---

### P1 — Important Features (In Scope for This Sprint)

- **In-App Notification System:** Real-time or reactive notification feed + unread badge in header for:
  - New potential match detected
  - Verification requested / answers submitted
  - Ownership approved or rejected
  - Item marked as recovered
- **Explore / Search & Filter Catalog:** Browse active lost and found reports with keyword search, report type tabs (`All`, `Lost`, `Found`), category filter pills, and status filter (`Active`, `Matched`, `Recovered`).
- **Match Review & Recovery Status Tracking:** Dedicated Match Detail page (`/matches/[id]`) showing full side-by-side comparison, step progress stepper, verification Q&A log, and recovery confirmation controls.
- **Responsive Mobile & Desktop Layouts:** Mobile-first responsive navigation (collapsible drawer / bottom action bar on small screens) and multi-column desktop layouts verified at both desktop (`1440×900`) and mobile (`390×844`) viewports.

---

### P2 — Optional Enhancements (Explicitly Deferred)

Do **not** implement P2 features during the core P0+P1 sprint:
- AI-powered conversational detective chatbot
- Interactive geographic map view
- External email/SMS notifications
- Vector embedding visual similarity search
- n8n workflow automation webhooks

---

## 4. End-to-End User Journey & State Machines

### Complete Lost-to-Recovery Lifecycle

```mermaid
flowchart TD
    A["Seeker or Finder Signs In (Email, Google, or Demo Workspace)"] --> B["Upload Item Photo"]
    B --> C["Gemini API Extracts Visual Attributes (Editable by User)"]
    C --> D{"Report Type?"}
    D -->|"Lost Item"| E["Save Public Lost Report in Firestore"]
    D -->|"Found Item"| F["Enter 1-3 Private Clues + Handoff Note"]
    F --> G["Save Public Found Report + Restricted Private Subcollection"]
    E --> H["Run Two-Stage Hybrid Matching Engine"]
    G --> H
    H --> I["Rank Candidate Matches with Confidence Score and Explanation"]
    I --> J["Notify Seeker and Finder In-App"]
    J --> K["Claimant Requests Verification"]
    K --> L["Server Generates Safe Questions from Private Clues"]
    L --> M["Claimant Submits Answers"]
    M --> N["Gemini Evaluates Answers (Advisory Only)"]
    N --> O["Finder Reviews Answers + Advisory Summary"]
    O --> P{"Finder Manual Decision"}
    P -->|"Reject"| Q["Status: Rejected (Private Clues & Contact Stay Hidden)"]
    P -->|"Approve"| R["Status: Verified (Unlock Handoff Instructions)"]
    R --> S["Physical Hand-Off Completed"]
    S --> T["Mark as Recovered (Match & Reports Updated)"]
```

### Match Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> candidate: Match score >= 0.45
    candidate --> verification_requested: Claimant starts verification
    verification_requested --> verification_submitted: Claimant submits answers
    verification_submitted --> verified: Finder manually approves
    verification_submitted --> rejected: Finder manually rejects
    rejected --> verification_requested: New claimant attempt (if allowed)
    verified --> recovered: Finder or Seeker confirms hand-off
    recovered --> [*]
```

---

## 5. System Architecture & API Contracts

### Technology Architecture

```mermaid
flowchart LR
    U["Browser Client (Next.js App Router + Tailwind CSS)"] -->|"Firebase Auth SDK"| FA["Firebase Authentication"]
    U -->|"Authenticated Reads / UI State"| FS["Cloud Firestore"]
    U -->|"POST /api/upload"| API["Next.js Server Route Handlers (Vercel)"]
    API -->|"Store Image"| VB["Vercel Blob (via storage.ts adapter)"]
    API -->|"Vision & Text Prompts (GEMINI_API_KEY)"| GM["Google Gemini API (gemini-3.5-flash-lite)"]
    API -->|"Firebase Admin SDK (Verify ID Token, Read Private Clues, Mint Demo Tokens)"| FS
    API -->|"Mint Custom Auth Tokens"| FA
```

### Repository Structure (Strict `< 10 MB` Budget)

```text
lost-and-found-detective/
├── src/
│   ├── app/
│   │   ├── page.tsx                  # Landing page & active recovery overview
│   │   ├── auth/page.tsx             # Sign in, Register, Google Sign-In, Demo Workspace
│   │   ├── report/
│   │   │   ├── lost/page.tsx         # Lost item reporting form + AI photo extractor
│   │   │   └── found/page.tsx        # Found item form + private clues + handoff note
│   │   ├── explore/page.tsx          # Search, category & status filtering
│   │   ├── dashboard/page.tsx        # User reports, matches, verification queue, notifications
│   │   ├── matches/[id]/page.tsx     # Match detail, explanations, verification & recovery
│   │   └── api/
│   │       ├── upload/route.ts       # Image validation + Vercel Blob upload
│   │       ├── analyze-image/route.ts# Gemini Vision structured attribute extraction
│   │       ├── match/route.ts        # Configurable weighted + Gemini candidate matching
│   │       ├── verify/
│   │       │   ├── questions/route.ts# Generate safe questions from private clues
│   │       │   ├── evaluate/route.ts # Advisory-only answer evaluation
│   │       │   └── decision/route.ts # Finder manual approve/reject & mark recovered
│   │       ├── demo-auth/route.ts    # Gated custom token minting for Demo Seeker/Finder
│   │       └── seed-demo/route.ts    # Optional sample case loader into Firestore
│   ├── components/                   # Reusable Casefile UI components
│   ├── config/
│   │   ├── matching.ts               # Configurable weights, thresholds & categories
│   │   └── firebase-client.ts        # Env-driven Firebase client initialization
│   ├── services/
│   │   ├── firebase-admin.ts         # Server-only Firebase Admin SDK singleton
│   │   ├── gemini.ts                 # Server-only Gemini client + deterministic fallback
│   │   ├── storage.ts                # Storage adapter (Vercel Blob primary; Firebase Storage optional)
│   │   └── notifications.ts          # In-app notification helper
│   └── utils/
│       ├── scoring.ts                # Deterministic sub-score calculators & text normalizers
│       └── validation.ts             # Input & image validation helpers
├── public/                           # Minimal SVG icons / lightweight brand assets only
├── firestore.rules                   # Authored via firestore-rules-author subagent
├── .env.example                      # Documented environment variable template
├── .gitignore                        # Excludes node_modules, .next, .env*, logs, caches
├── PRD.md                            # This Product Requirements Document
└── README.md                         # Setup, architecture, and deployment guide
```

### Server API Route Contracts

All mutating or privileged API routes verify the Firebase ID Token from `Authorization: Bearer <token>` via Firebase Admin SDK.

| Endpoint | Method | Auth | Request Payload | Response / Behavior | Fallback Behavior |
|---|---|---|---|---|---|
| `/api/upload` | `POST` | Firebase User | `multipart/form-data` (`file`: PNG/JPEG/WebP, max 5 MB) | Validates MIME & size; stores via `src/services/storage.ts` (Vercel Blob); returns `{ url, pathname, size }`. | Returns clear `400/500` JSON error; client allows reporting without photo if desired or retries. |
| `/api/analyze-image` | `POST` | Firebase User | `{ imageUrl }` or `{ base64Data, mimeType }` | Calls `gemini-3.5-flash-lite` structured JSON extraction for `{ suggestedCategory, colors, material, brandOrModel, distinguishingMarks, summary, mode }`. | Returns `{ mode: "deterministic-fallback", ...emptyEditableDefaults }` with notice so user can fill fields manually. |
| `/api/match` | `POST` | Firebase User | `{ reportId }` | Fetches source report + opposite-type `active` reports, runs weighted filter + Gemini pair analysis, writes/updates `matches` & `notifications`, returns ranked matches. | Runs deterministic weighted scoring (`mode: "deterministic-fallback"`) with clear factor-by-factor explanation. |
| `/api/verify/questions` | `POST` | Firebase User (Claimant) | `{ matchId }` | Reads `reports/{foundId}/private/verification`, prompts Gemini to generate 2–3 non-leaking questions, saves to `matches/{id}`, sets `verification_requested`. | Formats finder's private clue prompts into generic safe questions using template rules without exposing clue values. |
| `/api/verify/evaluate` | `POST` | Firebase User (Claimant) | `{ matchId, answers: string[] }` | Evaluates answers against private clues via Gemini (`advisoryScore`, `advisoryVerdict`, `reasoningSummary`), sets `verification_submitted`, notifies finder. | Performs keyword/token similarity check (`advisoryMode: "deterministic-fallback"`) and forwards answers directly for finder manual review. |
| `/api/verify/decision` | `POST` | Firebase User (Finder or Participant for Recovery) | `{ matchId, action: "approve" \| "reject" \| "recover", note? }` | Verifies caller role; updates `matches/{id}` (`verified`, `rejected`, or `recovered`); on `approve`, copies handoff note to restricted match field for claimant; updates reports on `recover`; creates notifications. | Deterministic state transition (no AI dependency). |
| `/api/demo-auth` | `POST` | Public when `ENABLE_DEMO_ACCOUNTS=true` | `{ persona: "seeker" \| "finder" }` | Ensures demo user profile exists, mints Firebase custom token via Admin SDK, returns `{ customToken, persona }`. Returns `403` if disabled. | N/A (returns explicit error if Admin SDK env vars are missing). |
| `/api/seed-demo` | `POST` | Firebase User (when `ENABLE_DEMO_ACCOUNTS=true`) | `{ reset?: boolean }` | Seeds realistic lost/found cases (with private clues) in Firestore and runs real `/api/match` pipeline. | Uses deterministic fallback matching if Gemini key is absent. |

---

## 6. Data Model & Firestore Security Rules

### Firestore Collections

#### 1. `users/{uid}`
- `uid: string`
- `displayName: string`
- `email: string`
- `photoURL: string | null`
- `isDemo: boolean`
- `createdAt: Timestamp`

#### 2. `reports/{reportId}` (Publicly Readable Active/Recovered Listing)
- `id: string`
- `type: "lost" | "found"`
- `ownerId: string` (`uid`)
- `ownerName: string`
- `title: string`
- `category: "Electronics" | "Wallets & Bags" | "Keys" | "Documents & IDs" | "Jewelry & Accessories" | "Clothing" | "Other"`
- `description: string`
- `imageUrl: string | null`
- `extractedAttributes: { colors: string[]; material: string; brandOrModel: string; distinguishingMarks: string[]; summary: string; extractionMode: "gemini-ai" | "manual" | "deterministic-fallback" }`
- `eventDate: string` (ISO timestamp of when lost/found)
- `locationArea: string`
- `locationLandmark: string`
- `status: "active" | "matched" | "recovered"`
- `createdAt: Timestamp`
- `updatedAt: Timestamp`

#### 3. `reports/{reportId}/private/verification` (Strictly Private Subcollection)
- `ownerId: string`
- `clues: Array<{ promptHint: string; expectedDetail: string }>` (1–3 items, **never** exposed in public queries)
- `handoffInstructions: string` (optional contact/pickup details, **never** exposed until `verified`)
- `updatedAt: Timestamp`

#### 4. `matches/{matchId}`
- `id: string`
- `lostReportId: string`
- `foundReportId: string`
- `lostOwnerId: string`
- `foundOwnerId: string`
- `confidenceScore: number` (`0.00–1.00`)
- `subScores: { visual: number; description: number; category: number; location: number; time: number }`
- `explanation: string`
- `matchingMode: "gemini-ai" | "deterministic-fallback"`
- `status: "candidate" | "verification_requested" | "verification_submitted" | "verified" | "rejected" | "recovered"`
- `verificationQuestions: string[]`
- `claimantAnswers: string[]`
- `advisoryEvaluation: { score: number; verdict: "likely_owner" | "uncertain" | "unlikely"; summary: string; mode: "gemini-ai" | "deterministic-fallback" } | null`
- `finderDecisionNote: string | null`
- `unlockedHandoffInstructions: string | null` (populated **only** on server when Finder clicks **Approve**)
- `createdAt: Timestamp`
- `updatedAt: Timestamp`

#### 5. `notifications/{notificationId}`
- `id: string`
- `userId: string` (recipient `uid`)
- `type: "match_found" | "verification_requested" | "verification_submitted" | "verification_approved" | "verification_rejected" | "item_recovered"`
- `title: string`
- `body: string`
- `relatedMatchId: string | null`
- `relatedReportId: string | null`
- `read: boolean`
- `createdAt: Timestamp`

### Firestore Security Rules Boundaries

*(To be authored by the `firestore-rules-author` specialist subagent during Phase 4)*

1. **`users/{uid}`:** Read/write allowed only if `request.auth != null && request.auth.uid == uid`.
2. **`reports/{reportId}`:** Publicly readable (`allow read: if true`) so Explore works seamlessly; `create` requires `request.auth != null && request.resource.data.ownerId == request.auth.uid`; `update`/`delete` restricted to `resource.data.ownerId == request.auth.uid`.
3. **`reports/{reportId}/private/{docId}`:** **Zero public read access.** Only readable/writable by the parent report's `ownerId == request.auth.uid` (and server-side Firebase Admin SDK).
4. **`matches/{matchId}`:** Readable **only** by participants (`resource.data.lostOwnerId == request.auth.uid || resource.data.foundOwnerId == request.auth.uid`). Client writes blocked or strictly constrained so status transitions, advisory evaluations, and `unlockedHandoffInstructions` are enforced via authenticated server Route Handlers.
5. **`notifications/{notificationId}`:** Readable and updatable (`read` flag only) strictly by `resource.data.userId == request.auth.uid`.

---

## 7. AI Matching Engine & Verification Specification

### Configurable Weights & Thresholds (`src/config/matching.ts`)

All weights, thresholds, and model identifiers live in `src/config/matching.ts` (never hardcoded inline in business logic):

| Dimension | Default Weight | Primary Signal |
|---|---|---|
| **Visual Attributes** | `0.30` | Colors, material, brand/model, distinguishing marks + Gemini visual comparison |
| **Description Semantics** | `0.25` | Item title, free-text description, unique traits |
| **Category Match** | `0.15` | Exact category match (`1.0`) or related/Other fallback (`0.35`) |
| **Location Overlap** | `0.15` | Normalized tokens across `locationArea` and `locationLandmark` |
| **Time Proximity** | `0.15` | Temporal distance between lost `eventDate` and found `eventDate` (lost-before-found favored) |
| **Total** | **`1.00`** | |

- **Candidate Display Threshold:** `0.45` (matches scoring `< 0.45` are suppressed to avoid noise)
- **High-Confidence Threshold:** `0.75`
- **Max Candidates Evaluated per Run:** `10` (pre-ranked deterministically before Gemini pair scoring to minimize latency and token quota usage)
- **Primary Gemini Model:** `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL` env var)

### Deterministic Fallback Mode

When `GEMINI_API_KEY` is unset or a Gemini API call fails/rate-limits:
1. Visual, description, and location scores use normalized token Jaccard + substring overlap (`src/utils/scoring.ts`).
2. Time proximity uses an exponential/stepped decay favoring found timestamps on or shortly after the lost timestamp.
3. The system generates a transparent factor summary (e.g., *"Matched in Electronics (100%), overlapping location 'Central Station', and 4-hour time window. Evaluated in Deterministic Fallback Mode."*).
4. `matchingMode: "deterministic-fallback"` is persisted and displayed with a visible UI badge.

### AI Safety & Anti-Fraud Guardrails

1. **No Auto-Approval:** An AI confidence score or advisory evaluation is **never** treated as proof of ownership.
2. **Private Clue Isolation:** Private clues are never returned in public `/explore` payloads, match candidate summaries, or verification question prompts.
3. **Contact Gating:** Finder handoff instructions remain hidden until the finder explicitly triggers `/api/verify/decision` with `action: "approve"`.

---

## 8. Design System & Google Stitch Screen Brief

### Visual Direction: Warm Editorial "Modern Casefile" (Light Mode)

- **Design Tokens:**
  - **Canvas Background:** Warm Alabaster `#FAF8F5`
  - **Card / Surface:** Crisp Paper `#FFFFFF`
  - **Elevated / Subtle Tint:** Soft Parchment `#F3EFE6`
  - **Primary Text (Deep Ink):** `#0F172A`
  - **Secondary Text (Muted Slate):** `#475569`
  - **Primary Accent (Clue Amber / Ochre):** `#D97706` (hover `#B45309`)
  - **Verified / Recovered (Forest Emerald):** `#059669` (soft fill `#ECFDF5`)
  - **Alert / Rejected (Crimson):** `#DC2626` (soft fill `#FEF2F2`)
  - **Border / Divider:** `#E7E2D8`
- **Typography:**
  - Display / Headings: `Instrument Serif` or `Plus Jakarta Sans` (clean editorial hierarchy)
  - Body / UI: `Inter` or `Plus Jakarta Sans`
  - Metadata / Confidence & Case IDs: `JetBrains Mono` (`tabular-nums`)

### Core Screen Inventory (Google Stitch MCP Generation)

1. **Landing Page (`/`):** Editorial hero explaining the 4-step Detective loop, quick CTAs (`Report Lost Item`, `Report Found Item`, `Explore Active Cases`), and live recovery flow summary.
2. **Auth & Demo Workspace (`/auth`):** Clean Email/Password & Google Sign-In card alongside a clearly separated **Hackathon Judge Demo Workspace** panel (`Sign in as Demo Seeker` / `Sign in as Demo Finder`).
3. **Report Lost Item (`/report/lost`):** Structured form + drag-and-drop photo uploader with live Gemini Attribute Extraction preview chips (editable).
4. **Report Found Item (`/report/found`):** Structured form + photo uploader + highlighted **"Private Ownership Clues (Hidden from Public)"** card + handoff note field.
5. **Explore Active Cases (`/explore`):** Search bar, Lost/Found segmented toggle, category filter pills, and clean Casefile cards (showing public details only; no private clues).
6. **User Dashboard (`/dashboard`):** Tabbed overview for My Reports, Potential Matches, Verification Queue, and In-App Notifications panel (plus optional `Load Sample Cases` button when demo mode is enabled).
7. **Match Detail & Ownership Verification (`/matches/[id]`):** Side-by-side Lost vs. Found comparison, confidence gauge + 5-factor breakdown, AI/Fallback explanation card, interactive Verification Q&A panel, Finder manual Approve/Reject controls, unlocked Handoff card, and **Mark as Recovered** button.

### Required UI States
Every interactive view must implement explicit **Loading** (skeleton/spinner), **Empty** (actionable guidance), **Error** (recoverable retry message), and **Success** (confirmation toast/banner) states.

---

## 9. Non-Functional Requirements, Constraints & Environment Variables

### Strict Engineering & Repo Constraints
1. **GitHub Repository `< 10 MB`:**
   - `.gitignore` excludes `node_modules/`, `.next/`, `.vercel/`, `.env*` (except `.env.example`), test artifacts, and caches.
   - No sample user photos or large binaries committed to Git; sample cases reference lightweight SVG/generated assets or upload dynamically to Vercel Blob.
2. **Zero Hardcoded Secrets:** All API keys, Firebase credentials, and environment flags must be read from environment variables.
3. **Accessibility & Responsiveness:**
   - WCAG AA text contrast across `#FAF8F5` and `#FFFFFF` surfaces.
   - Keyboard-navigable forms, buttons, modals, and semantic landmarks (`header`, `nav`, `main`, `section`).
   - Verified layouts at desktop (`1440×900`) and mobile (`390×844`).

### Required Environment Variables (`.env.example`)

```env
# --- Gemini AI (Server-Only) ---
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite

# --- Firebase Client SDK (Public Web Config) ---
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

# --- Firebase Admin SDK (Server-Only) ---
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

# --- Image Storage (Vercel Blob Primary) ---
BLOB_READ_WRITE_TOKEN=

# --- Demo & App Behavior ---
ENABLE_DEMO_ACCOUNTS=true
NEXT_PUBLIC_ENABLE_DEMO_WORKSPACE=true
```

---

## 10. Testing, Risk Mitigation & Definition of Done

### Verification Plan (Playwright MCP + Chrome DevTools MCP)

1. **End-to-End Playwright Flow (Desktop & Mobile):**
   - Sign in as `Demo Finder` → submit Found Item with photo & 2 private clues → confirm Gemini attribute extraction (or fallback) and Firestore persistence.
   - Sign in as `Demo Seeker` → submit matching Lost Item → confirm AI Match appears on Dashboard & Match Detail with confidence score and explanation.
   - Verify private clues are **not** visible in public Explore or Seeker's Match view prior to approval.
   - Complete Ownership Verification Q&A as Seeker → switch to `Demo Finder` → verify notification & advisory summary → click **Approve Ownership** → confirm handoff instructions unlock → click **Mark as Recovered** → verify both reports show `recovered`.
2. **Chrome DevTools Audit:**
   - Zero uncaught console errors or failed `4xx/5xx` API requests during happy-path flows.
   - Verify responsive CSS, no horizontal overflow on mobile, and clean accessibility labels.
3. **Repository Size & Security Audit:**
   - Confirm `git count-objects -vH` / tracked file total is well under `10 MB` (target `< 2 MB`).
   - Confirm no secrets in tracked files (`git grep` check).

### Risk Register & Feature Cut Order

| Risk | Mitigation |
|---|---|
| `GEMINI_API_KEY` quota or latency spike | Two-stage pipeline caps candidates at 10; automatic, clearly labeled **Deterministic Fallback Mode** keeps matching & verification functional. |
| Firebase Storage requires Blaze billing | Primary image storage uses **Vercel Blob** (free Hobby tier) behind `src/services/storage.ts`. |
| Fraudulent claim attempts | Private finder-held clues + non-leaking questions + mandatory human finder approval before unlocking contact info. |
| Time compression near deadline | Cut order: (1) decorative animations, (2) optional P2 items, (3) advanced filters—never cut reporting, matching, verification, or recovery status. |

### Final Judge Definition of Done Checklist

- [ ] User can register, log in, or use the gated Demo Workspace (`Demo Seeker` / `Demo Finder`).
- [ ] User can submit a Lost Item report with photograph and structured details.
- [ ] User can submit a Found Item report with photograph, private clues, and handoff instructions.
- [ ] Photographs upload to Vercel Blob and render reliably across views.
- [ ] AI matching analyzes real report data using configurable weights (`src/config/matching.ts`) and Gemini (`gemini-3.5-flash-lite`), with a labeled Deterministic Fallback.
- [ ] Match results display confidence scores, factor breakdowns, and human-readable explanations.
- [ ] Ownership verification generates safe questions, evaluates answers advisory-only, and requires manual Finder approval before unlocking handoff contact info.
- [ ] Recovery status updates across Match and linked Lost/Found reports, with in-app notifications.
- [ ] Playwright E2E tests and Chrome DevTools checks pass after the final edit on both desktop and mobile.
- [ ] Live Vercel URL works cleanly and GitHub repository is `< 10 MB` with `.env.example` and `README.md`.
