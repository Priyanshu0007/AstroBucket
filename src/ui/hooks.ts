import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { tellProblem } from '../data/notice';

export const useMedia = (query: string) =>
  useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => window.matchMedia(query).matches,
  );

export const useIsPhone = () => useMedia('(max-width: 760px)');

const watchConnection = (listener: () => void) => {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
};
export const useOnline = () => useSyncExternalStore(watchConnection, () => navigator.onLine);

/** Copies text, and says so for a moment. `copied` names what was copied last. */
export function useCopy(): { copied: string | null; copy: (text: string, name?: string) => void } {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(async (text: string, name = 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(name);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 1600);
    } catch {
      tellProblem('Your browser blocked copying. Select the link and copy it yourself.');
    }
  }, []);

  return { copied, copy };
}

/** The value once it has stopped changing, so moving quickly through files asks GitHub nothing. */
export function useSettled<T>(value: T, ms = 400): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
