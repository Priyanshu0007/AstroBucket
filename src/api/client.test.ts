import { describe, expect, it } from 'vitest';
import { apiClient, fetchContents, fetchFileRaw, getCdnUrl } from './client';

const creds = { token: 't', owner: 'me', repo: 'bucket', branch: 'main' };
const odd = 'my icons/logo #1 100%?.svg';
const encoded = 'my%20icons/logo%20%231%20100%25%3F.svg';

const addressFor = async (run: () => Promise<unknown>) => {
  let url = '';
  apiClient.defaults.adapter = async (config) => {
    url = config.url ?? '';
    return { data: [], status: 200, statusText: '', headers: {}, config };
  };
  await run();
  return url;
};

describe('addresses for names with special characters', () => {
  it('makes a link that works', () => {
    expect(getCdnUrl('me', 'bucket', 'main', odd)).toBe(`https://cdn.jsdelivr.net/gh/me/bucket@main/${encoded}`);
  });

  it('leaves ordinary links as they were', () => {
    expect(getCdnUrl('me', 'bucket', 'main', 'icons/logo-1.svg')).toBe('https://cdn.jsdelivr.net/gh/me/bucket@main/icons/logo-1.svg');
  });

  it('reads the right file and folder', async () => {
    expect(await addressFor(() => fetchFileRaw(creds, odd))).toBe(`/repos/me/bucket/contents/${encoded}`);
    expect(await addressFor(() => fetchContents(creds, odd))).toBe(`/repos/me/bucket/contents/${encoded}`);
    expect(await addressFor(() => fetchContents(creds))).toBe('/repos/me/bucket/contents/');
  });
});
