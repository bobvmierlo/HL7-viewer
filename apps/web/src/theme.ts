export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];
const STORAGE_KEY = 'hl7viewer.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');

/** Only the theme preference is stored locally; never message content. */
export function getTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

function apply(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && media.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
}

export function setTheme(theme: Theme): void {
  if (theme === 'system') localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, theme);
  apply(theme);
}

/** Apply the stored theme and follow the system setting while "system" is chosen. */
export function initTheme(): void {
  apply(getTheme());
  media.addEventListener('change', () => apply(getTheme()));
}
