import axios from 'axios';
import type { AxiosError } from 'axios';

const TRIES = 4;
const LONGEST_WAIT = 2 * 60_000;

/** GitHub's limits apply to the whole account, so one pause holds back every request. */
let pausedUntil = 0;

export const resetPause = () => {
  pausedUntil = 0;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const header = (error: AxiosError, name: string): string | undefined => {
  const value = error.response?.headers?.[name];
  return value === undefined || value === null ? undefined : String(value);
};

const errorText = (error: AxiosError): string =>
  (error.response?.data as { message?: string } | undefined)?.message ?? '';

export const isRateLimit = (error: AxiosError): boolean => {
  const status = error.response?.status;
  return status === 429 || (status === 403 && (header(error, 'x-ratelimit-remaining') === '0' || /rate limit/i.test(errorText(error))));
};

/** When GitHub says requests can start again, or null if it doesn't say. */
export const rateLimitEnds = (error: AxiosError): Date | null => {
  const seconds = Number(header(error, 'retry-after'));
  if (seconds > 0) return new Date(Date.now() + seconds * 1000);
  const reset = Number(header(error, 'x-ratelimit-reset'));
  if (header(error, 'x-ratelimit-remaining') === '0' && reset > 0) return new Date(reset * 1000);
  return null;
};

type Wait = { for: 'github' | 'network'; ms: number };

const waitAfter = (error: unknown, attempt: number): Wait | null => {
  if (!axios.isAxiosError(error)) return null;
  if (isRateLimit(error)) {
    const ends = rateLimitEnds(error);
    if (!ends) return { for: 'github', ms: 60_000 * 2 ** (attempt - 1) };
    const ms = Math.max(ends.getTime() - Date.now(), 1000);
    return ms > LONGEST_WAIT ? null : { for: 'github', ms };
  }
  if (!error.response || error.response.status >= 500) return { for: 'network', ms: 1000 * 2 ** (attempt - 1) };
  return null;
};

export interface RetryOptions {
  /** Called when GitHub asks for a pause, with the time work starts again. */
  onWait?: (until: Date) => void;
}

/** Runs a request that is safe to repeat, waiting when GitHub or the network needs it. */
export async function withRetry<T>(run: () => Promise<T>, { onWait }: RetryOptions = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    while (pausedUntil > Date.now()) {
      onWait?.(new Date(pausedUntil));
      await sleep(pausedUntil - Date.now());
    }
    try {
      return await run();
    } catch (error) {
      const wait = attempt < TRIES ? waitAfter(error, attempt) : null;
      if (!wait) throw error;
      if (wait.for === 'github') pausedUntil = Math.max(pausedUntil, Date.now() + wait.ms);
      else await sleep(wait.ms);
    }
  }
}
