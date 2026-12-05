// Runs after `vite build`. Turns the single-page app into one static HTML page
// per season and tab (dist/<year>/<races|drivers|constructors>/index.html),
// with the table already rendered, so crawlers and the AdSense reviewer see
// real content without running JavaScript. Also prerenders dist/index.html
// and writes sitemap.xml and robots.txt.
//
// The client (src/js/main.js) picks the season/tab up from <body data-*>,
// refreshes the table in the background and keeps the URL in sync.
//
// API responses are cached in .cache/api/. A season's cache entry is reused
// only if it was fetched after that season ended (in a later calendar year),
// so the current season is always fetched fresh.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAllPages } from '../src/js/api.js';
import { FIRST_SEASON, TABS, pagePath, pageTitle } from '../src/js/tabs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CACHE_DIR = path.join(ROOT, '.cache', 'api');

// Absolute URL of the deployed site, used for canonical links and the sitemap.
const SITE_URL = new URL(
  process.env.SITE_URL ??
    'https://karolstawowski.github.io/Formula_1_Standings_Website/'
).href.replace(/\/?$/, '/');

const CURRENT_YEAR = new Date().getFullYear();

// Jolpica allows bursts of 4 requests/s and 500 requests/hour.
const MIN_REQUEST_INTERVAL_MS = 350;
const MAX_RETRIES = 5;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let lastRequestAt = 0;
let requestCount = 0;

async function getJson(url) {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequestAt + MIN_REQUEST_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();
    requestCount++;

    // The API's Cloudflare front end answers 403 to Node's default User-Agent.
    const response = await fetch(url, {
      headers: { 'User-Agent': 'f1-standings-prerender' },
    });
    if (response.ok) return response.json();

    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= MAX_RETRIES) {
      throw new Error(`Request failed (${response.status}): ${url}`);
    }
    const retryAfter = Number(response.headers.get('retry-after'));
    const delay = retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt;
    console.warn(`  ${response.status} for ${url}, retrying in ${delay}ms`);
    await sleep(delay);
  }
}

async function getSeasonData(apiPath, year) {
  const cacheFile = path.join(CACHE_DIR, apiPath.replace(/\//g, '_') + '.json');
  try {
    const cached = JSON.parse(await readFile(cacheFile, 'utf8'));
    if (new Date(cached.fetchedAt).getFullYear() > year) return cached.data;
  } catch {
    // No usable cache entry.
  }

  const data = await fetchAllPages(apiPath, getJson);
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(
    cacheFile,
    JSON.stringify({ fetchedAt: new Date().toISOString(), data })
  );
  return data;
}

function hasItems(data) {
  const m = data.MRData;
  const list = m.StandingsTable?.StandingsLists?.[0];
  const items =
    m.RaceTable?.Races ?? list?.DriverStandings ?? list?.ConstructorStandings;
  return Boolean(items?.length);
}

function description(tab, year) {
  switch (tab) {
    case 'races':
      return `Formula 1 ${year} season calendar: every Grand Prix with its round, country, circuit and qualifying and race dates.`;
    case 'driverChampionship':
      return `Formula 1 ${year} World Drivers' Championship standings: positions, teams and points of every driver.`;
    case 'constructorChampionship':
      return `Formula 1 ${year} World Constructors' Championship standings: positions, nationality and points of every team.`;
  }
}

const escapeAttr = (text) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Replaces the content of the (initially empty) element with the given id.
function fillElement(html, id, content) {
  const pattern = new RegExp(`(id="${id}"[^>]*>)[\\s\\S]*?(</)`);
  if (!pattern.test(html)) throw new Error(`#${id} not found in template`);
  return html.replace(pattern, (_, open, close) => open + content + close);
}

function renderPage(template, { tab, year, root, canonical, data, indexable }) {
  let html = template;

  // Asset URLs in the Vite output are relative to dist/ ("./assets/...").
  html = html.replace(/(src|href)="\.\//g, `$1="${root}`);

  html = html
    .replace('<html lang="mul">', '<html lang="en">')
    .replace(
      /<title>[\s\S]*?<\/title>/,
      `<title>${pageTitle(tab, year)}</title>`
    )
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*(")/,
      `$1${escapeAttr(description(tab, year))}$2`
    )
    .replace(
      '</head>',
      `  <link rel="canonical" href="${canonical}" />\n` +
        (indexable ? '' : '    <meta name="robots" content="noindex" />\n') +
        '  </head>'
    )
    .replace(
      '<body>',
      `<body data-tab="${tab}" data-year="${year}" data-root="${root}">`
    );

  // Static English text the client would otherwise fill in on load.
  html = fillElement(html, 'season-name', `Season ${year}`);
  html = fillElement(html, 'sidebar-title', 'Season');
  html = fillElement(html, 'races-text', 'Races');
  html = fillElement(html, 'driver-championship-text', 'Driver standings');
  html = fillElement(
    html,
    'constructor-championship-text',
    'Constructor standings'
  );
  html = fillElement(html, 'footer-author', 'Author: Karol Stawowski');
  html = fillElement(html, 'main-content', TABS[tab].render(data, 'en', false));

  return html;
}

async function main() {
  const template = await readFile(path.join(DIST, 'index.html'), 'utf8');
  if (template.includes('data-root=')) {
    throw new Error(
      'dist/index.html is already prerendered; run `yarn build` (vite build first).'
    );
  }
  const sitemapUrls = [SITE_URL];
  let pageCount = 0;

  for (let year = CURRENT_YEAR; year >= FIRST_SEASON; year--) {
    for (const tab of Object.keys(TABS)) {
      const data = await getSeasonData(TABS[tab].apiPath(year), year);
      const indexable = hasItems(data);
      const url = SITE_URL + pagePath(tab, year);
      const isHome = year === CURRENT_YEAR && tab === 'races';

      const html = renderPage(template, {
        tab,
        year,
        root: '../../',
        // The home page shows the same content, so it is the canonical one.
        canonical: isHome ? SITE_URL : url,
        data,
        indexable,
      });
      const outDir = path.join(DIST, String(year), TABS[tab].slug);
      await mkdir(outDir, { recursive: true });
      await writeFile(path.join(outDir, 'index.html'), html);
      pageCount++;

      if (isHome) {
        await writeFile(
          path.join(DIST, 'index.html'),
          renderPage(template, {
            tab,
            year,
            root: './',
            canonical: SITE_URL,
            data,
            indexable: true,
          })
        );
      } else if (indexable) {
        sitemapUrls.push(url);
      }
    }
    process.stdout.write(`\rPrerendered seasons down to ${year}`);
  }
  process.stdout.write('\n');

  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    sitemapUrls.map((url) => `  <url><loc>${url}</loc></url>\n`).join('') +
    '</urlset>\n';
  await writeFile(path.join(DIST, 'sitemap.xml'), sitemap);
  await writeFile(
    path.join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`
  );

  console.log(
    `Wrote ${pageCount} season pages, index.html, sitemap.xml (${sitemapUrls.length} URLs) ` +
      `and robots.txt; made ${requestCount} API requests.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
