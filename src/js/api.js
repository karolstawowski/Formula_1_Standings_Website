// DOM-free API access, shared by the browser (localStorage.js) and the
// build-time prerender script (scripts/prerender.js).
import { API_URL } from './constants/apiUrl.js';

// Jolpica caps `limit` at 100. Early seasons have more than 100 classified
// drivers (e.g. 1952 has 103), so standings must be paginated.
const PAGE_SIZE = 100;

// Returns the array of items a response is paginated over, or null if the
// response has no items (e.g. constructor standings before 1958).
function paginatedItems(json) {
  const data = json.MRData;
  if (data.RaceTable) return data.RaceTable.Races;
  const list = data.StandingsTable?.StandingsLists?.[0];
  return list?.DriverStandings ?? list?.ConstructorStandings ?? null;
}

// Fetches `${API_URL}${path}.json` and merges all pages into one response
// shaped like a single unpaginated one. `getJson` is injectable so the build
// script can add throttling and retries.
export async function fetchAllPages(path, getJson = defaultGetJson) {
  const pageUrl = (offset) =>
    `${API_URL}${path}.json?limit=${PAGE_SIZE}&offset=${offset}`;

  const first = await getJson(pageUrl(0));
  const items = paginatedItems(first);
  const total = Number(first.MRData.total);

  for (let offset = PAGE_SIZE; items && offset < total; offset += PAGE_SIZE) {
    const page = await getJson(pageUrl(offset));
    items.push(...(paginatedItems(page) ?? []));
  }

  first.MRData.limit = String(total);
  first.MRData.offset = '0';
  return first;
}

async function defaultGetJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url}`);
  }
  return response.json();
}
