# Asterfold 4.0.0

## Bring your bookmarks from anywhere, still with no permissions

- **Drop a file anywhere on the tab**: browser bookmarks (HTML), Arc, Toby, OneTab, Markdown, a plain list of links or an Asterfold backup. Asterfold recognises the format by its content, shows how many bookmarks and Boards it found, and writes nothing until you confirm. Folders, spaces and lists become Boards, and link names are kept.
- **Bring only what is new**: drop a fresh export later and Asterfold suggests the Page that already holds those links. It adds new links to the same Boards, skips the rest and tells you how many of each.
- **Paste a whole list**: text copied from OneTab, Arc or a Markdown note opens the same preview. Links written as `[Name](address)` or `address | Name` keep their names.
- **Six ready styles on the welcome screen**: one click sets the wallpaper or gradient, the glass and the accent colour.
- **Picture of your tab**: Settings → Data & privacy → Save picture makes a PNG of your Boards. Names are hidden unless you turn them on. It is drawn on your computer and sent nowhere.
- **Still no permissions**: Chrome's page for the extension lists only that it replaces the new tab page, before and after an import: nothing about bookmarks, history or websites. We tested an optional bookmarks permission and rejected it: once granted, Chrome keeps its warning there for good (ADR-024).
- **Open source**: Asterfold is now licensed under GPL-3.0.
- **Under the hood**: current versions of the libraries, and one import path for files, drops and pasted text instead of two.

# Asterfold 3.9.5

## Square tiles on hover fixed

- **No square tiles inside the boards**: in Maximum quality and Balanced, hovering a board over a wallpaper could leave lighter squares with hard edges inside it, most visible when the boards were made less transparent. The boards blurred the wallpaper live, and every hover change (a bookmark row, its icon, the + button, the border) made Chrome recompute that blur only inside a small rectangle, which on Windows no longer matched the rest of the glass. Smooth glass and Lightweight already used a pre-blurred copy of the wallpaper and never showed it. Now Maximum quality and Balanced do the same with a full-quality copy that follows the wallpaper blur, saturation, zoom and position and the glass blur setting, so nothing is re-blurred on hover. The boards look the same (measured difference under 1 of 255 on average) and stay aligned while the page scrolls. Gradients and plain colours keep the live blur, where no tile can appear.

# Asterfold 3.9.4

## Pointer trail removed for good

- **No light rectangles on the boards**: 3.9.3 did not fix it. In Chrome on Windows the boards still showed lighter rectangles with hard edges where the pointer had passed. The soft light that followed the pointer was redrawn on every pointer move, and on some graphics cards each redraw was added on top of the last instead of replacing it, so the light built up along the pointer's path. The moving light is removed: nothing on the boards is redrawn while the pointer moves inside them (measured in Chromium: 0 repaints, against 27 in 3.9.3 for the same movement). The board border and the hovered bookmark still respond to the pointer, and board transparency is unchanged.

# Asterfold 3.9.3

## Pointer highlight fix

- **No more light rectangles behind the pointer**: in Chrome on Windows, moving the pointer over the boards could leave a lighter rectangle with hard edges along its path, sometimes across a whole column of boards. The soft highlight under the pointer had its own GPU layer, and moving that layer over the glass made Chrome redraw small rectangles that came out lighter than the rest of the board. The highlight is now painted with the board itself, like the hover state of a bookmark, and appears at once instead of fading in.

# Asterfold 3.9.2

## A better first minute, a store page in your language and a polite rating invitation

- **Welcome right after installing**: installing Asterfold now opens the welcome screen in its own tab at once. Before, nothing opened, and the first thing people met on their next new tab was Chrome asking whether to change the page back. Updates never open it.
- **Name and summary in 16 languages**: the extension name and the Chrome Web Store summary now come from `_locales`, so Chrome and the Store show them in the browser's language (Czech, Dutch, English, French, German, Indonesian, Italian, Japanese, Polish, Portuguese (Brazil), Romanian, Russian, Simplified Chinese, Spanish, Turkish, Ukrainian). The new name says what Asterfold is: "Asterfold — Bookmarks New Tab & Visual Speed Dial".
- **Rating invitation, once per release**: after a week with Asterfold, five separate days of use and a few bookmarks, a small card in the lower-right corner asks for a rating in the Chrome Web Store. Showing it counts as the ask for that version, whatever the answer; it can return only with a newer version and at least two weeks later, never more than three times, and never after **Rate Asterfold**. It stays away during setup, first-run tips, Privacy Mode and any dialog. The state is kept on the device only.
- **Store page**: new screenshots and promotional tiles captured from the running extension, a plain-text description ready to paste, and Dashboard values without the stale permission justifications. `scripts/capture-store-screenshots.mjs` rebuilds every image from the current build.

# Asterfold 3.9.1

## Launcher menu fix

- **Menu width**: a long page name no longer widens the Asterfold menu or pushes its items past the menu's edge; the name is shortened with an ellipsis and the board and bookmark counters stay in place.
- **Focus**: opening the menu with the mouse no longer draws a focus ring on "New board" next to the hovered item. Opened from the keyboard, the first item is still focused; arrow keys work either way.

# Asterfold 3.9.0

## Frosted glass on any computer, real site icons and a guided start

- **Frosted glass without live blur**: in the Smooth glass and Lightweight rendering modes boards now frost the wallpaper like Maximum quality does, in both themes. A small copy of the wallpaper is blurred once, cached and painted under the board tint, so no `backdrop-filter` runs and nothing is recomputed per frame on old or integrated graphics.
- **Site icons with no permission**: bookmarks show real website icons. Icons inside a Chrome export file are stored with the bookmark; other icons load as plain images straight from the bookmarked site, with a coloured letter as the fallback. Settings → Data & privacy has the switch; Privacy Mode never loads icons. The manifest still requests no permissions.
- **Moving from Chrome**: a three-step guide in the welcome screen and in Settings opens Chrome's Bookmark manager, explains Export bookmarks and takes the file by button or drag and drop. No bookmark permission is involved.
- **First-run tips**: four short tips after the welcome screen point at boards, adding links, the menu and import. Settings can show them again; skipping setup skips them.
- **Compact menus**: context menus are denser, and a board's columns and size are one-row pickers that apply while the menu stays open.
- **One control system**: buttons, fields, selects and segmented controls share one height, radius scale and focus style; switches and key hints use one design; the bookmark editor is shorter.
- **Dependencies**: Vite 8.3.8, Playwright 1.65.0, jsdom 31.0.0, Lucide 1.72.0, @vitejs/plugin-react 6.3.0, typescript-eslint 8.72.2, fake-indexeddb 6.2.8. TypeScript stays on 6.0.3 until typescript-eslint supports TypeScript 7.
- The layout of the main workspace screen is unchanged.

