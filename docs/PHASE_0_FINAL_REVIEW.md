# ZKR Atelier — Phase 0 Final Review

**Date:** 2026-12-01
**Branch:** `main`
**HEAD:** `980f8308a0ec604f73502eae75f53f08db500d1b`
**Repository:** https://github.com/Zakariaa-Adli/ZKR-Atelier
**Live demo:** https://zkr-atelier.vercel.app

Evidence labels used below: **[Verified]** = observed through source inspection, automated tests or executed browser checks; **[Manual]** = inspected through a scripted browser probe rather than a comprehensive visual audit; **[Recommendation]** = proposed next work; **[Unverified]** = not executed in this environment.

---

## 1. Phase 0 objectives

Phase 0 aimed to make ZKR Atelier more accurate, secure, stable, maintainable and professionally documented without rebuilding it or changing its vanilla JavaScript + Three.js architecture.

Planned batches:
- Batch 0 — baseline and truthful documentation.
- Batch 1 — security and data correctness.
- Batch 2 — runtime stability and reporting correctness.
- Batch 3 — automated testing foundation.
- Batch 4 — CI and quality baseline.
- Batch 5 — accessibility and final review.

## 2. Summary of Batches 0–5

| Batch | Outcome | Key artifacts |
|---|---|---|
| 0 | Completed | README rewritten as portfolio documentation; original QA notes preserved in `docs/DEVELOPMENT_HISTORY.md`; false traffic/CDN claims removed. |
| 1 | Completed | Project-name XSS sink closed; room area made consistent with 12 × 10 m geometry; rotation validated against footprints/boundaries; stored-session data validated. |
| 2 | Completed | Export RAF loop given a single cancellable owner; jsPDF guarded; all wall gaps reported; cost delta uses shared fee breakdown. |
| 3 | Completed | `node:test` unit suite, Playwright browser suite, `playwright-core` with system Chrome, 25 tests, npm scripts. |
| 4 | Completed | GitHub Actions workflow, syntax-check script, portable Chrome detection; 19 unit + 6 browser tests passing locally. |
| 5 | Completed | Accessibility fixes, 4 additional browser tests (29 tests total), final review. |

## 3. Exact files changed in Batch 5

| File | Change |
|---|---|
| `app.html` | Added skip link; changed `.app` wrapper to `<main id="workspaceMain">`; added visually hidden `<h1>`; added `aria-pressed` to view and city controls; changed notification menu to `role="list"`. |
| `css/main.css` | Added `.sr-only` and `.skip-link` styles. |
| `index.html` | Added skip link; darkened muted/terracotta text tokens for contrast; added focus outline for the drafter canvas; added `prefers-reduced-motion` scroll override; made the drafter canvas focusable with a label and arrow-key control; added `aria-live` to the drafter HUD. |
| `js/app.js` | Added `syncViewPressed()`; updated `aria-pressed` for view/city controls; notification items now use `role="listitem"`; help modal now moves/restores focus and traps Tab. |
| `tests/browser/app.test.js` | Extended `withApp()` to support other entry pages; added four accessibility tests. |
| `docs/PHASE_0_FINAL_REVIEW.md` | Created this report. |

No LICENSE, attribution, third-party notice, CI workflow, unit test, or earlier application fix was overwritten.

## 4. Accessibility issues fixed

**[Verified]**
1. **Workspace semantics** — `app.html` now has a `<main>` landmark, a visually hidden `<h1>`, and a functional skip link.
2. **Landing semantics** — already had `<main>` and `<h1>`; now also has a skip link.
3. **Keyboard access to the 2D drafter** — canvas is focusable (`tabindex="0"`), labelled, has a visible focus outline, and responds to arrow keys (Shift for larger steps). HUD is `aria-live`.
4. **Help dialog focus** — opening moves focus into the dialog, Tab is trapped inside it, Escape closes it, and focus returns to the triggering control.
5. **Control states** — view toggles and city-scale chips expose and update `aria-pressed`; notification list uses list semantics instead of an incorrect menu role.
6. **Reduced motion** — `scroll-behavior` is disabled under `prefers-reduced-motion`.
7. **Contrast** — landing muted text and terracotta text tokens were darkened (ratios below).

## 5. Issues intentionally deferred

| Issue | Reason for deferral |
|---|---|
| Full WCAG 2.2 AA audit | Would require a dedicated audit tool and manual screen-reader testing; no dependency was added for this batch. |
| Welcome modal is hidden by CSS | It is effectively dead code; enabling it is a product/onboarding decision for Phase 1 or 2, not an accessibility fix here. |
| Dropdown arrow-key navigation | Current selectors support click/Enter/Space; full listbox keyboard semantics would require broader widget refactoring. |
| Cost panel dialog role | Focus trapping works, but adding full dialog semantics could affect existing CSS/behavior; deferred to avoid risk. |
| Tiny 8–11 px labels | Raising all small text would change the dense visual language; needs a design pass, not a blanket CSS change. |
| RTL completeness | Only basic `dir` switching exists; full right-to-left layout work is localization scope. |
| `app.js` monolith | Requires staged extraction with tests; documented as technical debt, not changed in Phase 0. |

## 6. Responsive testing results

