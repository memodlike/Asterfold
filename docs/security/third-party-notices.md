# Third-party notices

Asterfold application code, product mark, themes, copy, and layout are original and licensed under [GPL-3.0](../../LICENSE). The built-in wallpapers are Pexels photos, credited in [WALLPAPER_CREDITS.md](../legal/WALLPAPER_CREDITS.md). The following direct packages are used under permissive licenses. Their full license texts remain available in each package distribution and upstream repository.

## Runtime dependencies

| Package | Version | License | Purpose |
| --- | ---: | --- | --- |
| `@dnd-kit/core` | 6.3.1 | MIT | Accessible drag sensors and collision system |
| `@dnd-kit/sortable` | 10.0.0 | MIT | Sortable/multi-container behavior |
| `@dnd-kit/utilities` | 3.2.2 | MIT | Transform utilities |
| `dexie` | 4.4.4 | Apache-2.0 | IndexedDB transactions and migrations |
| `dexie-react-hooks` | 4.4.0 | Apache-2.0 | Reactive IndexedDB queries |
| `lucide-react` | 0.545.0 | ISC | Consistent interface icons |
| `minisearch` | 7.2.0 | MIT | Local full-text search |
| `react`, `react-dom` | 19.2.0 | MIT | User interface runtime |
| `zod` | 4.1.10 | MIT | External-data and message validation |

## Build, test, and type dependencies

| Package group | Versions | License |
| --- | --- | --- |
| WXT / React module | `wxt` 0.20.27, `@wxt-dev/module-react` 1.1.3 | MIT |
| Vite / React plugin | `vite` 7.3.6, `@vitejs/plugin-react` 5.1.0 | MIT |
| TypeScript / Node and React types | TypeScript 5.9.3 and installed `@types/*` | Apache-2.0 / MIT |
| ESLint toolchain | ESLint 9.38.0 and installed plugins/configs | MIT |
| Vitest / Testing Library / jsdom | Vitest 4.1.10, Testing Library 16.3/6.9, jsdom 27.0.1 | MIT |
| Playwright / axe-playwright | 1.56.1 / 4.12.1 | Apache-2.0 / MPL-2.0 |
| fake-indexeddb | 6.2.4 | Apache-2.0 |

No code was copied from LumiList or from projects considered only during architecture research. The MPL-2.0 axe test adapter is listed above and is a development-only dependency. The browser/Chromium binary used for QA is not distributed in the release archives.
