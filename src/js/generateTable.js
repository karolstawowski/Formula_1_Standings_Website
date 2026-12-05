import { getDataFromStorage } from './localStorage';
import { TABS } from './tabs';
import { mainContent } from './variables/documentElements';

// Incremented on every call so a slow response for an earlier selection
// can't overwrite the table the user switched to afterwards.
let latestRequest = 0;

export async function generateTable(
  selectedMainButton,
  year,
  language,
  isDarkTheme,
  { showLoading = true } = {}
) {
  const request = ++latestRequest;
  const tab = TABS[selectedMainButton];

  try {
    const data = await getDataFromStorage(
      tab.queryId(year),
      tab.apiPath(year),
      isDarkTheme,
      showLoading
    );
    if (request !== latestRequest) return;
    mainContent.innerHTML = tab.render(data, language, isDarkTheme);
  } catch (error) {
    // On a prerendered page with showLoading=false the static table stays.
    console.error(error);
  }
}
