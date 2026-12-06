/**
 * ✨ built by nich
 * 🌐 GitHub: github.com/nirholas
 * 💫 Persist state like a champ 💾
 */

import { useState,useEffect,useCallback } from 'react';

const LOCAL_STORAGE_SYNC_EVENT = 'use-local-storage-sync';

/**
 * Type-safe localStorage hook with SSR support
 * 
 * @example
 * const [theme, setTheme] = useLocalStorage('theme', 'dark');
 * const [user, setUser] = useLocalStorage<User>('user', null);
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T | ((prev: T) => T)) => void, () => void] {
  // Initialize state
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') {
      return initialValue;
    }

    try {
      const item = window.localStorage.getItem(key);
      return item ? (JSON.parse(item) as T) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  // Update localStorage when value changes
  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      try {
        // Allow value to be a function (like useState)
        const valueToStore = value instanceof Function ? value(storedValue) : value;
        
        setStoredValue(valueToStore);
        
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(key, JSON.stringify(valueToStore));
          
          // The native storage event only fires in other tabs, so tell the
          // other hook instances in this tab through a custom event.
          window.dispatchEvent(new CustomEvent(LOCAL_STORAGE_SYNC_EVENT, {
            detail: { key, newValue: JSON.stringify(valueToStore) },
          }));
        }
      } catch (error) {
        console.warn(`Error setting localStorage key "${key}":`, error);
      }
    },
    [key, storedValue]
  );

  // Remove from localStorage
  const removeValue = useCallback(() => {
    try {
      setStoredValue(initialValue);
      
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(key);
      }
    } catch (error) {
      console.warn(`Error removing localStorage key "${key}":`, error);
    }
  }, [key, initialValue]);

  // Listen for changes from other tabs/windows
  useEffect(() => {
    const applyChange = (changedKey: string | null, newValue: string | null) => {
      if (changedKey === key && newValue !== null) {
        try {
          setStoredValue(JSON.parse(newValue) as T);
        } catch {
          // Ignore parse errors
        }
      }
    };
    const handleStorageChange = (event: StorageEvent) => applyChange(event.key, event.newValue);
    const handleSyncEvent = (event: Event) => {
      const { key: changedKey, newValue } = (event as CustomEvent<{ key: string; newValue: string }>).detail;
      applyChange(changedKey, newValue);
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(LOCAL_STORAGE_SYNC_EVENT, handleSyncEvent);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(LOCAL_STORAGE_SYNC_EVENT, handleSyncEvent);
    };
  }, [key]);

  return [storedValue, setValue, removeValue];
}

/**
 * Hook for sessionStorage (cleared when browser closes)
 */
export function useSessionStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T | ((prev: T) => T)) => void, () => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') {
      return initialValue;
    }

    try {
      const item = window.sessionStorage.getItem(key);
      return item ? (JSON.parse(item) as T) : initialValue;
    } catch (error) {
      console.warn(`Error reading sessionStorage key "${key}":`, error);
      return initialValue;
    }
  });

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      try {
        const valueToStore = value instanceof Function ? value(storedValue) : value;
        setStoredValue(valueToStore);
        
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(key, JSON.stringify(valueToStore));
        }
      } catch (error) {
        console.warn(`Error setting sessionStorage key "${key}":`, error);
      }
    },
    [key, storedValue]
  );

  const removeValue = useCallback(() => {
    try {
      setStoredValue(initialValue);
      
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(key);
      }
    } catch (error) {
      console.warn(`Error removing sessionStorage key "${key}":`, error);
    }
  }, [key, initialValue]);

  return [storedValue, setValue, removeValue];
}

/**
 * Hook for reading a localStorage value without subscribing to changes
 * Useful for one-time reads to avoid re-renders
 */
export function useLocalStorageValue<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') {
    return defaultValue;
  }

  try {
    const item = window.localStorage.getItem(key);
    return item ? (JSON.parse(item) as T) : defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Hook to clear all app-related localStorage
 */
export function useClearStorage() {
  const clearAll = useCallback((prefix?: string) => {
    if (typeof window === 'undefined') return;

    if (prefix) {
      // Clear only keys with prefix
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith(prefix)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } else {
      localStorage.clear();
    }
  }, []);

  return clearAll;
}

export default useLocalStorage;
