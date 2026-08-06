import { browser } from '$app/environment';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';

function readInitialTheme(): Theme {
  if (!browser) return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

let current = $state<Theme>(readInitialTheme());

function apply(next: Theme) {
  document.documentElement.dataset.theme = next;
  window.localStorage.setItem(STORAGE_KEY, next);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0a0a0a' : '#ffffff');
}

export const theme = {
  get current() {
    return current;
  },
  set(next: Theme) {
    current = next;
    if (browser) apply(next);
  },
  toggle() {
    current = current === 'light' ? 'dark' : 'light';
    if (browser) apply(current);
  }
};
