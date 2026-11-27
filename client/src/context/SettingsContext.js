import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, normalizeSettings } from '../utils/risk';

const STORAGE_KEY = 'trading-settings-v1';
const SettingsContext = createContext(null);

function load() {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(load);

  const updateSettings = useCallback(patch => {
    setSettings(prev => {
      const next = normalizeSettings({ ...prev, ...patch, lotSizes: { ...prev.lotSizes, ...(patch.lotSizes || {}) } });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage can be unavailable (private mode); settings still work for this session.
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ settings, updateSettings }), [settings, updateSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
