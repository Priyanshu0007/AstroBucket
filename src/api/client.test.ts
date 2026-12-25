import { describe, expect, it, vi } from 'vitest';
import { apiClient, fetchBlob, fetchFolder, fetchUserRepos, whenSignInRefused } from './client';
import { HttpError } from './http';
import type { HttpRequest } from './http';

const creds = { token: 't', owner: 'me', repo: 'bucket', branch: 'main' };

const answerWith = (answer: (request: HttpRequest) => unknown) => {
  const seen: HttpRequest[] = [];
  apiClient.transport = async (request) => {
    seen.push(request);
    return { data: answer(request), status: 200, headers: {} };
  };
  return seen;
};

describe('reading from GitHub', () => {
  it('asks for the right folder when names have special characters', async () => {
    const seen = answerWith(() => []);
    await fetchFolder(creds, 'my icons/logo #1 100%?');
    expect(seen[0].url).toBe('https://api.github.com/repos/me/bucket/contents/my%20icons/logo%20%231%20100%25%3F');
  });

  it('reads contents by ID, with the token', async () => {
    const seen = answerWith(() => new Blob(['x']));
    await fetchBlob(creds, 'abc');
    expect(seen[0].url).toBe('https://api.github.com/repos/me/bucket/git/blobs/abc');
    expect(seen[0].headers.Authorization).toBe('Bearer t');
    expect(seen[0].headers.Accept).toBe('application/vnd.github.raw+json');
  });

  it('lists every repo, not only the first 100', async () => {
    const repo = (id: number) => ({ id, name: `r${id}`, default_branch: 'main', description: null, private: false, html_url: '', owner: { login: 'me' } });
    answerWith(({ params }) => Array.from({ length: params.page === 1 ? 100 : 3 }, (_, i) => repo(Number(params.page) * 1000 + i)));
    expect(await fetchUserRepos('t')).toHaveLength(103);
  });

  it('reports a refused sign-in once per refusal', async () => {
    const refused = vi.fn();
    whenSignInRefused(refused);
    apiClient.transport = async () => {
      throw new HttpError('no', { data: {}, status: 401, headers: {} });
    };
    await expect(fetchBlob(creds, 'abc')).rejects.toThrow();
    expect(refused).toHaveBeenCalledTimes(1);
  });
});