# Asterfold 3.8.6

## Five new languages and interface polish

- **Languages**: Romanian, Czech, Indonesian, Japanese and Simplified Chinese join the interface, for 17 languages in total. Legacy browser codes (`in`, `mo`) resolve to Indonesian and Romanian.
- **First run**: the welcome screen shows which language was detected from Chrome and which theme "Auto" currently resolves to; Settings shows the detected language too.
- **Search**: the empty state explains what to try next, and the result counter is muted when there is nothing to count.
- **Menus**: bookmark and Board context menus group actions with separators and readable group labels; Duplicate has its own icon.
- **Trash messages**: moving items to Trash now reads as a sentence in every language instead of "name → Trash".
- **Bookmark editor**: an address that cannot be saved is explained next to the field instead of in a passing toast; addresses typed without a scheme get `https://`, while explicit schemes and `host:port` are kept as written; the link preview and duplicate warning are styled.
- The main workspace screen and the rendering tiers are unchanged.

# Asterfold 3.8.5

## Dependency refresh

- **Runtime**: React and React DOM 19.3.1, Zod 4.6.7, Lucide 1.59.0.
- **Testing**: Playwright 1.64.1 together with axe-core 4.14.0, so the tree has a single playwright-core; Vitest and coverage 5.0.5, jsdom 30.1.3, fake-indexeddb 6.2.6.
- **Tooling**: Vite 8.3.4, @vitejs/plugin-react 6.1.2, ESLint 10.13.0, typescript-eslint 8.71.2, @types/chrome 0.3.5, @types/node 26.6.5.
- **TypeScript stays on 6.0.3**: typescript-eslint does not support TypeScript 7 yet.
- Zero known vulnerabilities in production and development dependencies.

# Asterfold 3.8.4

## Follow-up audit fixes

- **Selection safety**: creating or switching a Page clears the bookmark selection, and bulk delete/move/export only act on bookmarks visible on the current Page.
- **Privacy Mode**: Page names are hidden in the launcher Pages list and in move pickers, like the active Page name.
- **Keyboard**: Escape in a Page's context menu inside the launcher closes only that menu.
- **Backups**: merging a backup keeps the saved order of Pages, Boards and bookmarks.
- **Language**: messages with a count use natural count-neutral wording in all 12 languages (no more "Add 1 bookmarks"); the open-board confirmation text is announced by screen readers.
- **Glass**: the empty state follows Glass transparency in every tier (solid at 0%); forced colors no longer draw large solid blocks around Settings, search and onboarding; increased contrast removes the blurred scrim; Settings and onboarding previews use the real board tint.

# Asterfold 3.8.3

## Reliability, privacy & glass fixes

- **No network for icons**: website icons are generated locally (first letter on a deterministic colour). Bookmark hostnames are no longer sent to `www.google.com/s2/favicons`.
- **Chrome bookmark import removed**: it needed the `bookmarks` permission, which the zero-permission manifest does not declare, so it always failed. Import an HTML export instead; Settings and first run explain how to export from Chrome.
- **Backups always exportable**: deleting the only Page no longer breaks JSON/HTML/Markdown export; every insertion path (create, paste, duplicate, import, restore) respects the workspace limits a backup can hold, with a clear message.
- **Consistent edits and restores**: Board and Page edits made from two New Tabs no longer overwrite each other; restoring a Page or Board keeps its saved order.
- **Privacy Mode**: toasts that were already on screen switch to privacy-safe text when Privacy Mode turns on.
- **Keyboard**: Shift+F10 on a bookmark opens the bookmark menu; Escape in a dropdown or menu closes only that popup; Enter on a focused popup button activates it.
- **Glass**: Smooth glass and Lightweight no longer blur behind the launcher button; reduced transparency, increased contrast and forced colors make every overlay solid; the new tab pre-paint uses the saved wallpaper dim and the tier's lighter wallpaper; the empty-board hint keeps AA contrast in the light theme.

# Asterfold 3.8.2

## Open Board & Paste links

- **Open Board**: the board menu now has "Open all" (new tabs) and "Open all in new window". Boards with more than 12 links ask for confirmation; at most 50 links open per action. Every URL is validated in the page and again in the service worker; one unsafe URL cancels the whole action. `tabs.create` and `windows.create` need no manifest permission.
- **Quick paste**: press ⌘/Ctrl+V on the workspace to add a copied link to the focused or hovered board (or the first board of the Page). Titles are derived locally, duplicates on the board are skipped, and the toast offers Undo.
- **Paste links dialog**: paste a whole list (or any text containing links) from the board menu or by pasting several links at once. Live counts of new, duplicate and invalid lines, destination picker, one transactional save, Undo for the whole batch. Bounded to 100,000 characters and 200 links.
- **Privacy**: toasts in Privacy Mode never reveal titles, URLs or board names. The clipboard is read only from a user-initiated paste event; no clipboard permission is requested.
- **Localization**: new strings translated into all 12 interface languages.

# Asterfold 3.8.1

## Core Tooling & Dependency Architecture Modernization

- **Vite 8 & Rolldown engine upgrade**: upgraded frontend bundler to Vite 8.3.2 and `@vitejs/plugin-react` 6.1.1, leveraging the ultra-fast Rolldown engine with over 4x faster production builds (~500ms).
- **WXT 0.21.4 extension framework**: updated WXT to 0.21.4 with `@wxt-dev/module-react` 1.2.2 for optimal Chrome Manifest V3 service worker and entrypoint compilation.
- **Vitest 5 & Jest-DOM 7 test stack**: modernized unit and integration test runner to Vitest 5.0.3, `@testing-library/jest-dom` 7.0.1, `@testing-library/react` 16.3.3, and `jsdom` 30.1.2.
- **TypeScript 6.0.3 & ESLint 10.12**: bumped TypeScript to 6.0.3 with `typescript-eslint` 8.71.0 and ESLint 10.12.0 for enhanced type safety and zero lint warnings.
- **Lucide 1.52 icon suite & localized brand icon adapter**: upgraded icon set to Lucide 1.52.0 and introduced a zero-telemetry local SVG Chrome brand adapter for safe, self-contained onboarding.
- **Runtime dependencies refresh**: upgraded React & React DOM to 19.3.0, Dexie to 4.4.6, and Zod to 4.6.5.
- **Zero-permission Privacy Mode cross-context synchronization**: implemented instant reactive synchronization between New Tab and Extension Popup using `BroadcastChannel` and `localStorage`, maintaining complete zero-permission architecture without requiring Chrome storage permissions.
- **Viewport-safe floating context menu**: eliminated boundary overflow on compact displays (1280×720) with pre-clamped initial placement and dynamic layout restrictions, keeping all menu actions accessible.
- **Zero-vulnerability & reproducible SBOM compliance**: updated SBOM SPDX-2.3 mapping with zero audit vulnerabilities and verified provenance.

