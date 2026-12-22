<div align="center">
  <img src="public/icons/mark.svg" width="72" alt="Asterfold" />
  <h1>Asterfold</h1>
  <p><strong>A local-first visual bookmark workspace for the Chrome New Tab page.</strong></p>
  <p>No account · No analytics · 17 selectable interface languages · Manifest V3</p>
</div>

**[Install Asterfold from the Chrome Web Store](https://chromewebstore.google.com/detail/asterfold-%E2%80%94-visual-bookma/alnapeajnjifldmbifnjahkofgbmeamg)**

![Asterfold workspace](docs/images/workspace.png)

<p align="center">
  <strong>Open a new tab, find the right board, and launch the site you need.</strong><br />
  No crowded browser menus, permanent toolbars, or cloud account required.
</p>

## Overview

Asterfold replaces the Chrome New Tab page with a structured bookmark workspace:

- **Pages** separate work, study, personal, or project contexts.
- **Boards** group related bookmarks inside each Page.
- **Bookmarks** open in the current tab, a new tab, or a new window.

```text
Page: Work
├── Board: Projects
│   ├── Notion
│   ├── Linear
│   └── GitHub
└── Board: Design
    ├── Figma
    └── Mobbin
```

## Main features

| Feature | What it does |
|---|---|
| Pages and Boards | Organizes bookmarks by context and topic |
| Drag and drop | Reorders Boards and Bookmarks visually |
| Search | Finds bookmarks by title or URL with `Ctrl/Cmd + K` |
| Privacy Mode | Temporarily hides bookmark titles and URLs in New Tab and popup |
| Trash | Restores accidentally deleted Pages, Boards, and Bookmarks |
| Import | Drop a file anywhere on the tab: browser bookmarks (HTML), Arc, Toby, OneTab, Markdown, plain links or an Asterfold backup |
| Export | Asterfold JSON backup, browser HTML and Markdown |
| Picture of your tab | Saves your Boards as a PNG with names hidden by default |
| 17 interface languages | Full English, Russian, and Kazakh coverage with safe English fallback for rare strings |
| Light and dark themes | Follows the system theme or uses a selected mode |
| Wallpaper controls | Adjusts background, surface opacity, blur, dimming, and saturation |
| Adaptive Compatibility Glass | Preserves transparency and motion on legacy Windows GPUs without live blur |

All primary data is stored locally in the Chrome profile through IndexedDB.

## Product flow

```mermaid
flowchart LR
    Chrome["Chrome New Tab"] --> Page["Page<br/>Work / Study / Personal"]
    Page --> Board1["Board<br/>Projects"]
    Page --> Board2["Board<br/>Design"]
    Page --> Board3["Board<br/>Documents"]
    Board1 --> Link1["Bookmark<br/>Notion"]
    Board1 --> Link2["Bookmark<br/>Linear"]
    Board2 --> Link3["Bookmark<br/>Figma"]
    Board3 --> Link4["Bookmark<br/>Google Docs"]
```

The editable BPMN 2.0 user-flow model is available at [docs/diagrams/asterfold-user-flow.bpmn](docs/diagrams/asterfold-user-flow.bpmn).

## Interface

Asterfold keeps the workspace visually quiet. The only permanent control is the Asterfold launcher in the lower-left corner.

The launcher provides access to:

- new Board creation;
- Page management;
- search;
- Privacy Mode;
- Trash;
- settings.

![Asterfold settings](docs/images/settings.png)

### Scale validation

| 1280 × 720 | 1920 × 1080 |
|---|---|
| ![100 bookmarks at 1280 by 720](docs/images/scale-1280x720.png) | ![100 bookmarks at 1920 by 1080](docs/images/scale-1920x1080.png) |

The release E2E suite validates 100 bookmarks across four Boards without desktop-page scrolling at 1280×720, 1672×941, and 1920×1080.

## Privacy and security

Asterfold is designed around local storage and least-privilege extension access.

- No account is required.
- No analytics or advertising SDK is included.
- No host permissions are requested.
- No content scripts are injected into websites.
- No browsing history permission is requested.
- No remote executable code is loaded.
- Backup files are created only after an explicit user action.
- Chrome bookmarks come from the file Chrome exports, so no bookmarks permission is needed.

### Permissions

None. The only thing Chrome lists for Asterfold is "Replace the page you see when opening a new tab", which every new-tab extension has. Nothing about bookmarks, history or websites.

Asterfold operates with zero manifest permissions (`permissions: []`, `optional_permissions: []`, `host_permissions: []`). It performs zero active-tab queries, zero background polling alarms, zero context menus, zero host permissions, and zero tracking. Site icons need no permission: they come from the imported Chrome export file or load as plain images from the bookmarked site itself, with a local letter fallback and a switch in Settings. Privacy Mode intentionally replaces site icons with a neutral icon.

Detailed review material:

- [Privacy policy](docs/security/privacy.md)
- [Static privacy-policy page](docs/store/privacy.html)
- [Permission rationale](docs/security/permissions.md)
- [Chrome Web Store privacy-practice answers](docs/store/privacy-practices.md)
- [Chrome Web Store submission checklist](docs/store/submission-checklist.md)

## Install the unpacked build

1. Download and extract the latest GitHub Release.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the extracted `chrome-unpacked` folder containing `manifest.json`.
6. Open a new tab.

For normal installation, use the latest **`Asterfold-Chrome.zip`** release asset. Do not use GitHub's automatically generated source archive as an extension package.

See [docs/release/install.md](docs/release/install.md) for the full installation guide.

## Development

### Requirements

- Node.js 22 or newer
- npm
- Chromium or Google Chrome for real-extension E2E tests

### Validate the project

```bash
npm ci
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run test:e2e
npm run release:repro
```

The project uses React 19, TypeScript, WXT, Dexie/IndexedDB, dnd-kit, MiniSearch, Vitest, Playwright, and Axe.

### Project structure

```text
entrypoints/          New Tab, popup, and service-worker entrypoints
src/app/              Workspace shell and launcher
src/features/         Boards, Bookmarks, search, settings, and Trash
src/db/               IndexedDB schema, migrations, and transactions
src/i18n/             Interface dictionaries and locale selection
tests/                Unit and integration tests
e2e/                  Real unpacked-MV3 Playwright tests
docs/                 Architecture, security, release, and review documentation
store-assets/         Chrome Web Store screenshots and promotional assets
```

Contribution guidance is available in [docs/development/CONTRIBUTING.md](docs/development/CONTRIBUTING.md).

## Release artifacts

Asterfold 4.0.0 produces a reproducible, cryptographically verifiable release containing:

- `Asterfold-Chrome.zip` (runtime Chrome Web Store bundle)
- `chrome-unpacked.zip` (unpacked developer distribution)
- `Asterfold-Store-Assets.zip` (store promotional tiles and screenshots)
- `extension-source.zip` (source archive with reproduction instructions)
- Cryptographic provenance and SBOM attestation
- `SHA256SUMS` and `SHA256SUMS.sig`

The release pipeline verifies Manifest V3 structure, permission policy, CSP, forbidden files, remote-code patterns, Store asset dimensions, Windows packaging, CodeQL, accessibility, and real unpacked-extension behavior.

## Release highlights

**Asterfold 4.0.0** brings bookmarks in from a file dropped anywhere on the tab (Chrome and other browsers, Arc, Toby, OneTab, Markdown), adds only new links when you drop a fresh export, offers six ready styles, saves a picture of your tab and is licensed under GPL-3.0. Still zero permissions.

**Asterfold 3.9.5** stops the square tiles that could appear inside the boards on hover in Maximum quality and Balanced, most visibly with less transparent boards: the board glass is now painted from a full-quality pre-blurred copy of the wallpaper instead of a live blur.

**Asterfold 3.9.4** removes the pointer-following light from the boards, so moving the pointer no longer leaves lighter rectangles on them in Chrome on Windows.

**Asterfold 3.9.3** removes the lighter rectangular trail that the pointer highlight left on the boards in Chrome on Windows.

**Asterfold 3.9.2** opens the welcome screen right after installation, shows the extension name and summary in 16 languages, and asks for a Chrome Web Store rating once per release after a week of use.

**Asterfold 3.9.1** keeps the Asterfold menu at its width when the page name is long and removes the stray focus ring when the menu is opened with the mouse.

**Asterfold 3.9.0** frosts the boards without live blur in the Smooth glass and Lightweight modes, shows real site icons with no extension permission, adds a three-step guide for moving bookmarks from Chrome and first-run tips, and makes menus and controls compact and consistent.

**Asterfold 3.8.6** adds Romanian, Czech, Indonesian, Japanese and Simplified Chinese (17 interface languages), shows the detected language and theme on first run, and polishes search, context menus, Trash messages and the bookmark editor. The main workspace screen is unchanged.

**Asterfold 3.8.5** refreshes dependencies: React 19.3.1, Zod 4.6.7, Lucide 1.59, Playwright 1.64.1 with axe-core 4.14, Vite 8.3.4 and Vitest 5.0.5, with zero known vulnerabilities. TypeScript stays on 6.0.3 until typescript-eslint supports TypeScript 7.

**Asterfold 3.8.4** closes the follow-up audit: stale selections can no longer act on another Page, Privacy Mode hides Page names everywhere, backup merges keep their order, count messages read naturally in every language, and glass is solid at 0% transparency and in increased-contrast and forced-colors modes.

**Asterfold 3.8.3** is a reliability and privacy release: website icons are now generated locally (no request to Google), the broken Chrome-bookmark import is replaced by HTML import with export instructions, backups stay exportable in every state, concurrent edits no longer overwrite each other, and glass follows every rendering tier and accessibility setting.

**Asterfold 3.8.2** adds two workspace shortcuts: open every bookmark of a board at once (new tabs or a new window, with confirmation for large boards), and paste links straight onto a board — one link with ⌘/Ctrl+V or a whole list through a review dialog with duplicate detection. Still zero permissions and no network requests.

**Asterfold 3.8.1** delivers core tooling and dependency architecture modernization (Vite 8 Rolldown engine, WXT 0.21.4, Vitest 5, TypeScript 6.0.3, Lucide 1.52 with custom SVG Chrome adapter, React 19.3, Dexie 4.4.6, Zod 4.6.5) with 4x faster builds and zero vulnerabilities.

**Asterfold 3.8.0** delivers a complete Zero-Permission architecture (`permissions: []`, `optional_permissions: []`, `host_permissions: []`), eliminating Chrome installation warnings while upgrading site favicons to a resilient zero-permission resolution engine.

**Asterfold 3.7.2** eliminates pointer glare edge clipping, backdrop-filter damage-rect tile flicker, and synthetic grid row lines, establishing automated rendering invariant tests and permanent AI agent guidelines.

Asterfold 3.7.1 delivered complete design-system, accessibility (WCAG AA), and ergonomic hardening: WCAG AA contrast compliance in light mode, zero-flash new tab startup, comfortable row heights with Cyrillic descender safety, stable grid auto-layout, and unified keyboard focus rings.

Asterfold 3.7.0 kept the main screen glass on PCs without a usable GPU: the Lightweight mode (formerly No transparency) shows translucent boards with plain alpha blending, the light theme reads as glass as clearly as the dark one, and a soft highlight follows the pointer on glass boards.

Asterfold 3.6.4 made the boards on the main screen real, adjustable glass again: Glass transparency now reaches the boards in Maximum quality, Balanced and Smooth glass, Clear is a lighter tint that keeps your transparency, and No transparency is fully solid.

Asterfold 3.6.3 gave every glass surface one Liquid Glass finish: a specular sheen, a lit rim and concentric corner radii, plus a subtle edge lens on the launcher menu and search field in Maximum quality only.

Asterfold 3.6.2 replaced the first-run wizard with one screen: language, bookmark import in one click and a live appearance preview, then a single "Open my workspace" button.

Asterfold 3.6.1 made boards real frosted glass: they blur the wallpaper according to the rendering tier and the Glass blur setting, and the drag preview uses the same glass.

Asterfold 3.6.0 gave every overlay the same glass material as the boards, with four rendering tiers from live blur to fully solid surfaces for PCs without a GPU, a spotlight search that lights matches on the boards, single-screen Settings and an accent colour that follows the background.

Asterfold 3.5.5 delivered finalized Chrome Web Store packaging and verified permission justification metadata while preserving Chrome-native website favicons via `chrome.runtime.getURL("/_favicon/")` with high-DPI DPR scaling, refined bookmark motion, and strict zero-telemetry and privacy guarantees.

The Chrome Web Store listing linked above shows the current public version and store information.

## Version history

1. **v4.0.0 — Bring your bookmarks from anywhere.** One import for dropped files, chosen files and pasted lists, with format detection and re-import of new links only; six ready styles; picture of the tab; GPL-3.0.
1. **v3.9.5 — No more hover tiles.** Over a wallpaper, Maximum quality and Balanced paint the board glass from a pre-blurred copy of the wallpaper, so hovering a board no longer leaves lighter square tiles inside it.
1. **v3.9.4 — No more pointer trail.** The moving light under the pointer is gone; nothing on the boards repaints while the pointer moves, which is what left lighter rectangles behind it on Windows.
1. **v3.9.3 — Pointer highlight trail fix.** The board highlight no longer gets its own GPU layer, so it leaves no lighter rectangles behind the pointer on Windows.
1. **v3.9.2 — First minute and store page.** Welcome screen on install; localized name and summary; rating invitation once per release; new store screenshots, promo tiles and description.
1. **v3.9.1 — Launcher menu fix.** A long page name is shortened instead of widening the menu; no focus ring on the first item after a mouse open.
1. **v3.9.0 — Frosted glass on any computer, site icons and a guided start.** Pre-blurred wallpaper frost for the no-blur rendering tiers; permission-free site icons (from the Chrome export file or the bookmarked site, with a switch); Chrome import guide with drag and drop; first-run tips; compact context menus and one control scale; dependency refresh.
1. **v3.8.6 — Five new languages and interface polish.** Romanian, Czech, Indonesian, Japanese and Simplified Chinese; detected language and resolved theme shown in onboarding and Settings; clearer empty search state; grouped context menus; sentence-style Trash messages; inline address errors and automatic `https://` in the bookmark editor.
1. **v3.8.5 — Dependency refresh.** React/React DOM 19.3.1, Zod 4.6.7, Lucide 1.59.0, Playwright 1.64.1 + axe-core 4.14.0 (single playwright-core), Vite 8.3.4, @vitejs/plugin-react 6.1.2, Vitest 5.0.5, ESLint 10.13.0, typescript-eslint 8.71.2, jsdom 30.1.3, fake-indexeddb 6.2.6 and type packages; TypeScript held at 6.0.3.
1. **v3.8.4 — Follow-up audit fixes.** Selection cleared on Page change and bulk actions limited to the visible Page, private Page names in the launcher and move pickers, launcher Escape, order-preserving backup merge, count-neutral copy in 12 languages, an announced open-board confirmation, and glass fixes for the empty state, forced colors, increased contrast and Settings previews.
1. **v3.8.3 — Reliability, privacy & glass fixes.** Local monogram icons instead of Google S2, removal of the permission-less Chrome bookmark import, transactional board/page updates, workspace limits on every insertion path, order-preserving restore, privacy-safe toasts, nested Escape and bookmark Shift+F10 fixes, and glass corrections for Smooth glass, Lightweight, reduced transparency, increased contrast, forced colors and startup pre-paint.
1. **v3.8.2 — Open Board & Paste links.** Board menu opens all links in new tabs or a new window through a strictly validated, 50-link-bounded runtime message re-checked in the service worker; quick paste adds a link to the focused or hovered board and multi-link paste opens a review dialog with new/duplicate/invalid counts, one transactional save and Undo. No new permissions.
1. **v3.8.1 — Core tooling & dependency architecture modernization.** Upgrades frontend bundler to Vite 8 (Rolldown engine), WXT 0.21.4, Vitest 5, TypeScript 6.0.3, Lucide 1.52 with custom zero-telemetry brand icon adapter, React 19.3, Dexie 4.4.6, and Zod 4.6.5 with zero vulnerabilities.
2. **v3.8.0 — Zero-permission architecture & resilient favicons.** Eliminates all manifest permissions (`permissions: []`, `optional_permissions: []`, `host_permissions: []`), removing all install-time warnings in Chrome while providing crisp, resilient domain favicons without invasive Favicon API access.
2. **v3.7.2 — GPU compositing & pointer highlight invariants.** Eliminates rectangular glare clipping at rounded board borders via `overflow: hidden` and `border-radius: inherit`, removes `will-change: transform` over `backdrop-filter` surfaces to prevent Chromium damage-rect tile flashes, removes synthetic grid row partitions, and codifies ironclad compositing invariants across automated tests and AI agent guidelines.
3. **v3.7.1 — Design system, accessibility & ergonomics hardening.** Darkens light-theme secondary text for WCAG AA compliance (> 5.4:1), synchronizes dark canvas pre-paint to eliminate startup flash, increases bookmark row heights and menu target sizes, standardizes integer typography and line-height for descender protection, preserves user-chosen board widths during auto-layout, and unifies focus rings.
2. **v3.7.0 — Glass without a GPU.** Lightweight mode (formerly No transparency) keeps boards translucent with plain alpha blending and no blur, the light theme lets more background through for the same setting so both themes read alike, a pointer highlight lights the hovered board, Glass transparency 0% gives solid boards in every mode, and Settings explains when the system's reduce-transparency setting makes surfaces solid.
3. **v3.6.4 — Main-screen glass follows your settings.** Boards take their tint from Glass transparency in every translucent tier (Smooth glass keeps slightly more tint and no live blur, never more transparency than Maximum quality), No transparency is fully opaque, Clear is a lighter tint instead of silently overwriting the transparency slider, new profiles start at 34% transparency, Smooth glass keeps transparency controls enabled, and secondary text on glass keeps AA contrast.
2. **v3.6.3 — Liquid Glass finish.** Unifies the rim highlight, specular sheen and concentric radii across menus, search, dialogs, Settings, first run, toasts and toolbars; adds a bounded, Quality-only edge lens on the launcher menu and search field that lower tiers and accessibility settings switch off; extends increased-contrast and forced-colors handling to every glass surface.
2. **v3.6.2 — One-screen first run.** Replaces the three-step setup wizard with three glass tiles (language, bookmarks, appearance), one-click Chrome/HTML/backup import with an inline result, a live wallpaper preview, and fixes for the clipped Skip button, focus handling and light-theme shadow clipping.
2. **v3.6.1 — Real frosted glass on boards.** Boards blur the wallpaper through a tiered `--board-filter` token (full blur in Quality, ≤8px in Balanced, none in Smooth glass and No transparency), driven by the Glass blur setting; the drag preview and empty state use the shared glass.
2. **v3.6.0 — One glass material, spotlight search and single-screen Settings.** Replaces opaque overlays with a tokenised glass material resolved across four rendering tiers (applied before first paint), fixes the solid "No transparency" tier and the unused blur slider, adds in-place search highlights, a bento Settings screen, background-driven accessible accents and cached GPU detection.
2. **v3.5.5 — Chrome Web Store Packaging & Favicon Release Finalization.** Finalizes Chrome Web Store packaging and synchronizes permission justifications across store submission documentation and developer dashboard answers, preserving native Chrome favicon resolution and refined bookmark motion with bit-for-bit release reproducibility.
2. **v3.5.4 — Chrome-native site favicons and refined bookmark motion.** Restores browser-native site favicon rendering via Chrome MV3 `favicon` API (`chrome.runtime.getURL("/_favicon/")`) with DPR-aware resolution scaling (16/32/48/64px), adds smooth micro-hover scaling for bookmark icons, integrates real favicons into search results with monogram fallbacks, and enforces strict zero-telemetry and Privacy Mode protections.
3. **v3.5.3 — Zero-permission manifest and friction-free Chrome Web Store submission.** Completely removes `favicon` permission from the extension manifest, leaving strictly `permissions: ["storage"]` and optional `["bookmarks"]`. Bookmark icons render locally with high-contrast SVG vector icons without remote or extension URL requests, requiring 0 permission justifications on the CWS Developer Dashboard.
4. **v3.5.2 — Full audit remediation, Chrome refresh idempotency, folder isolation, and supply-chain hardening.** Adds machine-readable Page/Board identity (Schema 10) for idempotent Chrome refreshes preserving local renames, folder identity isolation for same-name folders under different parent trees, full npm lockfile v3 SBOM generation (461 packages), safe Unicode entity parsing, and 0-vulnerability dependency upgrade.
3. **v3.5.0 — Advanced multi-point gradient backgrounds and smart bookmark naming.** Adds customizable 1–10 point radial gradient backgrounds with 5 starter presets and curated harmonic randomizer, smart bookmark title recovery for missing or generic titles across 100+ services with multi-part TLD support, and full 12-locale internationalization.
3. **v3.4.1 — Comprehensive privacy hardening and idempotent sync.** Strips privileged permissions to only `storage` and on-demand `bookmarks` (revoked immediately in a `finally` block), implements IndexedDB Schema 9 with `sourceId` indexing, replaces favicon requests with deterministic letter monograms, and refactors the extension popup into a zero-tab-query workspace dashboard.
3. **v3.4.0 — Multi-tier performance architecture and full localization.** Introduces 6-tier rendering hierarchy with legacy GPU heuristics and recommendation rationales, Settings "Restore Defaults" and "Restart Welcome Tour" controls, 100% complete localization across 12 locales with zero English leakage, and Chrome for Testing headless MV3 test runner upgrades.
1. **v3.3.0 — Interface clarity and accessibility.** Adds semantic Settings tabs, progressive appearance controls, a shorter first-run flow, bounded search input, responsive Quick Save surfaces and accessible popup status feedback without changing permissions or local-only storage.
1. **v3.2.2 — Design-system hardening.** Unifies popup theming, startup motion, overlay lifecycle, responsive Board behavior, performance affordances, and regression coverage without changing permissions or the local-first architecture.
1. **v3.2.1 — Store listing optimization.** Updates the manifest name to `Asterfold — Visual Bookmark Workspace`, refreshes English/Russian Store copy, removes stale rendering terminology, and keeps runtime permissions and functionality unchanged.
1. **v3.2.0 — Guided first-run setup.** Adds localized language selection, preview-only Chrome/HTML/backup imports, appearance setup, migration-safe existing-user behavior, explicit skip confirmation and recovery-backed atomic completion.
1. **v3.1.4 — Opaque settings and adaptive controls.** Makes all overlays fully opaque, introduces accessible theme-aware dropdowns with SVG flags, restores live Appearance controls, and preserves weak-GPU optimization.
3. **v3.1.2 — Original-quality uploaded wallpapers.** Preserves uploaded raster files byte-for-byte at their original dimensions, broadens safe Chrome-decodable image support, adds backup format 4, and reserves the separate Full HD copy for software rendering only.
4. **v3.1.1 — Wallpaper, Settings and import polish.** Replaces the three built-in backgrounds with licensed 4K sources and native-size compatibility variants, makes Settings fully opaque, adds emoji flags to every language option, and opens newly imported bookmark Pages immediately at the first position.
5. **v3.1.0 — Windows 11 adaptive performance update.** Adds automatic Radeon R5 230/Caicos detection, Compatibility Glass, pre-rendered compatibility wallpaper, compositor-safe motion, Full-HD wallpaper caps, schema 7 migration, and 600-bookmark stress gates.
6. **v3.0.1 — Verified release pipeline and first-use hardening.** Adds tag-only CI-gated publishing, exact-SHA workflow checks, deterministic cross-platform packaging, SBOM/provenance/attestations, runtime-only Store ZIP validation, migration-safe launcher discovery, and versioned audit evidence.
7. **v2.2.3 — Chrome Web Store readiness.** Fixed Quick Save destination validation, cross-context session Privacy Mode, scoped restore safety, bounded imports, HTML description round-trip, atomic free-grid moves, settings races, and release gates.
8. **v2.2.2 — Data and privacy hardening.** Improved scoped backups, deleted-data merge behavior, Quick Save, atomic moves and Undo, wallpaper handling, Page actions, and background reliability.
9. **v2.2.1 — Store submission package.** Added verifiable Store collateral, privacy documentation, and backup v3 wallpaper support.
10. **v2.2.0 — Security and release hardening.** Centralized safe navigation, strengthened migrations/import/order handling, added Low Power and accessibility gates, and made release archives reproducible.
11. **v2.1.x — Localization, Search, Trash, contrast, and keyboard improvements.**
12. **v2.0.x — Pages → Boards → Bookmarks redesign and correct Chrome packaging.**

The newest published build is always listed first on the [GitHub Releases page](https://github.com/memodlike/Asterfold/releases).

> Version 3.0.0 was an internal unreleased release candidate and was superseded by 3.0.1 before publication.

## License

Asterfold is free software under the [GNU General Public License v3.0](LICENSE). The built-in wallpapers are photos under the Pexels license, not GPL: see [wallpaper credits](docs/legal/WALLPAPER_CREDITS.md). Third-party packages keep their own licenses: see [third-party notices](docs/security/third-party-notices.md).
