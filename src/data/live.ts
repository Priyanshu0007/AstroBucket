const WAITS = [800, 1500, 2500, 4000, 6000, 7000, 7000];

export type LinkState = 'live' | 'refused' | 'waiting';

/** Asks jsDelivr whether it serves a file. It refuses files and repos that are too large. */
export async function askOnce(url: string): Promise<LinkState> {
  try {
    const response = await fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (response.ok) return 'live';
    return response.status === 403 ? 'refused' : 'waiting';
  } catch {
    return 'waiting';
  }
}

/** Keeps asking for about 30 seconds, then gives up and says it is still waiting. */
export async function waitForLink(url: string, signal?: AbortSignal): Promise<LinkState> {
  for (const wait of WAITS) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (signal?.aborted) return 'waiting';
    const state = await askOnce(url);
    if (state !== 'waiting') return state;
  }
  return 'waiting';
}