# Asterfold 3.8.0

## Zero-Permission Architecture & Resilient Favicons

- **Zero-Permission Manifest**: completely eliminated all runtime and installation permissions (`permissions: []`, `optional_permissions: []`, `host_permissions: []`). Chrome now displays zero security or data access warnings at installation.
- **Resilient Zero-Permission Favicon Engine**: upgraded site favicon resolution to high-definition Google S2 service with robust fallback, delivering crisp, real website icons without requiring Chrome's invasive Favicon API access.
- **Zero-Storage Privacy Session Resiliency**: enhanced transient Privacy Mode flag to operate locally within session contexts with zero extension storage API permissions.
- **Smooth glare clipping along rounded borders**: eliminated rectangular highlight truncation at board corners by enforcing `overflow: hidden` and `border-radius: inherit` without `contain: paint` rectangular border-box clipping.
- **Backdrop-filter tile artifact elimination**: eliminated tile seam lines and damage-rect square flicker over frosted glass cards by removing `will-change: transform` hardware layer promotion from the pointer glare layer.
- **Seam-free dynamic board grids**: eliminated synthetic horizontal partition lines across stretched grid rows by removing rigid `content-visibility: auto` and `contain-intrinsic-size` from dynamic workspace boards.
- **Ironclad AI agent invariants & automated QA**: added automated invariant regression tests and established permanent rules in workspace agent instructions and design system skills to prevent GPU compositing and highlight clipping regressions in all future development.

# Asterfold 3.7.2

## GPU Compositing & Glare Highlight Invariants

- **Smooth glare clipping along rounded borders**: eliminated rectangular highlight truncation at board corners by enforcing `overflow: hidden` and `border-radius: inherit` without `contain: paint` rectangular border-box clipping.
- **Backdrop-filter tile artifact elimination**: eliminated tile seam lines and damage-rect square flicker over frosted glass cards by removing `will-change: transform` hardware layer promotion from the pointer glare layer.
- **Seam-free dynamic board grids**: eliminated synthetic horizontal partition lines across stretched grid rows by removing rigid `content-visibility: auto` and `contain-intrinsic-size` from dynamic workspace boards.
- **Ironclad AI agent invariants & automated QA**: added automated invariant regression tests and established permanent rules in workspace agent instructions and design system skills to prevent GPU compositing and highlight clipping regressions in all future development.

# Asterfold 3.7.1

## Design System, Accessibility & Ergonomics Hardening

- **WCAG AA contrast compliant**: darkened light-theme secondary text (`#5f6168`) for crisp readability (> 5.4:1 contrast ratio) and fixed search field placeholder opacity.
- **Zero-flash new tab opening**: synchronized dark canvas pre-paint color (`#16171a`) in bootstrap styles, eliminating pre-hydration background flicker.
- **Improved touch targets and spacing**: increased bookmark row heights (20px compact / 22px standard / 26px spacious; 36px on touch devices), enlarged context menu actions (32px), and optimized board add buttons.
- **Typography metrics & glyph safety**: normalized typography to integer sizes (11px, 12px, 13px, 14px; 500/600 weights) and set `line-height: 1.25` to protect Cyrillic and diacritic descenders from boundary clipping.
- **Stable layout engine**: preserved user-defined board column sizes during bookmark addition to prevent abrupt grid shifts; eliminated vertical track jumping.
- **Clear interactive states**: added context menu target highlight (`is-menu-open`), designed empty board drop zones with dashed outlines, and unified 2px high-contrast keyboard focus rings.
- **Accessibility & localization**: dynamically synchronized document language in popup to avoid screen reader mispronunciation; removed dead styles.

# Asterfold 3.7.0

## Glass on PCs without a GPU

- **Translucent boards without hardware acceleration**: when Chrome renders without a GPU, Auto picks the Lightweight mode (formerly “No transparency”), which now shows translucent boards with plain alpha blending instead of solid white or dark cards. Blur stays off there.
- **Light and dark themes match**: the light theme lets more of the background through for the same Glass transparency, so it no longer looks like solid white cards while the dark theme looks like glass.
- **Soft highlight under the pointer** on glass boards; it is off for touch, while dragging, in Lightweight and with reduced motion.
- **Readable at every setting**: Glass transparency now goes from 0% (solid boards in every mode) to 60%, and boards keep text contrast over solid and gradient backgrounds; Settings says when the system's reduce-transparency setting is what makes surfaces solid.

# Asterfold 3.6.4

## Main-Screen Glass Follows Your Settings

- **Boards are glass again in the light theme**: new profiles start at 34% glass transparency instead of 18%, so boards show the wallpaper through a frosted tint in Maximum quality and Balanced instead of reading as flat white or grey cards. Existing profiles keep the transparency they saved; move the Glass transparency slider to change it.
- **Smooth glass follows the slider**: boards in Smooth glass used a fixed 72% tint and ignored Glass transparency, so they looked more transparent than Maximum quality. They now use your setting with a little extra tint (no live blur, no refraction) and are never more transparent than Maximum quality at the same setting.
- **No transparency is fully opaque**: boards previously kept a 4% see-through tint; they are now solid.
- **Regular and Clear**: Clear is a lighter tint of the same glass (80% of the Regular tint). Switching the style no longer overwrites the transparency you set with a fixed value. Profiles that chose Clear before keep the 66% transparency that choice saved, so their boards become slightly clearer.
- **Settings say what is actually off**: in Smooth glass, Glass transparency and Glass style stay adjustable and only Blur and wallpaper filters are locked, with a note that says so. No transparency still locks all glass controls.
- **Readable secondary text on glass**: the empty-board hint and empty-workspace text use a stronger secondary colour on glass (about 5:1 in both themes).
- **Unchanged**: Reduce transparency, increased contrast and forced colours always give solid boards; Pages → Boards → Bookmarks, launcher placement, drag and drop, Privacy Mode and the pre-paint theme are untouched. Permissions stay `storage` + `favicon`, optional `bookmarks`, no host access.
- **Tests**: a new real-extension pixel test measures how much of the background passes through a board in every tier and both themes.
- **Build tooling**: the development-only `brace-expansion` override moves from 5.0.9 to 5.0.12 to close three newly published denial-of-service advisories in the ESLint toolchain. It is not part of the extension package.

