# Oops! Found It

An AI-powered Lost & Found platform that connects people who have lost belongings with people who have found them through visual attribute extraction, configurable explainable matching, and privacy-preserving ownership verification.

## Core User Journey

`Report Lost Item → Report Found Item → AI Matching → Ownership Verification → Notification → Item Recovery`

## Architecture & Tech Stack

- **Frontend & Server API:** Next.js 15 (App Router, TypeScript, Tailwind CSS v4)
- **Design System:** Reclaim Editorial Design System (`#FAF8F4` ivory, `#2D4A3E` botanical sage, `#B85D43` terracotta, Newsreader + Plus Jakarta Sans + Source Code Pro) + custom **Oops! Found It** pin emblem (`public/logo-mark.svg`)
- **AI Intelligence:** Google Gemini API (`@google/genai`, `gemini-3.5-flash-lite`) via server-only Route Handlers with bounded parallel matching, rate limiting, structured logging, and a transparent **Deterministic Fallback Mode** when `GEMINI_API_KEY` is unset or rate-limited
- **Auth & Password Security:** Firebase Authentication (Email/Password, Google Sign-In, gated Demo Workspace using Web Crypto PBKDF2-derived credentials — zero plaintext passwords in `localStorage`) + server-side `scrypt` + `timingSafeEqual` hashing (`src/utils/password.ts`) for Local Sandbox Mode + Cloud Firestore + `firestore.rules`
- **Image Storage:** Vercel Blob (`@vercel/blob`) via `src/services/storage.ts` adapter

## Key Features

- **Lost & Found Intake:** Upload item photos for automatic Gemini visual attribute extraction (colors, brand/model, material, distinguishing marks) editable before submission.
- **Configurable Hybrid Matching (`src/config/matching.ts`):** Evaluates opposite-type reports across 5 weighted dimensions (Visual `30%`, Description `25%`, Category `15%`, Location `15%`, Timeline `15%`) and explains why two reports match.
- **Privacy-Preserving Ownership Verification:**
  - Finders attach 1–3 private clues (`reports/{id}/private/verification`) and isolated server-sealed AES-256-GCM clues (`report_secrets/{id}`) — completely stripped from public `reports` listings.
  - Server routes (`/api/match`, `/api/verify/questions`, `/api/verify/evaluate`) verify Firebase ID tokens and load authoritative Firestore records server-side with participant authorization and a 5-attempt cap per match.
  - Gemini generates non-leaking verification questions and produces an **advisory-only** evaluation of claimant answers.
  - **Mandatory Human Gate:** Only the Finder can manually approve ownership to unlock handoff instructions and mark the case **Recovered**.
- **Hackathon Judge Demo Workspace:** Switch cleanly between **Demo Finder** and **Demo Seeker** (zero hardcoded passwords) and optionally load sample cases.

## Quick Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your environment variables:
   - `GEMINI_API_KEY` (optional for Deterministic Fallback Mode; required for live Gemini Vision & reasoning)
   - `NEXT_PUBLIC_FIREBASE_*` (optional for Local Sandbox Mode; required for live Firebase Auth & Firestore)
   - `BLOB_READ_WRITE_TOKEN` (for Vercel Blob image uploads)
   - `VERIFICATION_SECRET` (random 64-char hex string for AES-256-GCM clue sealing)
3. Run development server:
   ```bash
   npm run dev
   ```
4. Typecheck, benchmark & build:
   ```bash
   npm run eval:matching
   npm run typecheck
   npm run build
   ```

## Repository Structure

- `src/app/` — App Router pages (`/`, `/auth`, `/explore`, `/dashboard`, `/report/lost`, `/report/found`, `/matches/[id]`) & API Route Handlers (`/api/*`)
- `src/components/` — Reusable UI components (`BrandLogo`, `Navbar`, `CaseCard`, `ConfidenceMeter`, `ImageUploadExtractor`, `AuthProvider`)
- `src/config/` — Matching weights/thresholds and Firebase client config
- `src/hooks/` — Shared client form hooks (`useReportDraft` for draft persistence & timezone-safe dates)
- `src/services/` — Gemini AI, Blob/local storage, ID token verification, authoritative Firestore REST loader, and modular `data-client/` (`shared.ts`, `reports.ts`, `verification.ts`)
- `src/utils/` — Scoring, `scrypt` password hashing, validation/sanitization, rate limiting, structured logging, and AES-256-GCM clue sealing
- `firestore.rules` — Owner-isolated and finder-gated Firestore Security Rules
- `PRD.md` — Locked Product Requirements Document

## Deployment Checklist (Vercel + Firebase)

1. Deploy `firestore.rules` and auth config to your Firebase project (`firebase deploy --only auth,firestore`).
2. Add `GEMINI_API_KEY`, `NEXT_PUBLIC_FIREBASE_*`, `BLOB_READ_WRITE_TOKEN`, `VERIFICATION_SECRET`, `ENABLE_DEMO_ACCOUNTS=true`, and `NEXT_PUBLIC_ENABLE_DEMO_WORKSPACE=true` to your Vercel project environment variables.
3. Deploy to Vercel (`vercel --prod` or connect your GitHub repository).
