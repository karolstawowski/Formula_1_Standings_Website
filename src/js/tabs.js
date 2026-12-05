// Single source of truth for the three views (navbar tabs): how to fetch,
// cache, render and address each one. Shared by the browser and the
// prerender script, so it must stay DOM-free.
import {
  renderConstructorsTable,
  renderDriversTable,
  renderRacesTable,
} from './render/tables.js';

export const FIRST_SEASON = 1950;

export const TABS = {
  races: {
    slug: 'races',
    label: 'Race Calendar and Results',
    queryId: (year) => `${year}Races`,
    apiPath: (year) => `${year}`,
    render: renderRacesTable,
  },
  driverChampionship: {
    slug: 'drivers',
    label: 'Driver Standings',
    queryId: (year) => `${year}Drivers`,
    apiPath: (year) => `${year}/driverStandings`,
    render: renderDriversTable,
  },
  constructorChampionship: {
    slug: 'constructors',
    label: 'Constructor Standings',
    queryId: (year) => `${year}Constructors`,
    apiPath: (year) => `${year}/constructorStandings`,
    render: renderConstructorsTable,
  },
};

// Path of a season/tab page relative to the site root, e.g. "2024/drivers/".
export function pagePath(tab, year) {
  return `${year}/${TABS[tab].slug}/`;
}

export function pageTitle(tab, year) {
  return `${year} Formula 1 ${TABS[tab].label} | F1 Standings`;
}
