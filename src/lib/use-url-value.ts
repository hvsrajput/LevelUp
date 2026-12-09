"use client";

import { useCallback, useSyncExternalStore } from "react";

const queryChange = "levelup:query-change";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(queryChange, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(queryChange, callback);
  };
}

export function useUrlValue(key: string, fallback: string, options?: readonly string[]) {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const current = new URLSearchParams(window.location.search).get(key);
      return current && (!options || options.includes(current)) ? current : fallback;
    },
    () => fallback
  );

  const setValue = useCallback((next: string, replace = false) => {
    const url = new URL(window.location.href);
    if (next === fallback || next === "") url.searchParams.delete(key);
    else url.searchParams.set(key, next);
    if (url.href === window.location.href) return;

    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    window.dispatchEvent(new Event(queryChange));
  }, [fallback, key]);

  return [value, setValue] as const;
}
