import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  /** Sets light or dark directly (used by the calendar's Appearance dialog). */
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<Theme>(() => {
    // Server prerender and the hydrating first client render must match, so both start as 'dark'.
    if (typeof window === 'undefined' || (window as unknown as { __hydrating?: boolean }).__hydrating) return 'dark';
    const saved = localStorage.getItem('taskmate_theme');
    return (saved as Theme) || 'dark'; // Default to dark theme
  });

  // After hydration, pick up the visitor's saved theme (the <html> class was already set before first paint).
  const [restored, setRestored] = useState(!(typeof window !== 'undefined' && (window as unknown as { __hydrating?: boolean }).__hydrating));
  useEffect(() => {
    if (restored) return;
    const saved = localStorage.getItem('taskmate_theme');
    if (saved === 'light' || saved === 'dark') setTheme(saved);
    setRestored(true);
  }, [restored]);

  useEffect(() => {
    if (!restored) return; // never overwrite the saved theme before it has been read
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    localStorage.setItem('taskmate_theme', theme);
  }, [theme, restored]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
