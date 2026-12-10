# Accessibility Compliance Report (WCAG 2.1 AA) — Oops! Found It

**Verification Date:** December 10, 2026  
**Standard Evaluated:** WCAG 2.0 Level A/AA & WCAG 2.1 Level A/AA (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`)  
**Engine & Browser:** `axe-core` injected over Chrome DevTools Protocol against headless Chromium (`chromium-1181`) + Playwright interactive keyboard & focus verification on live `next start` production server (`http://localhost:3000`).

---

## 1. Automated `axe-core` Dual Light & Dark Audit Results

Executed after the final edit across **20 route/viewport/theme combinations** while signed into Demo Finder mode (exercising active header navigation, authenticated dashboard states, forms, and mobile drawer controls):

| Route | Viewport | Theme | Passing Rule Groups | Violations | Incomplete | Overflow | `h1` Count |
|---|---|---|---:|---:|---:|---|---|
| `/` | Desktop (`1440x900`) | Light | 26 | **0** | 0 | No | 1 |
| `/explore` | Desktop (`1440x900`) | Light | 27 | **0** | 0 | No | 1 |
| `/auth` | Desktop (`1440x900`) | Light | 29 | **0** | 0 | No | 1 |
| `/dashboard` | Desktop (`1440x900`) | Light | 26 | **0** | 0 | No | 1 |
| `/report/found` | Desktop (`1440x900`) | Light | 28 | **0** | 0 | No | 1 |
| `/report/lost` | Desktop (`1440x900`) | Light | 28 | **0** | 0 | No | 1 |
| `/` | Desktop (`1440x900`) | Dark | 26 | **0** | 0 | No | 1 |
| `/explore` | Desktop (`1440x900`) | Dark | 27 | **0** | 0 | No | 1 |
| `/auth` | Desktop (`1440x900`) | Dark | 29 | **0** | 0 | No | 1 |
| `/dashboard` | Desktop (`1440x900`) | Dark | 26 | **0** | 0 | No | 1 |
| `/report/found` | Desktop (`1440x900`) | Dark | 28 | **0** | 0 | No | 1 |
| `/report/lost` | Desktop (`1440x900`) | Dark | 28 | **0** | 0 | No | 1 |
| `/` | Mobile (`390x844`) | Light | 25 | **0** | 0 | No | 1 |
| `/explore` | Mobile (`390x844`) | Light | 26 | **0** | 0 | No | 1 |
| `/dashboard` | Mobile (`390x844`) | Light | 25 | **0** | 0 | No | 1 |
| `/report/found` | Mobile (`390x844`) | Light | 27 | **0** | 0 | No | 1 |
| `/` | Mobile (`390x844`) | Dark | 25 | **0** | 0 | No | 1 |
| `/explore` | Mobile (`390x844`) | Dark | 26 | **0** | 0 | No | 1 |
| `/dashboard` | Mobile (`390x844`) | Dark | 25 | **0** | 0 | No | 1 |
| `/report/found` | Mobile (`390x844`) | Dark | 27 | **0** | 0 | No | 1 |

**Summary:** **20 / 20 scans passed with `0` WCAG 2.1 AA violations and `0` incomplete checks.**

---

## 2. Semantic HTML, Theme Contrast & Accessibility Enhancements

1. **Dual-Mode Palette Contrast (`src/app/globals.css`, `src/components/layout/Navbar.tsx`):**
   - Light (`#faf8f4` ivory canvas, `#1f1e1b` ink, `#2d4a3e` forest primary, `#5c5850` stone secondary ink/placeholders) and Dark (`#121311` warm obsidian canvas, `#f4f1ea` ink, `#355d4c` surface accent, `#c2bdb2` stone secondary ink, `#a8dcc0` highlight ink) tokens all meet WCAG AA contrast ratios.
   - Resolved a transient post-hydration color-contrast drop on active `Owner` / `Finder` switcher buttons by removing `disabled:opacity-70` and color-fade cross-transitions (`transition-none disabled:cursor-wait`) in `src/components/layout/Navbar.tsx`, ensuring solid `#ffffff` text on `--ofi-primary` never passes through low-contrast intermediate frames.
   - Theme toggle controls expose clear `aria-label` (`Switch to dark mode` / `Switch to light mode`), `aria-pressed={isDark}`, and `44x44` touch targets on mobile.

2. **Document Landmarks & Skip Navigation (`src/app/layout.tsx`, `src/components/layout/Navbar.tsx`, `src/app/explore/page.tsx`, `src/components/matches/RecoveryStepper.tsx`):**
   - `<a href="#main-content">` Skip-to-main link targets `<main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">`.
   - Footer navigation links wrapped in `<nav aria-label="Footer navigation">`; primary desktop/mobile navigation wrapped in labeled `<nav>` regions; Explore filter bar wrapped in semantic `<search aria-label="Filter community reports">` with `type="search"` input.
   - `RecoveryStepper` uses `<header>` and `<nav aria-label="Recovery workflow stages"><ol>` with `aria-current="step"`.
   - `role="group" aria-label="Demo role switcher"` groups `Owner` and `Finder` controls with `aria-pressed` active state indicators; Auth & Dashboard tablists support `ArrowLeft`/`ArrowRight` keyboard switching (`tabIndex` roving focus).

3. **Heading Hierarchy & Structural Semantics:**
   - Single `<h1>` on every route and dynamic error view, logical `<h2>` panel headings above `<h3>` item cards (`DashboardStats` labeled `<article>` cards, `MatchListCard`, `CaseCard`, `/explore`), semantic `<ul>`/`<li>` report & notification lists (`NotificationsPanel`), and `<fieldset>` / `<legend>` grouping on clue pairs (`ReportDetailsFields`, `report/found`, `report/lost`).

4. **Focus Management, Keyboard Interaction & Motion (`src/components/report/ClaimModal.tsx`, `src/components/report/ConfidenceMeter.tsx`, `src/app/globals.css`, `src/components/layout/Navbar.tsx`):**
   - `ClaimModal` moves initial focus onto `#claim-description`, traps `Tab` / `Shift+Tab` inside `[role="dialog"]`, dismisses on `Escape`, and restores focus to the invoking trigger button.
   - Mobile navigation menu closes on `Escape` and restores focus to `#mobile-nav-menu` trigger button; `:focus-visible` outlines and `@media (prefers-reduced-motion: reduce)` are defined in `src/app/globals.css`; password visibility toggle exposes `aria-pressed`.
   - `ConfidenceMeter` exposes `role="progressbar"` with descriptive `aria-valuetext` (`aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `aria-label`) plus `<ul>`/`<li>` score breakdowns; alerts use `role="alert"` and live counts use `role="status"` / `aria-live="polite"`.

---

## 3. Audit Scope & Residual Limitations

- **Dynamic `/matches/[id]` Route Coverage:** The dynamic `/matches/[id]` workflow (stepper, claimant Q&A form, Finder review panel, Owner<->Finder inline switching, and final recovery pass) was verified end-to-end interactively via Playwright across state transitions (`1` `h1`, labeled buttons/inputs, `0` console/page errors); the automated 20-route `axe-core` sweep covered all static and authenticated App Router entry routes across both Light and Dark themes.
- **Manual Screen Reader Testing:** Automated `axe-core` (`0` violations) and Playwright keyboard checks do not replace full human screen-reader verification (NVDA, JAWS, or VoiceOver) across file drag-and-drop workflows.