# Asterfold 3.6.3

## Liquid Glass Finish

- **One finish on every glass surface**: the launcher, its menu and hint, spotlight search, context menus, dropdowns, dialogs, Settings and first-run tiles, toasts, the selection toolbar, the drag preview and the empty state now share one layered material: frosted body, a soft specular sheen from the top-left, and a lit rim (bright upper edge, faint lower counter-light, hairline inner ring).
- **Concentric corners**: corner radii come from shared tokens and nested rows follow them, so menu items and popovers line up with their container.
- **Edge lens in Maximum quality only**: the launcher menu and the search field bend the frosted backdrop slightly at their rim; the interior and all text stay sharp. At most two surfaces refract at once, displacement maps are bounded to 320 px and regenerated only on size changes, and everything is released when the surface closes or the tier changes.
- **Other tiers unchanged**: Balanced keeps its short blur; Smooth glass and No transparency stay free of live blur and refraction.
- **Accessibility**: Reduce transparency, Increase contrast and forced colors switch the lens off immediately; increased contrast now turns every glass surface solid with a defined edge, and forced colors covers the drag preview, empty state and first-run tiles too.
- **Boards untouched**: the main screen, Pages → Boards → Bookmarks, launcher placement and drag and drop behave exactly as before.
- **Permissions unchanged**: `permissions: ["storage", "favicon"]`, optional `bookmarks`, empty `host_permissions`, no remote code, no network requests.

# Asterfold 3.6.2

## One-Screen First Run

- **Setup on one screen**: the three-step wizard is replaced by one screen with three glass tiles (language, bookmarks, appearance) and a single "Open my workspace" button. No step counter, close button or Continue/Back.
- **Import in one click**: choosing Chrome requests bookmark access in the same click; choosing an HTML file or Asterfold backup opens the file picker directly. The tile shows the result ("Bookmarks: 3 · boards: 2"), a Skip duplicates switch and Retry after a denied permission.
- **Live appearance preview**: wallpaper thumbnails, theme and density apply to a live preview and to the wallpaper behind the dialog; the accent follows the chosen wallpaper.
- **Fixed**: the setup dialog reused the launcher hint's class, which pushed "Skip setup" outside the window; the step bar covered content while scrolling; the dialog moved initial focus away from the language picker; tile shadows were clipped into a visible rectangle in the light theme; empty placeholder boards behind the dialog were removed.
- **Unchanged**: nothing is written until the button is pressed; skipping asks for confirmation and keeps defaults; permissions stay `storage` + `favicon`, optional `bookmarks`, no host access.
- **Localization**: new copy in all 12 languages.

# Asterfold 3.6.1

## Real Frosted Glass on Boards

- **Boards are now frosted glass**: boards had no backdrop blur in any rendering tier, so the wallpaper showed through sharply and the Glass blur setting had no effect on them. Boards now blur the wallpaper through a tiered `--board-filter` token driven by the Glass blur setting.
- **Tiered by rendering mode**: Maximum quality uses the full blur with saturation, Balanced caps the blur at 8px for integrated graphics, Smooth glass and No transparency keep boards blur-free; `prefers-reduced-transparency` always disables it.
- **Bookmarks inherit the glass**: bookmark rows sit on the frosted board surface; their hover and selection fills stay translucent.
- **Glass drag preview**: the floating preview while dragging a bookmark or board uses the shared glass material instead of a hard-coded opaque grey.
- **Empty state frost**: the empty-workspace card uses the same board frost.
- **Tests**: new invariants require boards to blur only through the tier token and keep the drag preview on the shared material.
- **Permissions unchanged**: `permissions: ["storage", "favicon"]`, optional `bookmarks`, empty `host_permissions`.

# Asterfold 3.6.0

## One Glass Material, Spotlight Search and Single-Screen Settings

- **One material everywhere**: the launcher, search, Settings, Trash, dialogs, context menus and toasts now use the same glass as the boards instead of opaque grey panels. Surfaces differ only in tint density.
- **Four rendering tiers**: Maximum quality (live blur), Balanced (lighter blur for integrated graphics), Smooth glass (transparency without live blur) and **No transparency** (solid surfaces for PCs without a GPU). The tier is applied before first paint; `prefers-reduced-transparency` is always respected.
- **Fixed: "No transparency" actually applies**: choosing the solid mode previously resolved to Smooth glass because of the legacy low-power flag.
- **Fixed: Blur slider**: the glass blur setting now drives the blur of menus, search and the Settings backdrop.
- **Launcher menu**: current page and counts, page chips, search shortcut hint and a privacy switch with proper `menuitemcheckbox` semantics.
- **Spotlight search**: a floating search field with results below it; matches on the current page are lit directly on the boards while everything else dims, and cleared when search closes.
- **Settings on one screen**: tiles for background, glass, theme, layout, rendering, animations, data & privacy, language and diagnostics, with a live background preview, visual alignment diagrams and a settings filter.
- **Accent from the background**: the accent colour follows the wallpaper or gradient (or a colour you pick) and is automatically adjusted to at least 3:1 contrast.
- **Smoother, lighter motion**: a single spring curve, compositor-only animation (`transform`/`opacity`), shorter fade-only motion in No transparency mode and with reduced motion.
- **Faster new tabs on weak PCs**: the GPU renderer probe is cached for a week and its WebGL context is released immediately.
- **Permissions unchanged**: `permissions: ["storage", "favicon"]`, optional `bookmarks`, empty `host_permissions`, no remote code, no network requests.

# Asterfold 3.5.5

## Chrome Web Store Packaging & Favicon Release Finalization

