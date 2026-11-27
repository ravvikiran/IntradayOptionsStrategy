import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    // The terminal look is dark-first: use the saved choice, otherwise dark.
    const saved = localStorage.getItem('theme');
    return saved === 'dark' || saved === 'light' ? saved : 'dark';
  });

  // Apply the theme to the document and keep the browser UI color in sync.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const color = theme === 'dark' ? '#0b0e14' : '#ffffff';
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
      meta.content = color;
    });
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', next);
      return next;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
