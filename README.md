<div align="center">
  <img src="store-assets/icons/icon.svg" alt="Kick Viewer Count icon" width="128" height="128">
  <h1>Kick Viewer Count</h1>
  <p>A browser extension that reveals hidden viewer counts on Kick.com.</p>

  <a href="https://chromewebstore.google.com/detail/kick-viewer-count/dnklmheigdhehllkoeafalakgajjiemp">
    <img src="https://img.shields.io/badge/Chrome_Web_Store-Available-4285F4?logo=googlechrome&logoColor=white&style=for-the-badge" alt="Available in Chrome Web Store">
  </a>

  <br>

  [![Chrome Web Store Version](https://img.shields.io/chrome-web-store/v/dnklmheigdhehllkoeafalakgajjiemp?label=chrome)](https://chromewebstore.google.com/detail/kick-viewer-count/dnklmheigdhehllkoeafalakgajjiemp)
  [![Chrome Web Store Users](https://img.shields.io/chrome-web-store/users/dnklmheigdhehllkoeafalakgajjiemp)](https://chromewebstore.google.com/detail/kick-viewer-count/dnklmheigdhehllkoeafalakgajjiemp)
  [![Chrome Web Store Rating](https://img.shields.io/chrome-web-store/rating/dnklmheigdhehllkoeafalakgajjiemp)](https://chromewebstore.google.com/detail/kick-viewer-count/dnklmheigdhehllkoeafalakgajjiemp)

  <br>

  <a href="https://addons.mozilla.org/en-US/firefox/addon/kick-viewer-count/">
    <img src="https://img.shields.io/badge/Firefox_Add--ons-Available-FF7139?logo=firefox&logoColor=white&style=for-the-badge" alt="Available on Firefox Add-ons">
  </a>

  <br>

  [![Firefox Add-on Version](https://img.shields.io/amo/v/kick-viewer-count?label=firefox)](https://addons.mozilla.org/en-US/firefox/addon/kick-viewer-count/)
  [![Firefox Add-on Users](https://img.shields.io/amo/users/kick-viewer-count)](https://addons.mozilla.org/en-US/firefox/addon/kick-viewer-count/)
  [![Firefox Add-on Rating](https://img.shields.io/amo/rating/kick-viewer-count?label=rating)](https://addons.mozilla.org/en-US/firefox/addon/kick-viewer-count/)

  <br>

  <a href="https://microsoftedge.microsoft.com/addons/detail/kick-viewer-count/giojjfejghijolckdlkocggmbdmjchpm">
    <img src="https://img.shields.io/badge/Edge_Add--ons-Available-0078D4?logo=microsoftedge&logoColor=white&style=for-the-badge" alt="Available on Microsoft Edge Add-ons">
  </a>

  <br>

  [![Edge Add-on Version](https://img.shields.io/badge/dynamic/json?label=edge&query=$.version&url=https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/giojjfejghijolckdlkocggmbdmjchpm)](https://microsoftedge.microsoft.com/addons/detail/kick-viewer-count/giojjfejghijolckdlkocggmbdmjchpm)
  [![Edge Add-on Users](https://img.shields.io/badge/dynamic/json?label=users&query=$.activeInstallCount&url=https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/giojjfejghijolckdlkocggmbdmjchpm)](https://microsoftedge.microsoft.com/addons/detail/kick-viewer-count/giojjfejghijolckdlkocggmbdmjchpm)
  [![Edge Add-on Rating](https://img.shields.io/badge/dynamic/json?label=rating&query=$.averageRating&url=https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/giojjfejghijolckdlkocggmbdmjchpm)](https://microsoftedge.microsoft.com/addons/detail/kick-viewer-count/giojjfejghijolckdlkocggmbdmjchpm)
</div>

---

<div align="center">
  <img src="store-assets/screenshots/following.png" alt="Viewer counts beside LIVE in the Following sidebar and on a stream card" width="99%">
  <br>
  <img src="store-assets/screenshots/channel.png" alt="Full viewer count below the Subscribe button on a live channel" width="49%">
  <img src="store-assets/screenshots/browse.png" alt="Viewer count beside LIVE on a Browse card" width="49%">
</div>

---

Kick Viewer Count is a browser extension for Kick.com that shows viewer counts that are not displayed by the site. It captures data Kick pages already load and injects viewer count indicators on livestream cards, the sidebar, and channel headers where no native count is shown. On Home, Browse and category pages, the extension can request missing counts directly from Kick. On Home, it only requests channel details for cards marked LIVE when no fresh count is available.

All captured data stays in memory during the page session. The extension does not use an external backend and does not transmit viewer-count data outside the local browser.

Supported target browsers:

- Google Chrome
- Mozilla Firefox
- Microsoft Edge

## What's new in 2.0.0

- On Kick’s redesigned stream cards, hidden counts appear beside **LIVE** so the language label stays readable. Cards with a visible viewer count keep Kick’s own number.
- Live channel headers show the full count again. Opening the channel profile keeps live counts off clips and past broadcasts.
- When Kick reports a channel has gone offline, the extension clears its cached live badge.
- The extension skips unrelated page activity and batches viewer count updates while streams load.

## Local Development

Install dependencies and start a local WXT development build:

```sh
npm install
npm run dev
```

Browser-specific development commands are also available:

```sh
npm run dev:chrome
npm run dev:firefox
npm run dev:edge
```

## Assets

Runtime extension assets live in `public/` and are copied into the packaged extension. WXT auto-discovers extension icons from `public/icons/16.png`, `public/icons/48.png`, and `public/icons/128.png`, so those files do not need to be manually listed in `wxt.config.ts`.

Store listing and source media are kept outside the extension bundle under `store-assets/`. The 1280 × 800 PNG screenshots for Following, Channel, and Browse are in `store-assets/screenshots/`. The source icon SVG is in `store-assets/icons/icon.svg`.

## Technical Overview

This project uses WXT and TypeScript with a minimal dependency footprint.

There are two runtime entrypoints:

- **`page-hook.content.ts`** — runs in the `MAIN` world at `document_start`, before any Kick scripts execute. Patches `Response.prototype.json` to intercept API responses, then forwards captured payloads to the content script via `window.postMessage`. Also patches `Function.prototype.toString` so that patched functions return their original native source string, defeating `.toString()`-based tamper checks. Running at `document_start` ensures Kick's own scripts never see an unpatched reference — they save the already-patched version from the beginning, so reference-equality anti-tamper checks also pass.

- **`content.ts`** — runs in the isolated extension world at `document_start`. Listens for `postMessage` events from the page hook, normalizes captured payloads into in-memory state, and schedules debounced DOM updates.

### Network capture

Captured responses come from these endpoints:

- Sidebar livestream recommendations: `https://web.kick.com/api/v1/recommendations/livestreams/sidebar`
- General livestream recommendations: `https://web.kick.com/api/v1/recommendations/livestreams`
- Featured livestreams: `https://web.kick.com/api/v1/livestreams/featured`
- Channel details: `https://kick.com/api/v2/channels/{slug}`
- Followed channels: `https://kick.com/api/v2/channels/followed`
- Current viewers: `https://kick.com/current-viewers`
- User livestreams: `https://kick.com/api/v1/user/livestreams`

Stream/list responses are normalized into shared stream models keyed by channel slug and, when available, livestream ID. The `/current-viewers` response is normalized separately by numeric livestream ID because it does not include channel slugs.

### DOM injection

DOM injection is slug-based rather than endpoint-page-based. Injectors look for Kick DOM elements that expose channel slugs, read the best fresh stream record from the in-memory store, and add or update extension-owned elements only when a native Kick viewer count is not already visible. Extension-added elements are marked with `data-kvc-viewer-count="true"`, `data-kvc-target`, and `data-kvc-slug`.

Current DOM injectors target:

- Livestream cards
- Sidebar following and recommended channel rows
- Live channel headers

DOM updates are batched within a short fixed window after SPA navigation, DOM mutations, and content script initialization, so ongoing page activity cannot keep postponing a count update. When switching channels, the header uses cached data immediately; if that data has expired, it can reuse the exact count still displayed in the matching sidebar row until fresh data arrives. On `/`, `/browse` and `/category/*` routes, the content script actively fetches same-origin channel details for missing-count cards and polls `/current-viewers` for the discovered livestream IDs while the user remains on that route.

## License

MIT