- **Chrome-Native Site Favicons Preserved**: Preserves browser-owned native site favicon rendering via Chrome MV3 `favicon` API (`chrome.runtime.getURL("/_favicon/")`) with high-DPI resolution scaling (16/32/48/64px).
- **Chrome Web Store Compliance**: Fully documented and synchronized `favicon` permission justification in store submission documentation and developer dashboard answers.
- **Air-Gapped Privacy Invariants**: Strict zero-telemetry boundary, zero host permissions (`host_permissions: []`), zero third-party favicon network requests, and complete Privacy Mode icon suppression to local neutral vector graphics (`Globe`).
- **Verified Production Release**: Fresh bit-for-bit reproducible release package generated from `main`, verified through complete multi-tier automated test suites, Windows 11 compatibility stress fixtures, and SLSA provenance attestation.

# Asterfold 3.5.4

## Restore Chrome-Native Site Favicons & Refine Bookmark Motion

- **Real Chrome-Provided Favicons Restored**: Restores browser-owned `chrome.runtime.getURL("/_favicon/")` resolution for saved, validated HTTP(S) bookmarks. Asterfold uses no third-party favicon provider, no direct website requests, no host permissions, no binary icon cache, and ignores legacy remote favicon fields.
- **High-DPI Resource Selection**: Dynamically calculates optimal Chrome favicon sizes from rendered CSS icon dimensions and device pixel ratio, normalizing to bounded Chrome buckets (`[16, 32, 48, 64]`). Preserves aspect ratio with `object-fit: contain` in stable layout slots with zero layout shift.
- **Consistently Applied Across Surfaces**: Real site favicons are seamlessly rendered in Bookmark Cards, Bookmark Editor previews, and Search Palette result items (with domain monogram fallback).
- **Privacy-Safe Invariants**: Missing or failed favicons display a local neutral vector fallback (`Globe`). In Privacy Mode, favicon URLs are never constructed or rendered in the DOM, preventing site identity disclosure.
- **Premium Bookmark Micro-Motion**: Refines bookmark card interactions with subtle favicon micro-scale (`scale(1.05)`) over `180ms cubic-bezier(.2,.8,.2,1)` and crisp active press feedback (`scale(0.98)` over `90ms`). Drag transforms are preserved on the outer sortable element without coordinate contention. Transforms are strictly suppressed in `prefers-reduced-motion: reduce`, compatibility/software performance profiles, and low-power modes.
- **Explicit Manifest & Store Disclosures**: Adds intentional low-privilege `favicon` permission (`permissions: ["storage", "favicon"]`), keeping `optional_permissions: ["bookmarks"]` and empty `host_permissions: []`. Fully documented with Chrome Web Store permission justifications.

# Asterfold 3.5.3

## Zero-Permission Manifest & Friction-Free Chrome Web Store Submission

- **Eliminated `favicon` Permission (AF-STORE-001)**: Completely removed the `favicon` permission from the Chrome Manifest V3 manifest (`permissions: ["storage"]` only, with optional on-demand `["bookmarks"]`).
- **Friction-Free Chrome Web Store Developer Dashboard**: Eliminates the store publication blocker ("A justification for favicon is required") by requiring 0 permission justifications and 0 data usage questionnaires on the Chrome Web Store Developer Dashboard.
- **Privacy-First Local Icon Fallbacks**: Bookmark icons render locally using standard high-contrast SVG vector icons without querying `_favicon` or making any external network requests.
- **Preserved All Security Invariants**: Zero host permissions (`host_permissions: []`), zero `activeTab`, zero `alarms`, zero `contextMenus`, and zero network requests.
- **Synchronized Documentation & QA Suites**: All unit tests, Playwright MV3 e2e specs, store submission documents, and security review documents updated and validated for 3.5.3.

# Asterfold 3.5.2

## Full Audit Remediation, Data Integrity & Supply-Chain Hardening

- **Chrome Refresh Idempotency (AF-DATA-001)**: Added machine-readable `source` and `sourceId` to `Page` entity model with Dexie Schema 10 migration. Chrome bookmark import and refresh identify the target page by identity rather than title, eliminating duplicate page creation on refresh and preserving user local renames.
- **Folder Identity Isolation (AF-DATA-002)**: Chrome bookmark folders are grouped by stable folder source ID (`chrome:<folderSourceId>`). Folders with identical names under different parent paths remain distinct boards, bookmarks across different folders never cross-merge, and local board renames survive refreshes.
- **Complete Supply-Chain SBOM (AF-SC-001)**: Rewrote SBOM generation to extract the full npm lockfile v3 dependency graph across all 461 packages with valid SPDX 2.3 identifiers, purl package coordinates, and dependency relationships. Added deterministic SBOM validation in release pipeline.
- **Zero Vulnerabilities (AF-DEP-001)**: Upgraded test framework (`vitest`, `@vitest/coverage-v8` to 4.1.11), bringing both production and development vulnerability audits to 0.
- **Safe Unicode Entity Decoding (AF-ROB-001)**: HTML bookmark import parser strictly checks Unicode scalar value boundaries (`0x0000..0xD7FF`, `0xE000..0x10FFFF`) and rejects surrogate code points, eliminating `RangeError` crashes on malformed files.
- **Pruned Message Protocol (AF-MSG-001)**: Cleaned up browser extension messaging contracts, removing obsolete message types and legacy error codes.
- **Clean CI Workflows (AF-CI-002)**: Removed 8 legacy versioned workflows, standardizing on the 4 canonical CI, CodeQL, Pages, and Release workflows.
- **Synchronized Security Documentation (AF-DOC-001)**: Security review updated with `STATUS: CURRENT` for 3.5.2 and `STATUS: HISTORICAL` for 3.1.0; all privacy policies and store disclosures aligned to 3.5.2.

# Asterfold 3.5.1

## Chrome-Owned Favicons and Refined Bookmark Motion

