// Light / dark theme.
//   - The choice is saved on this device (localStorage "hm-theme"); default is light.
//   - It is applied as <html data-theme="light|dark">; index.css has the colours for both.
//   - index.html applies the saved theme before the app loads, so the page never flashes white.
//   - The browser / phone status bar colour (meta theme-color) follows the theme.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export const THEMES = ['light', 'dark'];
const STORAGE_KEY = 'hm-theme';
const BAR_COLOURS = { light: '#FFFFFF', dark: '#161E2C' };

function savedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(value) ? value : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', BAR_COLOURS[theme]);
}

const ThemeContext = createContext({ theme: 'light', setTheme: () => {} });

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(savedTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next) => {
    if (!THEMES.includes(next)) return;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // private mode: the theme still changes, it is just not remembered
    }
    setThemeState(next);
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
