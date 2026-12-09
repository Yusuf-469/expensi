'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * State persisted to localStorage under `key`. With a null key nothing is read or written
 * (used before the signed-in user is known). Reads happen after mount, so server and client
 * render the same first frame.
 */
export function useLocalStorage<T>(key: string | null, initialValue: T): [T, (value: T | ((prev: T) => T)) => void, boolean] {
  const initial = useRef(initialValue);
  const [state, setState] = useState<{ key: string | null; value: T; loaded: boolean }>({
    key: null,
    value: initialValue,
    loaded: false,
  });

  // Load whenever the key changes (a different user signs in).
  useEffect(() => {
    if (!key) {
      setState({ key: null, value: initial.current, loaded: false });
      return;
    }
    let value = initial.current;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) value = JSON.parse(raw) as T;
    } catch {
      // Corrupt entry: fall back to the initial value rather than crashing the app.
    }
    setState({ key, value, loaded: true });
  }, [key]);

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      setState((prev) => {
        const next = value instanceof Function ? value(prev.value) : value;
        if (prev.key) {
          try {
            window.localStorage.setItem(prev.key, JSON.stringify(next));
          } catch {
            // Storage full or blocked: keep the in-memory value so the user loses nothing this session.
          }
        }
        return { ...prev, value: next };
      });
    },
    [],
  );

  // Keep other tabs in step.
  useEffect(() => {
    if (!key) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      try {
        const value = event.newValue ? (JSON.parse(event.newValue) as T) : initial.current;
        setState((prev) => (prev.key === key ? { ...prev, value } : prev));
      } catch {
        // ignore malformed writes from elsewhere
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  const loaded = state.loaded && state.key === key;
  return [loaded ? state.value : initial.current, setValue, loaded];
}