- **Real Favicons by Default**: Restores Chrome's browser-owned `_favicon` resource for saved, validated HTTP(S) bookmarks. Asterfold uses no third-party favicon provider, direct website request, host permission, binary icon cache, or remote favicon value from bookmark data.
- **High-DPI Resource Selection**: Favicon resources are selected from standard Chrome-friendly sizes using the rendered icon size and device pixel ratio, while the UI preserves aspect ratio with `object-fit: contain` and a stable layout box.
- **Privacy-Safe Fallback**: Missing or failed favicons use a neutral globe icon. Privacy Mode does not construct or render the favicon resource, so it does not disclose the saved site identity.
- **Minimum Permission Surface**: Adds only the `favicon` permission beside `storage`; `bookmarks` remains optional, `host_permissions` remains empty, and `activeTab`, `alarms`, and `contextMenus` remain absent.
- **Quiet Adaptive Motion**: Moves bookmark hover motion from the dnd-kit sortable wrapper to an inner visual surface, preventing transform contention during drag. Quality and Balanced profiles use a restrained lift; Compatibility, Software, Low Power, and reduced-motion states disable spatial hover motion.

# Asterfold 3.5.0

## Advanced Multi-Point Gradient Background Customization

- **Configurable 1–10 Gradient Points**: Users can customize background gradients with 1 to 10 points, tuning color, spatial position (X/Y coordinates with quick presets for Top-Left, Top-Right, Center, Bottom-Left, Bottom-Right), radial spread, opacity, and toggle visibility per point.
- **5 Curated Starter Presets**: Built-in presets designed for visual harmony and contrast:
  - **Current**: Dynamically derives from the workspace theme's accent color.
  - **Cool**: Deep oceanic blues, teals, and cyan tones.
  - **Aurora**: Vibrant northern lights with emerald greens, purples, and amber glows.
  - **Warm**: Dusk and sunset glows featuring magenta, peach, and warm ambers.
  - **Neutral**: Subtle, refined slate and graphite tones for focused minimalist workflows.
- **Harmonic Random Gradient Generator**: One-click curated randomizer that uses color harmony algorithms (triadic, analogous, complementary) and spatial distribution anchors to create visually pleasing, non-clashing gradient layouts every time.
- **Tiered Performance Profile Compatibility**: Gradient compilation integrates seamlessly into Asterfold's multi-tier rendering architecture. Quality and Balanced profiles render full multi-layer gradients, Compatibility mode supports clean layered fallbacks, and Software mode clamps to the top 3 dominant points for maximum responsiveness on legacy GPUs.
- **Apple-Style Progressive Disclosure**: Settings Appearance UI presents a clean, non-overwhelming preset selector and quick randomizer by default, with an expandable point inspector for fine-grained coordinate and color editing.

## Smart Bookmark Name Recovery During Import

- **Human-Readable Brand Casings**: Automatically recovers clean, canonical brand casings for over 100 popular services (such as YouTube, GitHub, Google Docs, Notion, Figma, Linear, Spotify, Discord, Reddit, and more) when imported bookmark titles are missing or unusable.
- **Service Subdomain & Multi-Part TLD Handling**: Accurately recognizes subdomains (e.g., `docs.google.com` → "Google Docs", `gist.github.com` → "GitHub Gist") and multi-part public suffixes (`.co.uk`, `.com.au`, `.co.jp`, etc.) without awkward truncations.
- **100% User Title Preservation**: Strictly preserves meaningful user-assigned titles. Recovery triggers only when the title is empty, whitespace, a generic placeholder (such as "Bookmark", "Untitled", "New Tab"), or a raw URL string.
- **Zero-Network Invariant**: Operates entirely in-memory on the client device with zero network calls, zero tracking, and absolute privacy.

## Verification & Architecture

- **Full Test Suite & E2E Verification**: 54 test files (418 tests) passing across Vitest and Playwright real-MV3 unpacked browser automation suites.
- **Complete 12-Locale Localization**: All 14 new gradient customization keys fully localized across English, Russian, Kazakh, German, Spanish, French, Italian, Portuguese, Polish, Ukrainian, Turkish, and Dutch with zero untranslated English leakage.
- **Zero Privileged Permissions**: Maintained strict least-privilege manifest (`permissions: ["storage"]`, optional on-demand `bookmarks` with immediate revocation, empty `host_permissions`).

# Asterfold 3.4.1

## Comprehensive Privacy Hardening & Permission Minimization

- **Zero Privileged Permissions**: Completely removed `activeTab`, `contextMenus`, `alarms`, and `favicon` permissions from the extension manifest.
- **Strict Least-Privilege Manifest**: Retained only `permissions: ["storage"]` (used exclusively for ephemeral `chrome.storage.session` shoulder-surfing visual Privacy Mode synchronization) and user-initiated `optional_permissions: ["bookmarks"]`.
- **Zero Browsing Activity Inspection**: Asterfold does not query active tabs, does not inspect active-tab URLs or titles, and has no context menu sinks or background alarm polling loops.
- **Immediate Permission Revocation**: Chrome Bookmarks access is requested strictly on-demand when the user clicks "Import from Chrome" or "Refresh from Chrome", and is guaranteed to be revoked immediately via `browser.permissions.remove` in a `finally` block upon read completion or failure.

## Non-Destructive Idempotent Chrome Bookmark Synchronization (Database Schema 9)

- **IndexedDB Schema 9**: Upgraded Asterfold's local database to Schema 9, adding `sourceId` index to `boards` and `bookmarks` without data loss or structural alteration of existing user content.
- **Stable Source ID Mapping**: Chrome bookmark import and refresh link items via their stable Chrome node IDs (`sourceId`), enabling repeated non-destructive overlay merges without duplicating bookmarks.
- **User Customization Preservation**: Re-importing or refreshing from Chrome never overwrites local bookmark notes, custom titles, or positions, and never deletes custom user-created bookmarks or boards.

## Deterministic Local Monogram Avatars

- **Zero Remote & Extension Favicon Leakage**: Eliminated all calls to `chrome.runtime.getURL("/_favicon/...")` and external favicon endpoints.
- **Deterministic Avatars**: Bookmark cards render high-contrast, beautiful deterministic letter/monogram avatars generated directly from hostname and title strings in memory, ensuring absolute privacy and zero history leakage.

## Privacy-Neutral Extension Launcher Popup

- **Offline Workspace Dashboard**: Refactored the toolbar action popup into a privacy-neutral launcher displaying local workspace metrics (Pages, Boards, Bookmarks count), a direct "Open Asterfold" launcher, an on-demand "Refresh from Chrome" action, and a quick settings link.
- **Zero Active-Tab Queries**: The popup operates 100% locally without invoking `browser.tabs.query` or accessing any open browser tabs.

## Verification

