# Security Assessment & Hardening Report — Oops! Found It

**Verification Date:** December 11, 2026  
**Scope:** API Route Handlers (`src/app/api/*`, `src/services/api-guard.ts`, `src/services/sandbox-handlers.ts`), Auth/JWT & Sandbox verification (`src/services/auth-verify.ts`, `src/services/demo-session.ts`), Clue Encryption (`src/utils/crypto.ts`), HTTP Headers/CSP (`next.config.ts`), Media & Upload handling (`src/services/gemini.ts`, `src/app/api/local-media/[filename]/route.ts`), and `npm audit` dependencies.

---

## 1. Security Hardening Implemented

| Control Area | Implementation Details | Target Modules |
|---|---|---|
| **Unified API Route Guard & CSRF Protection** | `guardApiRoute` uniformly enforces `Sec-Fetch-Site !== "cross-site"`, rejects opaque `Origin: null`, validates origin host against `Host` / `X-Forwarded-Host` / `ALLOWED_ORIGINS` on mutating endpoints, runs sliding-window rate limits, caps request JSON payloads (`readBoundedJson`), and returns `Cache-Control: no-store, max-age=0` + `X-Content-Type-Options: nosniff` (`noStoreInit`) across all 10 API endpoints. | `src/services/api-guard.ts`, `src/utils/api-security.ts`, `src/app/api/*/route.ts` |
| **Production Encryption Key Fail-Closed** | `sealClues` / `unsealClues` (AES-256-GCM) throw if `VERIFICATION_SECRET` is omitted or `< 32` chars during `NODE_ENV === "production"` runtime (preserving non-production ephemeral dev key and Next.js build phase). | `src/utils/crypto.ts` |
| **Safe Error Redaction** | Replaces raw `err.message` strings returned in `500` responses with scrubbed `createSafeErrorBody` JSON (`{ error, requestId }`) plus SHA-256 `uidHash` structured warning logs via `logApiEvent`. | `src/services/api-guard.ts`, `src/utils/api-security.ts`, `src/utils/logger.ts` |
| **CSP & HTTP Security Headers** | Stripped `'unsafe-eval'` from `Content-Security-Policy` `script-src` when `NODE_ENV === "production"`; sets `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `HSTS`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups`. | `next.config.ts` |
| **Firebase JWT & Sandbox UID Hardening** | Validates JWT `alg === "RS256"`, `kid`, `aud`, `iss`, bounded non-whitespace `sub`, `exp > now`, plus `iat` and `auth_time` skew against `SECURITY_LIMITS.jwtClockSkewSec` (`300s`). Enforces strict sandbox UID allowlist (`isValidSandboxUid`) rejecting traversal, slashes, whitespace, and `> 64`-char IDs. | `src/services/auth-verify.ts`, `src/utils/api-security.ts` |
| **Verification Attempt Cap & Clue Isolation** | Enforces `SECURITY_LIMITS.maxVerificationAttempts` (`5` attempts) across both Cloud and Sandbox verification handlers, prevents verification manipulation of non-participant records, and strips sealed clues from all public reads. | `src/services/sandbox-handlers.ts`, `src/app/api/verify/*` |
| **Local Media Path Containment** | Enforces strict basename equality (`filename === path.basename(filename)`), `SAFE_FILENAME_RE`, extension/MIME allowlist, canonical `path.resolve` directory prefix verification, `X-Content-Type-Options: nosniff`, and `Cross-Origin-Resource-Policy: same-origin`. | `src/app/api/local-media/[filename]/route.ts` |
| **SSRF, Upload & Magic-Byte Guards** | Maintains HTTPS + trusted storage hostname allowlist (`isAllowedImageSourceUrl`), `AbortSignal.timeout(SECURITY_LIMITS.mediaFetchTimeoutMs)`, validates response `Content-Type` (`jpeg`/`png`/`webp`), enforces `MAX_UPLOAD_BYTES` (`5 MB`) cap, and returns `400` on spoofed magic-byte uploads in `/api/upload`. | `src/services/gemini.ts`, `src/utils/validation.ts`, `src/app/api/upload/route.ts` |
| **Password, Prototype Pollution & IP Hardening** | `scrypt` (`N/r/p` Node defaults, 16-byte salt, 64-byte derived key) + `crypto.timingSafeEqual`; `readBoundedJson` strips `__proto__`, `constructor`, and `prototype` keys; `getClientIp` prioritizes trusted `x-vercel-forwarded-for` / `cf-connecting-ip` headers capped to `SECURITY_LIMITS.maxIpHeaderLength`. | `src/utils/password.ts`, `src/utils/rate-limit.ts` |

---

## 2. Dependency Vulnerability Audit (`npm audit`)

**Latest Observed Production Audit (`npm audit --omit=dev --audit-level=critical` -> Exit Code `0`):**
- **Critical:** `0` vulnerabilities
- **High / Moderate Transitive Advisories (`6` total from `npm audit --omit=dev`):**
  1. `@grpc/grpc-js <= 1.13.5` (high — nested via `@firebase/firestore` -> `firebase@11.6.0`): `npm audit` reports upstream remediation requires breaking semver jump `firebase@13.5.0`. Note: Server routes validate Firebase tokens and Firestore over HTTPS REST (`src/services/auth-verify.ts`, `src/services/firestore-server.ts`) rather than running a gRPC server.
  2. `postcss <= 8.5.22` (moderate/high — nested inside `next@15.5.29` toolchain): Build-time CSS tooling advisory; `npm audit` reports upstream remediation requires breaking jump `next@16.5.1`.

---

## 3. Residual Risks & Operational Caveats

- **In-Memory Rate Limiter Scope:** `src/utils/rate-limit.ts` uses per-process memory buckets. Multi-replica deployments (Cloud Run / Kubernetes / multi-region serverless) should back rate limits with Redis / Upstash or edge WAF rules for global quota enforcement.
- **Production Environment Hygiene:** Real-world deployments must configure a unique 64-hex `VERIFICATION_SECRET`, keep `GEMINI_API_KEY` solely in secret management, set `ENABLE_DEMO_ACCOUNTS=false` and `NEXT_PUBLIC_ENABLE_DEMO_WORKSPACE=false` outside judge/staging environments, and deploy `firestore.rules` with Firebase App Check if exposed publicly.
- **Static Analysis Scope:** No application can guarantee 100% immunity. Automated checks cover `tsc --noEmit --noUnusedLocals --noUnusedParameters`, `eslint . --max-warnings=0`, `32` consolidated unit/efficiency/route/security tests covering all 10 API endpoints, and critical dependency audits (`npm audit`); dedicated external penetration testing remains recommended prior to public internet launch.
