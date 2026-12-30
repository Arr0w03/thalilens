"use client";

import { useCallback, useSyncExternalStore } from "react";

const MEMORY_CACHE = new Map<string, { raw: string | null; parsed: unknown }>();
const LISTENERS = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  LISTENERS.add(callback);
  const onStorage = () => callback();
  window.addEventListener("storage", onStorage);
  return () => {
    LISTENERS.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function readCached<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const prev = MEMORY_CACHE.get(key);
    if (prev && prev.raw === raw) {
      return prev.parsed as T;
    }
    const parsed = raw !== null ? (JSON.parse(raw) as T) : fallback;
    MEMORY_CACHE.set(key, { raw, parsed });
    return parsed;
  } catch {
    return fallback;
  }
}

export function useLocalStorageState<T>(
  key: string,
  fallback: T
): [T, (updater: T | ((prev: T) => T)) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readCached(key, fallback),
    () => fallback
  );

  const setValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const current = readCached(key, fallback);
      const next =
        typeof updater === "function"
          ? (updater as (prev: T) => T)(current)
          : updater;
      try {
        const serialized = JSON.stringify(next);
        window.localStorage.setItem(key, serialized);
        MEMORY_CACHE.set(key, { raw: serialized, parsed: next });
      } catch {
        // ignore storage quota errors
      }
      LISTENERS.forEach((cb) => cb());
    },
    [key, fallback]
  );

  return [value, setValue];
}