- Verified across all quality gates: `npm run typecheck`, `npm run lint`, all unit & integration test suites (`npm test`), 600-card stress benchmarks (`npm run test:stress`), source security scanner (`npm run scan:source`), store asset validation (`npm run validate:store`), Playwright real-MV3 unpacked E2E suite (`npm run test:e2e`), and bit-for-bit reproducible packaging (`npm run release:repro`).

# Asterfold 3.4.0

## Multi-tier performance profile architecture

- Introduced 6-tier rendering architecture (`auto`, `quality`, `balanced`, `compatibility`, `software`, `custom`) for seamless scalability from integrated/legacy GPUs (AMD Radeon HD/R5/R7, Intel HD Graphics, SwiftShader, Mesa) to high-refresh displays.
- Implemented live hardware detection heuristics (`classifyPerformanceMode` and `recommendPerformanceProfile`) providing plain-language, localized recommendation rationales.
- Implemented `balanced` mode with capped 10px blur, static wallpaper transforms, and single-layer subtle shadows; `compatibility` and `software` modes maintain 0px blur and opaque surfaces.

## Modernized Settings UX & zero-data-loss controls

- Added segmented performance profile selector and real-time hardware recommendation banner in Appearance settings.
- Added "Restore Defaults" button with localized confirmation dialog (`settings.resetDefaultsConfirm`) resetting theme, layout, rows, and retention without deleting user bookmarks or boards.
- Added "Restart Welcome Tour" action in Data & Privacy allowing users to safely re-experience the onboarding wizard without data loss.

## Zero-leakage localization across 12 locales

- Modularized translations into dedicated per-language dictionaries under `src/i18n/locales/` (`ru`, `kk`, `en`, `es`, `de`, `fr`, `it`, `pt`, `pl`, `uk`, `tr`, `nl`).
- Expanded dictionary to 275 keys per language with 100% placeholder parity, zero missing keys, and zero English leakage in non-English interfaces.
- Fully localized onboarding messages across all 12 languages.

## E2E test runner modernization

- Updated Playwright test runners to use Chrome for Testing with `--headless=new`, ensuring reliable MV3 service worker lifecycle event delivery in headless environments.

## Verification

- Gated by version consistency, dependency audits, source security scans, TypeScript strict checks (`npm run typecheck`), ESLint (`npm run lint`), all 51 unit & integration test suites (387 tests), 600-bookmark stress testing (`npm run test:stress`), Playwright MV3 E2E test suites (`npm run test:e2e`), store asset validation, and deterministic reproducible ZIP packaging (`npm run release:repro`).

## Previous release details

# Asterfold 3.3.0

## Interface clarity and accessibility

- Redesigned Settings navigation as keyboard-operable semantic tabs, with one predictable content scroll region and progressive Appearance controls.
- Reduced first-run setup to Welcome, Import and Appearance while retaining local, preview-first and atomic import behavior.
- Unified Quick Save with the shared semantic color system, improved constrained-height behavior and announced save/error feedback to assistive technology.
- Bounded search input and preserved the existing local-first, zero-telemetry and least-privilege MV3 model.

## Verification

- Validated with version consistency, source security scan, TypeScript, ESLint, unit/integration tests, production build, Store asset validation, production dependency audit and deterministic release reproducibility checks.

## Previous release details

# Asterfold 3.2.3

## Chrome Web Store privacy practices & zero-history disclosure correction

- Corrected Chrome Web Store developer declarations: confirmed that Asterfold does not collect web browsing history, website content, or user data. Asterfold is a 100% local-first visual bookmark workspace; user bookmarks are stored exclusively on-device in IndexedDB.
- Hardened Chrome bookmark import in Settings: unified Chrome bookmark extraction with `readChromeBookmarks(true)`, guaranteeing that the optional `bookmarks` permission is requested on-demand only during reading and immediately revoked via `browser.permissions.remove`, preventing persistent permission warnings in Chrome settings.
- Updated store documentation, submission checklists, and privacy statements to clarify that user-curated local bookmarks are not web history.

## Runtime

- No new permissions, no host permissions.
- Strictly zero-telemetry, zero remote scripts, zero dynamic code.
- Immediate revocation of optional `bookmarks` permission post-import.

## Verification

- Gated by version consistency, dependency audits, source security scans, TypeScript strict checks, ESLint, unit/integration test suites (382 tests), store asset validation, deterministic package verification, and reproducible ZIP generation.

# Asterfold 3.2.2

## Design-system hardening

- Unified Quick Save with Light/Dark/System semantic theme tokens and the active accent while keeping opaque, weak-PC-safe surfaces.
- Corrected startup theme and Motion Off behavior, blocking-overlay orchestration, lazy overlay feedback, bookmark reveal, and toast timing.
- Added container-aware Board columns, responsive hit areas, mobile Board sizing, Settings scrolling, and performance-mode affordance fixes.
- Added regression coverage for startup motion, overlay invariants, Board column behavior, and toast lifecycle.
- Pinned the patched Nano ID 3.3.17 upstream commit in the development toolchain; runtime permissions and local-first behavior are unchanged.

## Verification

- Release remains gated by version consistency, dependency audits, source scan, typecheck, lint, coverage, Store validation, reproducible Linux/Windows packaging, real MV3/accessibility E2E, compatibility stress testing, exact 2.2.3 upgrade E2E and CodeQL.

# Asterfold 3.2.1

## Store listing

- Updated the Chrome extension name to `Asterfold — Visual Bookmark Workspace` while keeping `short_name` as `Asterfold`.
- Refined English and Russian Chrome Web Store copy around the actual New Tab visual bookmark workspace use case.
- Replaced stale `Balanced` terminology with the current rendering labels and synchronized the Store category to `Workflow & Planning`.
- Synchronized submission values, checklist, README and privacy-policy version metadata for 3.2.1.

## Runtime

- No new permissions or host permissions.
- No change to Asterfold's core bookmark-workspace functionality.
- No change to local-first storage behavior, backend/network behavior or optional Chrome bookmark import model.

## Verification

- Release remains gated by version consistency, dependency audits, source scan, typecheck, lint, coverage, Store validation, reproducible Linux/Windows packaging, real MV3 E2E, stress testing, exact 2.2.3 upgrade E2E and CodeQL.

## Previous release details

# Asterfold 3.2.0

## Guided first-run setup

- Opens a localized four-step setup only for genuinely fresh installations.
- Lets users choose the interface language, import source, initial appearance and final review before any workspace write.
- Supports Chrome bookmarks, browser-exported HTML and validated Asterfold JSON backups.
- Keeps import parsing and preview local, abortable and off the main UI path.

