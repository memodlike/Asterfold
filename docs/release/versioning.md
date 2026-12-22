# Asterfold versioning

Asterfold follows `MAJOR.MINOR.PATCH`.

- `MAJOR`: incompatible product/data model step.
- `MINOR`: compatible capability or substantial security/data hardening.
- `PATCH`: compatible bug, visual or localization fix.

`2.2.0` adds strict trust-boundary validation, migration/backup guarantees, self-rebalancing ordering, bounded wallpaper processing, accessibility gates and deterministic packaging while preserving Pages → Boards → Bookmarks.

`2.2.1` removes an unused permission, completes wallpaper-aware backup v3 and adds Chrome Web Store submission materials.

`2.2.2` fixes selection backups, merge isolation, privacy presentation, Quick Save pairing, bounded media, Page actions and transactional bulk operations.

`3.1.0` introduced the Windows 11 adaptive performance renderer, Compatibility Glass and stress gates for legacy GPUs.

`3.1.1` added licensed 4K built-in wallpapers, an opaque Settings surface, language flags and import-first navigation.

`3.1.2` is the original-quality wallpaper patch release. It follows the 3.1.1 wallpaper/UI polish build and preserves uploaded raster sources without changing extension permissions or the local-first data model.

`3.1.3` is the flash-free new-tab startup patch. It adds a critical first-paint surface, waits for the resolved theme and wallpaper before revealing the workspace, and keeps entrance motion compositor-safe and reduced-motion-aware.

`4.0.0` marks the step from a workspace built by hand to one filled from an existing collection: files from other browsers and tools are dropped anywhere on the tab. The data model and backup v4 are unchanged. It is also the first version under GPL-3.0.

`3.0.1` was the final Store-readiness patch. It fixes popup destination state, cross-context session Privacy Mode, scoped restore safety, authoritative URL normalization, bounded/cancellable imports, HTML description round-trips, atomic free-grid moves, transactional settings, default-Page metadata and removal of inaccessible runtime snapshots while retaining the legacy store for migration compatibility.

Git tags and GitHub Releases use a `v` prefix, for example `v3.1.3`. Package and MV3 manifest use the numeric version `3.1.3`.


> Version 3.0.0 was an internal unreleased release candidate and was superseded by 3.0.1 before publication.
