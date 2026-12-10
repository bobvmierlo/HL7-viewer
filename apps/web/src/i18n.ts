import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import nl from './locales/nl.json';
import en from './locales/en.json';
import { parseRoute } from './routes';

export const LANGUAGES = ['nl', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
const STORAGE_KEY = 'hl7viewer.lang';

/** The language the visitor chose before, if any. */
export function storedLanguage(): Language | undefined {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === 'nl' || stored === 'en' ? stored : undefined;
}

/**
 * Only the language preference is stored locally; never message content. On the site the URL
 * decides (`/en/…` is English, the rest Dutch), so every address shows the language that search
 * engines indexed for it; only the bare home page follows a preference chosen earlier. The offline
 * file has no addresses and follows the preference or the browser.
 */
function initialLanguage(): Language {
  const stored = storedLanguage();
  if (!__OFFLINE__) {
    const { lang, ref } = parseRoute(location.pathname);
    return !ref && lang === 'nl' && location.pathname === '/' && stored ? stored : lang;
  }
  if (stored) return stored;
  return navigator.languages.some((l) => l.toLowerCase().startsWith('nl')) ? 'nl' : 'en';
}

export function setLanguage(lang: Language): void {
  localStorage.setItem(STORAGE_KEY, lang);
  void i18n.changeLanguage(lang);
}

void i18n.use(initReactI18next).init({
  resources: { nl: { translation: nl }, en: { translation: en } },
  lng: initialLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});
document.documentElement.lang = i18n.language;

export default i18n;