## Safe upgrades and recovery

- Migrates every existing Asterfold database to schema 8 with onboarding already completed, so updates never display the blocking wizard.
- Requests the optional Chrome bookmarks permission only after an explicit user action and removes it after reading.
- Commits onboarding once, validates workspace invariants and restores a recovery backup on failure.
- Requires explicit confirmation before skipping guided setup.

## Appearance and accessibility

- Previews theme, mode, density, rows and bundled wallpaper choices without persisting them before Finish.
- Uses an opaque responsive dialog, trapped keyboard focus, reduced-motion support and localized accessible names.
- Preserves the existing flash-free startup path and weak-GPU compatibility mode.

## Verification

- Adds unit and integration coverage for onboarding state, migration, localization, Chrome permission handling, rollback and idempotency.
- Adds real unpacked-MV3 E2E coverage proving fresh-profile completion and non-reappearance.
- Retains strict typecheck, lint, coverage, security, CodeQL, deterministic Linux/Windows packaging, accessibility, Windows stress and exact 2.2.3 upgrade gates.

## Previous release details

# Asterfold 3.1.4

## Opaque, readable interface surfaces

- Makes Settings, editors, search, move dialogs, Quick Save and every dropdown surface fully opaque in both light and dark themes.
- Prevents wallpaper and workspace content from bleeding through menus, forms and popovers.
- Uses theme-aware borders, focus rings and shadows without GPU-heavy live backdrop filters.

## Custom adaptive dropdowns and locale flags

- Replaces visible native selects with one accessible Asterfold listbox system across the extension.
- Supports pointer input, Arrow keys, Home, End, Enter, Space, Escape, Tab and typeahead search.
- Positions menus above or below according to the available viewport and keeps them inside the screen.
- Replaces text country codes with local SVG flags that render consistently on Windows, macOS and Linux.

## Reliable Appearance controls

- Applies theme, background, glass, opacity, blur, dimming, wallpaper blur and saturation changes immediately.
- Persists rapid slider input with a short debounce instead of writing IndexedDB on every pointer frame.
- Flushes pending settings safely when Settings closes and preserves uploaded-wallpaper metadata.

## Weak-PC and Windows 11 optimization

- Preserves the Radeon R5 230/Caicos compatibility path and avoids classifying missing WebGL as software rendering.
- Uses compatibility-safe opaque controls, compositor-safe motion and no live backdrop blur in constrained modes.
- Keeps reduced-transparency and reduced-motion preferences authoritative.

## Verification

- Adds dedicated custom-select coverage for pointer, keyboard, typeahead, disabled states, adaptive placement and outside-click behavior.
- Retains strict global coverage thresholds instead of lowering them.
- Retains security scans, dependency review, CodeQL, deterministic Linux/Windows packaging, Store validation, real MV3 accessibility/visual E2E, Windows stress and exact 2.2.3 upgrade gates.

## Previous release details

## 3.1.3 — Flash-free new-tab startup

## Flash-free new-tab startup

- Paints a dark critical surface before React and the main stylesheet load.
- Restores a strictly validated local visual snapshot for the canvas and bundled wallpaper.
- Keeps React hidden until IndexedDB, the selected theme and wallpaper resolve, then reveals the final workspace once.
- Applies final theme variables before the first visible React frame and keeps a five-second failure fallback.

## Entrance motion

- Fades the final wallpaper without animating blur or filters.
- Introduces a restrained board stagger and launcher rise using opacity and transform only.
- Runs only during initial startup and respects both reduced-motion and the Asterfold motion preference.

## Verification

- Adds unit/static coverage for snapshot validation, denied storage, critical resource ordering and reduced-motion behavior.
- Adds a real unpacked-MV3 frame-sampled regression for white flashes, visible loading frames and opacity reversals.
- Retains audit, source scan, typecheck, lint, coverage, Store validation, deterministic packaging, MV3 E2E, stress and exact upgrade checks.

## Previous release details

## 3.1.2 — Original-quality uploaded wallpapers

## Original-quality uploaded wallpapers

- Stores the exact user-selected raster file without resizing, recompression or format conversion.
- Preserves the original pixel dimensions, MIME type and byte-for-byte image payload.
- Uses the original asset in Quality and Compatibility Glass, including the Radeon R5 230 path.
- Generates a separate high-quality WebP fallback capped at a 1920-pixel long edge only for software rendering.
- Accepts Chrome-decodable JPG/JPEG/JFIF, PNG, WebP, AVIF, GIF, BMP and ICO files using content-signature validation instead of unreliable operating-system MIME labels.
- Raises safe local limits to 64 MiB per original image, 16,384 pixels per side and 120 megapixels.

## Backup compatibility

- Backup format 4 preserves the original uploaded raster format and exact source bytes.
- Restore validates the original signature, dimensions, byte count and separate WebP compatibility asset.
- Backup formats 1–3 remain readable; version 3 WebP wallpaper backups continue to restore.
- File import capacity is raised to 128 MiB for backups containing a large original wallpaper.

## Verification

- Adds unit coverage for JPG, PNG, WebP, AVIF, GIF, BMP and ICO signatures.
- Verifies that a 7680×4320 source remains byte-identical while only its software fallback is resized.
- Adds real unpacked-MV3 E2E coverage for a 3840×2160 upload, IndexedDB source-size equality and renderer-specific CSS asset selection.
- Retains typecheck, lint, coverage, Store validation, deterministic Linux/Windows packaging, CodeQL, 600-card stress and exact 2.2.3 upgrade gates.

## Compatibility note

Wallpapers uploaded by 3.1.0 or 3.1.1 were already converted before storage, so their discarded original pixels cannot be reconstructed automatically. Re-upload the original file once in 3.1.2 to recover full source quality.


## Previous releases

- **3.1.1 — Wallpaper, Settings and import polish:** licensed 4K built-in wallpapers, opaque Settings, language flags and immediate navigation to imported Pages.
- **3.1.0 — Windows 11 adaptive performance:** Radeon R5 230/Caicos detection, Compatibility Glass, compositor-safe motion and 600-bookmark stress gates.
- **3.0.1 — Verified release pipeline:** exact-SHA tag gating, deterministic Linux/Windows packaging, SBOM, provenance and attestations.
- **3.0.0** was an internal release candidate and was superseded by 3.0.1 before publication.
