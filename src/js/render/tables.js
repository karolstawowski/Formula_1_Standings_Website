// DOM-free table renderers: API response in, HTML string out.
// Used by the browser (generateTable.js) and by scripts/prerender.js.
import {
  findCountryCodeByCountryName,
  findCountryCodeByNationality,
  findCountryNameByNationality,
} from '../countryCodes.js';
import { convertDateToString } from '../dateConversionFunctions.js';

const FLAGS_URL = 'https://flagcdn.com/';

const HEADERS = {
  races: {
    en: ['Round', 'Country', 'Grand Prix', 'Qualifying', 'Race', 'Circuit'],
    pl: ['Runda', 'Kraj', 'Grand Prix', 'Kwalifikacje', 'Wyścig', 'Nazwa toru'],
  },
  drivers: {
    en: ['Position', 'Driver', 'Number', 'Country', 'Team', 'Points'],
    pl: ['Pozycja', 'Kierowca', 'Numer', 'Kraj', 'Zespół', 'Ilość punktów'],
  },
  constructors: {
    en: ['Position', 'Constructor', 'Country', 'Points'],
    pl: ['Pozycja', 'Zespół', 'Kraj', 'Ilość punktów'],
  },
};

const NO_DATA = {
  en: 'No data available for this season.',
  pl: 'Brak danych dla tego sezonu.',
};

function table(headers, rows, lang) {
  const body = rows.length
    ? rows.join('')
    : `<tr><td colspan="${headers.length}">${NO_DATA[lang]}</td></tr>`;
  return `
    <table>
      <thead>
        <tr>${headers.map((header) => `<th> ${header} </th>`).join('')}</tr>
      </thead>
      <tbody>${body}</tbody>
    </table>`;
}

function flagCell(countryCode, title, alt, style = '') {
  return `
        <td title="${title ?? '-'}"${style}>
          <img class="flag" src="${FLAGS_URL}${countryCode}.svg" alt="${
    alt ?? '-'
  }"/>
        </td>`;
}

function rowOpen(darkTheme) {
  return darkTheme ? "<tr class='tr-dark'>" : '<tr>';
}

function standingsItems(data, key) {
  return data.MRData.StandingsTable?.StandingsLists?.[0]?.[key] ?? [];
}

export function renderRacesTable(data, lang, darkTheme, now = Date.now()) {
  let isNextRaceFound = false;

  const rows = data.MRData.RaceTable.Races.map((race) => {
    const raceDate = new Date(
      race.date && race.time ? race.date + 'T' + race.time : '-'
    );
    const qualifyingDate = new Date(
      race.Qualifying?.date && race.Qualifying?.time
        ? race.Qualifying.date + 'T' + race.Qualifying.time
        : '-'
    );
    const country = race.Circuit.Location.country ?? '-';

    let open = rowOpen(darkTheme);
    if (raceDate > now && !isNextRaceFound) {
      open = "<tr class='tr-next-race'>";
      isNextRaceFound = true;
    }

    return `${open}
        <td style="min-width: 20px;"> ${race.round ?? '-'} </td>
        ${flagCell(
          findCountryCodeByCountryName(country),
          country,
          country,
          ' style="min-width: 60px;"'
        )}
        <td style="min-width: 230px;" class="race-name">
          <a href="${race.url ?? '-'}" target="_blank">
            ${race.raceName ?? '-'}
          </a>
        </td>
        <td style="min-width: 100px;" class="qualifying-date"> ${
          race.Qualifying ? convertDateToString(qualifyingDate) : '-'
        }</td>
        <td style="min-width: 110px;" class="race-date"> ${
          race.time ? convertDateToString(raceDate) : '-'
        }</td>
        <td style="min-width: 300px;"> ${race.Circuit.circuitName ?? '-'} </td>
      </tr>`;
  });

  return table(HEADERS.races[lang], rows, lang);
}

export function renderDriversTable(data, lang, darkTheme) {
  const rows = standingsItems(data, 'DriverStandings').map(
    (element) => `${rowOpen(darkTheme)}
        <td> ${element.position ?? '-'} </td>
        <td style="min-width: 180px;" class="emphasise">
          <a href="${element.Driver.url ?? ''}" target="_blank">
            ${element.Driver.givenName ?? '-'} ${
      element.Driver.familyName ?? '-'
    }
          </a>
        </td>
        <td> ${element.Driver.permanentNumber ?? '-'} </td>
        ${flagCell(
          findCountryCodeByNationality(element.Driver.nationality ?? '-'),
          findCountryNameByNationality(element.Driver.nationality),
          element.Driver.nationality,
          ' style="min-width: 60px;"'
        )}
        <td style="min-width: 120px;"> ${
          element.Constructors?.[0]?.name ?? '-'
        } </td>
        <td style="min-width: 130px;" class="emphasise"> ${
          element.points ?? '-'
        } </td>
      </tr>`
  );

  return table(HEADERS.drivers[lang], rows, lang);
}

export function renderConstructorsTable(data, lang, darkTheme) {
  const rows = standingsItems(data, 'ConstructorStandings').map(
    (element) => `${rowOpen(darkTheme)}
        <td> ${element.position ?? '-'} </td>
        <td style="min-width: 120px" class="emphasise">
          <a href="${element.Constructor.url ?? '-'}" target="_blank">
            ${element.Constructor.name ?? '-'}
          </a>
        </td>
        ${flagCell(
          findCountryCodeByNationality(element.Constructor.nationality ?? '-'),
          findCountryNameByNationality(element.Constructor.nationality ?? '-'),
          element.Constructor.nationality
        )}
        <td style="min-width: 120px" class="emphasise"> ${
          element.points ?? '-'
        } </td>
      </tr>`
  );

  return table(HEADERS.constructors[lang], rows, lang);
}
