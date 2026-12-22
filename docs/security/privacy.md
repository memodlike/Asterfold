# Asterfold privacy policy

Effective date: 22 December 2026<br>
Policy version: 4.0.0<br>
Applies to: Asterfold 4.0.0 for Chrome

Asterfold replaces the Chrome new tab with a local-first visual workspace for organizing and opening bookmarks. It processes the information needed for those features strictly on the user's device. It does not collect, record, track, or monitor general browsing history.

## Information Asterfold processes

Asterfold may process and store:

- bookmark URLs, titles, custom labels, opening mode and order;
- Pages, Boards, layout choices and other workspace settings;
- Trash records and retention settings;
- bookmark data from a file selected by the user;
- local backup and restore data;
- text the user pastes into the workspace or the Paste links dialog, read only from that user-initiated paste event to find links; Asterfold never reads the clipboard on its own and needs no clipboard permission;
- a wallpaper image selected by the user, preserved locally in its original raster format and dimensions, plus a separate Full HD software-rendering copy and technical metadata such as dimensions and stored size;
- small raster website icons that come inside an imported browser bookmark file or an Asterfold backup; they are validated and stored locally with the bookmark.

This information may include personal or sensitive content if the user puts such content in bookmark names, URLs, imported files or images. Asterfold uses it only to provide the requested bookmark-workspace features.

## Where information is stored

Workspace records and uploaded assets are stored locally in the user's Chrome profile, primarily in IndexedDB. Search indexes and import previews are created locally. Older installations may retain legacy diagnostic snapshot records created by an earlier version; version 4.0.0 does not create new snapshots. The temporary Privacy Mode state is stored in session storage so popup and New Tab stay consistent; Chrome clears that value when the browser session ends. To paint the correct theme and rendering mode before the page loads, the New Tab page keeps a small startup record (light or dark theme, canvas colour, built-in wallpaper name, motion preference and rendering tier) and the graphics renderer name reported by Chrome (refreshed at most weekly) in the extension's own `localStorage`. An accent colour may be computed locally from a wallpaper the user selects. To ask for a Chrome Web Store rating at most once per release, the New Tab page also keeps, in the same `localStorage`, the date it was first opened, how many separate days it has been used and when the rating invitation was last shown or answered; choosing **Rate Asterfold** only opens the Asterfold reviews page in the Chrome Web Store in a new tab, and nothing is sent by Asterfold itself. None of these values leave the device.

Asterfold 4.0.0 has no application backend, account system or cloud synchronization. The default build has zero permissions, no host permissions and no active-tab queries. It makes no request to the developer or to any third-party service; the only network requests the application itself can make are the optional site-icon image loads described below. Data is not sent to the developer.

Website icons need no extension permission. Icons that come inside a bookmark file exported by a browser are stored locally with the bookmark. For other bookmarks the New Tab page may load `/favicon.ico` directly from the bookmarked site itself, as an ordinary image request without a referrer; no favicon service, developer server or other third party is involved, and the request reveals to that site only that its icon was requested. A site without an icon is remembered locally and a coloured letter is shown instead. This can be switched off in Settings → Data & privacy → Site icons, after which no icon request is made. Privacy Mode never loads or shows site icons.

## How information is used

Local information is used to:

- display and organize Pages, Boards and bookmarks;
- open a bookmark in the user-selected mode;
- search the local workspace;
- import, export, restore and diagnose local data;
- show an optional local wallpaper;
- move deleted items to Trash and apply the selected retention period.

The information is not used for advertising, profiling, credit decisions or any purpose unrelated to the extension's single purpose.

## Sharing, sale and human access

Asterfold does not:

- transmit user data to the developer;
- sell user data;
- share user data with third parties;
- use advertising, affiliate tracking, analytics, telemetry or behavioral profiling;
- allow the developer or its personnel to read the user's local workspace;
- use remote scripts or executable code.

The local Chrome profile, operating system, browser sync settings outside Asterfold and destinations opened by the user remain subject to their own security and privacy behavior.

## Permissions

Asterfold 4.0.0 operates with ZERO permissions (`permissions: []`, `optional_permissions: []`, `host_permissions: []`). It does not request access to tabs, browsing history, web pages, or storage permissions.

Asterfold 4.0.0 does NOT request `activeTab`, `contextMenus`, `alarms`, `storage`, `favicon`, or `bookmarks`. Asterfold never inspects active tabs, background browsing activity, or context menus, and makes zero telemetry calls. Site icons are stored locally or loaded as plain images from the bookmarked site itself (see above); no permission is involved.

## Import, backup and deletion

File import and validation run locally, whether the file is chosen, dropped onto the tab or pasted as text. Asterfold does not upload an imported file. **Save picture** (Settings → Data & privacy) draws the visible Boards on this computer and saves a PNG only when the user asks; bookmark and Board names are left out unless the user turns them on, and always in Privacy Mode. The picture is not sent anywhere.

The user can export a versioned JSON backup or bookmark data in supported text formats. An exported file is saved only to the location chosen through the browser. A backup can contain bookmark URLs, titles, workspace structure, settings and supported local assets; it should be protected like any other personal file.

Users can delete individual items, restore them from Trash, permanently empty Trash, or remove the extension and its local site data. Before removal or replacement, export a backup if the data matters.

## Wallpapers and legacy icon values

Uploaded wallpapers are signature-validated, decoded for safety and stored locally without resizing or recompressing the original file. A separate bounded WebP copy is generated only for software rendering. Remote wallpaper URLs are not accepted. Website icons imported with bookmarks are accepted only as small PNG, JPEG or WebP data and are stored locally. Removing or replacing a wallpaper may remove unreferenced local copies during cleanup.

## Privacy Mode

Privacy Mode hides bookmark titles in the rendered interface, removes them from accessible labels and context actions, disables clipboard actions, and prevents construction of the local search index while the mode is active.

Privacy Mode is shoulder-surfing protection, not encryption. The underlying local database is not encrypted by Asterfold and may be accessible to the Chrome profile, operating system or anyone who controls the device.

## Children

Asterfold is a general-purpose productivity tool and is not directed specifically to children. It does not knowingly collect information through a developer-operated service because no such service exists in version 4.0.0.

## Limited Use

> The use of information received from Google APIs will adhere to the Chrome Web Store User Data Policy, including the Limited Use requirements.

Русский перевод: использование информации, полученной через API Google, соответствует политике пользовательских данных Chrome Web Store, включая требования Limited Use. Точная обязательная английская формулировка приведена выше без изменений.

## Changes to this policy

If a future release adds a backend, cloud synchronization, telemetry or another material data practice, this policy must be updated before that feature is released. The effective date and policy version will change when the policy changes materially.

## Contact

Questions and privacy requests can be submitted through the public project issue tracker:

<https://github.com/memodlike/Asterfold/issues>

Repository: <https://github.com/memodlike/Asterfold>
