# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager is **Yarn** (`yarn.lock`). Note: the README says `yarn start`, but there is no `start` script — use `dev`.

- `yarn install` — install dependencies
- `yarn dev` — Vite dev server
- `yarn build` — `vite build`, then `scripts/prerender.js` (fetches only the current season, ~3 API requests; see below)
- `yarn build:spa` — `vite build` only, no prerendering (offline)
- `yarn preview` — serve the built `dist/`
- `yarn prettier` — format the whole repo (Prettier 2.8, config in `.prettierrc`: single quotes, semicolons)

There is no test runner and no linter configured. Don't invent test commands.

## Architecture

Vanilla JS + SCSS SPA bundled by Vite 4 (no framework), prerendered to static pages at build time. `index.html` loads `src/js/main.js` as a module and `src/scss/main.scss` directly. `package.json` has `"type": "module"`.

**Shared DOM-free core.** `src/js/api.js` (fetch with pagination: the API caps `limit` at 100 and some 1950s seasons have >100 drivers), `src/js/render/tables.js` (API JSON → table HTML string), and `src/js/tabs.js` (per-tab fetch path, cache key, renderer, URL slug, title) are imported by both the browser and the Node prerender script. Keep them free of `document`/`window` and use explicit `.js` extensions in their imports, since Node resolves them without Vite.

**Data flow.** All standings come from the Jolpica/Ergast-compatible API at `https://api.jolpi.ca/ergast/f1/` (`src/js/constants/apiUrl.js`). In the browser, fetching goes through `src/js/localStorage.js`:

- Responses are cached in one `localStorage` key (`f1`) as `{ [queryId]: { data, updateDate } }`, where `queryId` is e.g. `2024Races`, `2024Drivers`, `2024Constructors`.
- A cached entry is reused only if its day-of-month and month match today; otherwise it is refetched. Day/month comparison only, not a 24h window — don't "fix" this without checking intent.
- While fetching, `dataLoadingScreen.js` writes a spinner into `#main-content`, unless `showLoading: false` is passed (used for the background refresh on prerendered pages).

**Rendering.** There is no virtual DOM: `generateTable.js` looks up the selected tab in `TABS`, gets the data, and assigns the renderer's HTML string to `#main-content` via `innerHTML` (ignoring responses superseded by a newer selection). `main.js` is the single composition root: it wires all event listeners and holds the global UI state (`selectedMainButton`, `yearGlobal`, `language`, `isDarkTheme`) as module-level `let`s, passing them as arguments to the render functions.

**Prerendering.** `scripts/prerender.js` runs after `vite build` and writes `dist/<year>/<races|drivers|constructors>/index.html` for every season since 1950, plus a prerendered `dist/index.html` (current season's races), `sitemap.xml`, and `robots.txt`. It fills the empty text elements and `#main-content` in the built template (English only), rewrites `./assets` paths for the nested depth, and sets `<body data-tab data-year data-root>`. `main.js` reads those attributes for its initial state, refreshes the table in the background, and pushes `<year>/<slug>/` URLs (relative to `data-root`) on navigation. In `yarn dev` there are no data attributes, so the URL never changes. The API is a free public service limited to 500 requests/hour, so be frugal: finished seasons are committed in `data/seasons/` and never refetched, and a normal build fetches only the current season (~3 requests, spaced 8s apart, giving up after two slow retries on 429). A finished season missing from `data/seasons/` is fetched once and written there, and the script prints a reminder to commit it (happens once a year, in January). `PRERENDER_OFFLINE=1` builds from local data with zero requests; use it when iterating on the prerender locally. Never delete `data/seasons/` or loop builds against the live API. The API returns 403 to Node's default User-Agent. Set `SITE_URL` to change the absolute URL used for canonical links and the sitemap.

**Shared DOM handles.** `src/js/variables/documentElements.js` resolves all element references once at import time; `colors.js` holds the JS-side hex values used for hover/selected button states. Anything that needs a DOM node should import from there rather than calling `getElementById` again.

**i18n.** Two languages (`en`, `pl`) are hardcoded as `if (lang === ...)` branches in each render function and in `changeInterfaceLanguage.js`. There is no translation file; a new string means editing every branch.

**Theme.** Dark mode is a `darktheme` class toggled on a fixed list of elements in `main.js` (the list is duplicated in the initial-load block and the switch handler — keep them in sync). The theme preference is stored in the `isF1WebsiteDarkTheme` cookie via `setCookie.js`/`getCookie.js`. Table row striping for dark mode is the `tr-dark` class, which is also set by the render functions. The SCSS mirrors this in `darkTheme.scss` and `variables/_colors.scss`.

**Country/flag lookup.** `countryCodes.js` is a large static table mapping country name, nationality, and ISO CCA2 code; flags are loaded from `flagcdn.com` by that code. Driver and constructor nationality strings from the API must match entries here, or the flag and title come out as `-`/undefined.

**Styling.** SCSS partials are imported by `main.scss` and organised by component (navbar, sidebar, table, footer, …). Breakpoints come from `@include-media` via `_include-media.scss`.

## Deployment

Pushing to `master`, a weekly schedule (Mondays 06:00 UTC, to refresh current-season pages), or a manual dispatch runs `.github/workflows/main.yml`: `yarn install && yarn build`, then publishes `./dist` to GitHub Pages with `peaceiris/actions-gh-pages`. Don't commit `dist/`. `vite.config.js` sets `base: './'` so the built assets work from a Pages subpath — keep relative paths in new asset references.
