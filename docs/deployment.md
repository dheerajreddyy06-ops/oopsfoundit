# Deployment Guide — Oops! Found It

This guide covers containerized deployment (**Docker / Cloud Run / Render / Fly.io**) as well as **Vercel + Firebase** hosting, environment variable requirements, health verification, and CI/CD release gates.

## 1. Prerequisites

- **Node.js:** `22.x` LTS
- **Docker:** `24+` (for container builds)
- **Required Runtime Secret (Production):**
  - `VERIFICATION_SECRET` — **Mandatory in `NODE_ENV=production`**. Generate at least 32 characters (recommended 64 hex chars: `openssl rand -hex 32`). AES-256-GCM clue sealing intentionally fails closed in production runtime if `VERIFICATION_SECRET` is omitted or shorter than 32 characters.
- **Optional Service Integrations (with graceful fallbacks):**
  - **Google Gemini (`GEMINI_API_KEY`):** Enables Gemini Vision attribute extraction, explainable match reasoning, and verification questions/evaluation. Without it, deterministic NLP/scoring fallback operates automatically.
  - **Firebase (`NEXT_PUBLIC_FIREBASE_*`):** Enables Firebase Authentication and Firestore database + Security Rules (`firestore.rules`). Without it, Local Sandbox Mode operates with server-side `scrypt` password storage.
  - **Vercel Blob (`BLOB_READ_WRITE_TOKEN`):** Object storage for uploaded photographs. Falls back to authenticated `/api/local-media/[filename]` on local disk storage if unset.

## 2. Environment Variables Reference

See [.env.example](../.env.example) for the full template. Configurable tuning overrides supported in `src/config/limits.ts` and `src/config/matching.ts`:

| Variable | Purpose | Default |
|---|---|---|
| `VERIFICATION_SECRET` | AES-256-GCM clue encryption key (>= 32 chars in prod) | Ephemeral dev key only |
| `ALLOWED_ORIGINS` | Comma-separated extra allowed CORS/CSRF origins behind reverse proxies | Same-host match only |
| `GEMINI_MODEL` | Gemini model ID | `gemini-3.5-flash-lite` |
| `MATCH_WEIGHT_VISUAL` / `_DESCRIPTION` / `_CATEGORY` / `_LOCATION` / `_TIME` | Scoring dimension weights (should sum to `1.0`) | `0.30 / 0.25 / 0.15 / 0.15 / 0.15` |
| `MATCH_CANDIDATE_MIN` / `MATCH_HIGH_CONFIDENCE` | Match inclusion and high-confidence thresholds | `0.45 / 0.75` |
| `RATE_LIMIT_*` | Per-minute sliding-window route quotas (`UPLOAD`, `MATCH`, `SANDBOX`, etc.) | See `src/config/limits.ts` |
| `NEXT_OUTPUT_STANDALONE` | Set `"1"` in container builds for `.next/standalone` bundle | Unset (standard `next start`) |
| `ENABLE_DEMO_ACCOUNTS` | Set `"false"` to disable Judge Demo Workspace in production | `"true"` |

## 3. Docker Container Deployment (Cloud Run / Render / Fly.io)

A multi-stage, non-root [Dockerfile](../Dockerfile) is included (`node:22-alpine`, user `nextjs`, standalone server output, healthcheck against `/explore`).

### Build and Run Locally
```bash
docker build -t oops-found-it:latest .
docker run --rm -p 3000:3000 \
  -e VERIFICATION_SECRET="$(openssl rand -hex 32)" \
  -e ENABLE_DEMO_ACCOUNTS=false \
  oops-found-it:latest
```

### Deploy to Google Cloud Run
```bash
gcloud run deploy oops-found-it \
  --source . \
  --platform managed \
  --region us-central1 \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,NEXT_PUBLIC_ENABLE_DEMO_WORKSPACE=false" \
  --set-secrets "VERIFICATION_SECRET=VERIFICATION_SECRET:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

### Deploy to Render / Fly.io
- **Render:** Create a Docker Web Service pointing to [Dockerfile](../Dockerfile), port `3000`, healthcheck path `/explore`, and add `VERIFICATION_SECRET` + optional keys in Environment.
- **Fly.io:** `fly launch --dockerfile Dockerfile --internal-port 3000` and configure secrets via `fly secrets set VERIFICATION_SECRET=...`.

## 4. Vercel + Firebase Deployment

1. Deploy Firestore rules (`firestore.rules`) and auth config:
   ```bash
   firebase deploy --only auth,firestore
   ```
2. Add environment variables in the Vercel dashboard (`VERIFICATION_SECRET`, `GEMINI_API_KEY`, `NEXT_PUBLIC_FIREBASE_*`, `BLOB_READ_WRITE_TOKEN`).
3. Deploy via `vercel --prod` or push to `main` after GitHub Actions CI passes.

## 5. CI/CD Release Gates

See [.github/workflows/ci.yml](../.github/workflows/ci.yml):
1. `npm ci`
2. `npm run typecheck` (`tsc --noEmit`)
3. `npm run lint` (`eslint .`)
4. `npm audit --omit=dev --audit-level=critical`
5. `npm run test:coverage`
6. `npm run eval:matching`
7. `npm run build`
8. `docker build -t oops-found-it:ci .`

## 6. Post-Deployment Smoke Verification

1. Verify `GET /` returns HTTP `200` with `Content-Security-Policy` (without `'unsafe-eval'`) and `X-Frame-Options: DENY`.
2. Confirm cross-origin `POST /api/match` with mismatched `Origin` returns HTTP `403`.
3. Confirm unauthenticated `POST /api/seal-clues` returns HTTP `401`.
