import { fetchAllPages } from './api';
import { dataLoadingScreen } from './dataLoadingScreen';

const LOCALSTORAGE_KEY = 'f1';

const saveJSONToStorage = (key, json) => {
  let data = JSON.parse(localStorage.getItem(LOCALSTORAGE_KEY));
  if (data) {
    data[key] = {
      data: json,
      updateDate: new Date().toISOString(),
    };
  } else {
    data = {
      [key]: {
        data: json,
        updateDate: new Date().toISOString(),
      },
    };
  }
  localStorage.setItem(LOCALSTORAGE_KEY, JSON.stringify(data));
};

const parseStorageData = (key) => {
  const data = JSON.parse(localStorage.getItem(LOCALSTORAGE_KEY));
  return data ? data[key] : null;
};

const updateDataInStorage = async (key, APIKey, darkTheme, showLoading) => {
  if (showLoading) dataLoadingScreen(darkTheme);
  const jsonData = await fetchAllPages(APIKey);
  saveJSONToStorage(key, jsonData);
  return jsonData;
};

// `showLoading: false` keeps the current #main-content visible while fetching
// (used on prerendered pages so the static table isn't replaced by a spinner).
export const getDataFromStorage = async (
  queryId,
  APIKey,
  darkTheme,
  showLoading = true
) => {
  const localStorageData = parseStorageData(queryId);
  if (localStorageData) {
    const lastUpdateDay = new Date(localStorageData.updateDate).getDate();
    const lastUpdateMonth =
      new Date(localStorageData.updateDate).getMonth() + 1;
    const todayDay = new Date().getDate();
    const todayMonth = new Date().getMonth() + 1;
    return lastUpdateDay != todayDay || lastUpdateMonth != todayMonth
      ? updateDataInStorage(queryId, APIKey, darkTheme, showLoading)
      : localStorageData.data;
  } else {
    return updateDataInStorage(queryId, APIKey, darkTheme, showLoading);
  }
};
