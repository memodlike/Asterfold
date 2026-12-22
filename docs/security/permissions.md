# Permission rationale

Asterfold requests nothing. The manifest ships with `permissions: []`, `optional_permissions: []` and `host_permissions: []`, no content scripts and no remotely hosted code. Chrome names one thing, at install and in `chrome://extensions` → Details: "Replace the page you see when opening a new tab". Every new-tab extension has that line, because it comes from the new-tab override itself, not from a permission. There is no line about bookmarks, history, tabs or websites, and site access reads "This extension has no additional site access".

| Need | How it works without a permission |
| --- | --- |
| Chrome bookmarks | Chrome exports them to a file; the user drops that file anywhere on the tab |
| Site icons | Stored from the export file, or loaded as a plain image from the bookmarked site (can be switched off) |
| Workspace data | IndexedDB, which needs no `storage` permission |
| Privacy Mode shared with the popup | Session storage of the extension's own pages |
| Picture of the tab | Drawn on a canvas from Asterfold's own layout, not captured from the screen |

## Why `bookmarks` is not even optional

An optional permission looks harmless because nothing is shown at install. It does not stay that way. Tested on clean Chromium profiles on 22 December 2026 with a minimal extension that has no new-tab override:

| State | Text in `chrome://extensions` → Details → Permissions |
| --- | --- |
| No permission in the manifest | This extension requires no special permissions |
| `bookmarks` optional, not granted | This extension requires no special permissions |
| `bookmarks` granted once | Read and change your bookmarks |
| Then removed with `permissions.remove()` | Read and change your bookmarks |
| Then the browser restarted | Read and change your bookmarks |

After a single grant the bookmarks line stays for good, even when the extension has given the permission back. So `bookmarks` must not be added, not even as an optional permission. See ADR-024.

The release validator fails on any permission, host permission or content script, on source maps, environment files, remote scripts, embedded executable data URLs, secrets and wrong icon sizes. The extension-page CSP is exactly:

```text
script-src 'self'; object-src 'self'; base-uri 'self'
```
