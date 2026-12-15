# Workspace Rules for Asterfold (Chrome Extension Manifest V3)

You are operating inside **Asterfold**, a high-performance, local-first visual bookmark workspace for Google Chrome New Tab built with Manifest V3, WXT, Vite, React 19, and IndexedDB (Dexie).

## 1. Google Chrome Manifest V3 Invariants
- **No Remote Executable Code**: Never load external scripts, `eval()`, `new Function()`, or dynamic imports from remote URLs (`https://...`). All code must be bundled locally.
- **Service Worker Ephemeral Lifecycle**: Background Service Workers in MV3 terminate when idle. Never rely on global in-memory variables for persistent state; persist critical state to `chrome.storage.local` or IndexedDB. Use `chrome.alarms` instead of long-running `setInterval`.
- **Minimum Permissions Principle**:
  - Zero-permission policy: strictly empty `permissions: []`, `optional_permissions: []`.
  - Keep `host_permissions: []` empty. Never introduce broad URL match patterns (`<all_urls>`, `*://*/*`).
- **Strict Content Security Policy**:
  - CSP must strictly enforce: `extension_pages: "script-src 'self'; object-src 'self'; base-uri 'self'"`.

## 2. Security, Privacy & Zero-Telemetry Invariants
- **Zero-Telemetry Policy**: Never collect, transmit, or exfiltrate user data, bookmarks, search queries, or analytics. No network calls to third-party tracking services. The only application network requests allowed are plain `<img>` loads of `/favicon.ico` from the bookmarked site itself (no favicon service, no `fetch`, no referrer), behind the Site icons switch and never in Privacy Mode.
- **Dangerous DOM Sinks**: Never use `dangerouslySetInnerHTML`, `element.innerHTML =`, `outerHTML =`, `insertAdjacentHTML`, or `document.write`. Always render via safe React JSX bindings or `textContent`.
- **Input & URI Sanitization**:
  - Disallow or sanitize executable URI schemes (`javascript:`, `vbscript:`, unsanitized `data:text/html`). Only safe schemes (`http:`, `https:`, `chrome:`, `chrome-extension:`, `file:`) are permissible for bookmark links.
  - Bound user input length (titles, descriptions, search queries) to prevent UI denial-of-service.
- **File Import Bounds**:
  - Enforce bounds on imported files (max size, max bookmarks count) and sanitize filenames during backup import/export.

## 3. Extension UI/UX & Performance Invariants
- **Zero-Flash New Tab Startup**:
  - Critical dark/light theme CSS and startup theme snapshot must apply synchronously before React hydrates, preventing white-screen flashes upon opening new tabs.
- **GPU & Low-Spec PC Compatibility**:
  - Support tiered rendering profiles: `Quality` (backdrop-filter blur), `Balanced` (short blur), `Compatibility` / "Smooth glass" (translucency that follows the Glass transparency setting, without live blur or SVG refraction), and `Software` / "Lightweight" (no blur, refraction or moving highlight; overlays stay solid). Over a wallpaper both no-blur tiers frost the boards with a small pre-blurred copy of the wallpaper painted under the tint (`appearance/frost.ts`, `boards/boardFrost.ts`): never `backdrop-filter`, never `background-attachment: fixed`, nothing recomputed per frame. Glass transparency at 0% gives solid boards in every tier. Reduced transparency, increased contrast and forced colors always resolve to readable opaque surfaces.
  - Use compositor-only CSS properties (`transform`, `opacity`) for animations. Never animate heavy box-shadows, layout dimensions, or large full-screen blurs.
- **GPU Compositing & Pointer Highlight Artifact Prevention (Ironclad Rule for All AI Agents)**:
  - **Never use `contain: paint` on elements with rounded corners or moving highlights**: `contain: paint` clips child layers to a hard rectangular bounding box (`border-box`) without respecting `border-radius`. When cursor highlights (`.board__glare`) reach the edges/corners, `contain: paint` chops them off into sharp 90-degree square edges and rectangular artifacts. Always use `overflow: hidden; border-radius: inherit;` (with `contain: layout style;` excluding `paint`) so highlights smoothly clip to the actual rounded boundary.
  - **Never promote cursor-following glare elements with `will-change: transform` over `backdrop-filter` surfaces**: Promoting moving glare/highlight layers to independent hardware layers (`will-change: transform`) over elements using `backdrop-filter: blur(...)` forces Chromium's Skia rasterizer to invalidate and re-composite rectangular backdrop tiles (damage rects) every frame. This creates visible square/tile flashing and horizontal seam lines. Simple 2D pointer highlights must composite in the local layer without `will-change: transform`. A 3D transform (`translate3d`, `translateZ`) or an `opacity` transition/animation promotes the layer just the same: move the glare with a 2D `translate(...)` and switch its opacity without a transition (guarded by `tests/boardRenderingInvariants.test.ts` and the CDP layer-tree check in `e2e/glass.spec.ts`).
  - **Never apply `content-visibility: auto` with synthetic `contain-intrinsic-size` to dynamic CSS Grid workspace boards**: Boards in CSS Grid have dynamically stretched row heights. Applying `content-visibility: auto` with fixed `contain-intrinsic-size` creates synthetic height boundary lines and rendering steps across rows of cards. New Tab workspace boards are above-the-fold and must render naturally without artificial containment steps.
- **Accessibility & Contrast**:
  - Maintain WCAG AA contrast (minimum 4.5:1 for body text, 3:1 for large display elements) in both Light and Dark modes.
  - Interactive elements must be keyboard-accessible with visible focus rings and valid ARIA roles.
  - Respect `prefers-reduced-motion` across all transitions.

## 4. Release & Web Store Compliance
- **Single Purpose Policy**: Asterfold's single purpose is a visual workspace for bookmark organization on Chrome New Tab. Any feature diverging from this core mission violates CWS policies.
- **Deterministic Packaging**: Release artifacts must be reproducible across platforms with byte-for-byte verifiable hashes, SBOM, and provenance metadata.
- **Runtime-Only ZIP**: Never include source files, tests, scripts, `.git`, or markdown documentation in the production Chrome Web Store ZIP archive.