**[Manual — scripted browser DOM checks, not pixel-level visual review]**

At 1440, 1024, 768 and 390 px viewport widths on `app.html`:
- `document.documentElement.scrollWidth` equalled `innerWidth` at all four widths — no horizontal overflow.
- Workspace canvas, view toggle, export button, palette button, left/right panel toggles and rail help control were present and visible at all four widths.
- No uncaught page errors at any width.

At 390 px, opening the left panel set `aria-expanded="true"` and Escape closed it and restored `aria-expanded="false"` with no errors.

**Not verified:** physical touch-target sizing, real mobile GPU behavior, Safari/Firefox rendering, and visual inspection of every breakpoint.

## 7. Keyboard testing results

**[Verified — automated browser tests]**
- Skip link receives focus and navigation updates `location.hash`.
- View/city controls expose correct `aria-pressed` states and update after real clicks.
- Help modal: focus moves inside on open, remains inside after Tab, Escape closes it, and focus returns to the trigger.
- Landing drafter canvas: focusable, labelled, arrow keys change the HUD readout.
- Existing keyboard shortcuts were not removed.

**[Manual]** Escape also closes the mobile left drawer at 390 px.

## 8. Contrast checks and limitations

**[Manual calculation from CSS tokens, not a rendered-pixel audit]**

Before → after on `#FBF9F5` paper:
- Landing muted text `#7D7971` (4.12:1) → `#6B6860` (5.29:1).
- Landing terracotta text `#C85A32` (4.02:1) → `#B84E28` (4.80:1).
- White on terracotta improved from 4.23:1 to 5.05:1.

Workspace `--charcoal-3` was already 5.05:1. Focus outlines use a 2–3 px outline with offset.

**Limitations:** no automated contrast scanner was installed; disabled states, gradients, images and rendered antialiasing were not comprehensively measured. This is **not** a claim of full WCAG compliance.

## 9. Full regression results

**[Verified]**

| Command | Result |
|---|---|
| `npm run check:syntax` | 38 files, 0 failed |
| `npm run test:unit` | 19 tests, 19 passed, 0 failed/skipped |
| `npm run test:browser` | 10 tests, 10 passed, 0 failed/skipped |
| `npm test` | Unit suite only: 19 passed |

`npm test` still runs **unit tests only**; it must not be represented as the full suite. The complete suite is `npm run test:unit` + `npm run test:browser`.

Previous fixes rechecked through the suites:
- Batch 1: XSS-safe presentation summary, 120 m² area, rotation validation, stored-data validation.
- Batch 2: RAF lifecycle, jsPDF guards, wall gaps, fee-inclusive cost delta.
- Batch 3: all 25 original tests remain present and passing; 4 accessibility tests added.
- Batch 4: syntax checker and workflow scripts remain valid; browser tests not skipped.

## 10. Total test counts

- Unit: **19**
- Browser: **10**
- Total: **29 passed**, 0 failed, 0 skipped, 0 todo.

## 11. Syntax-check results

`npm run check-syntax` checks all `.js` files under `js/` and `tests/` using `node --check`: **38 files, 0 failures**.

## 12. CI workflow status

**[Verified locally]**
- `.github/workflows/ci.yml` exists and was manually inspected.
- Triggers: push to `main`, pull request to `main`, manual dispatch.
- Node major version pinned to 24; `actions/checkout@v4`, `actions/setup-node@v4` with npm cache.
- Runs `npm ci`, browser verification, syntax check, unit tests and browser tests.
- All referenced npm scripts exist.
- Chrome detection is portable via `CHROME_PATH` and standard OS paths; no Windows-only path is required in CI.

**[Unverified]** The workflow has **not** run on GitHub. No commit or push was made, so no GitHub Actions result can be claimed.

## 13. Remaining technical debt

1. **`js/app.js` monolith** (~5,220 lines) still mixes scene, city, UI, analytics, persistence and export.
2. **No coverage measurement** or linting.
3. **No CI run on GitHub yet.**
4. **No cross-browser/device matrix** (Firefox, Safari, physical mobile).
5. **No GPU/frame-time benchmark.**
6. **Accessibility gaps remain** (dropdown keyboard semantics, dead welcome modal, tiny labels, RTL completeness, full dialog roles).
7. **Visual assets are diagrammatic** — no HDRI/PBR/GLB upgrade yet.
8. **README still contains detailed historical QA notes** in linked development history; a shorter case study is Phase 5 work.

## 14. Overall assessment — readiness for Phase 1

**Phase 0 is functionally complete for its stated goals.** The project is more accurate, safer, better tested, has a CI baseline, and addresses the highest-priority accessibility blockers without changing its architecture or product identity.

It is **not** a fully compliant, production-hardened application: full WCAG verification, CI execution on GitHub, cross-browser testing, and performance measurement remain outstanding. Those are explicit follow-ups, not hidden failures.

**Recommendation:** Close Phase 0 and begin Phase 1 with the visual upgrade (HDRI lighting, PBR materials, selected furniture assets), while keeping Phase 0 test/CI checks green.

---

*This review is based on executed local tests, scripted browser probes, manual token-level contrast calculations and source inspection. No GitHub Actions run, no comprehensive accessibility audit, and no performance benchmark was performed.*
