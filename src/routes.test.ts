import { describe, expect, it } from 'vitest';
import { hrefFor, parseRoute } from './routes';

const bucket = { owner: 'me', repo: 'cdn', branch: 'main' };

describe('addresses', () => {
  it('come back the same, odd names included', () => {
    const route = { page: 'bucket', bucket: { ...bucket, branch: 'feat/x' }, folder: 'my icons/#1', kind: 'image', file: 'my icons/#1/100% a&b?.svg', open: 'preview' } as const;
    expect(parseRoute(hrefFor(route))).toEqual(route);
    expect(parseRoute(hrefFor({ page: 'history', bucket }))).toEqual({ page: 'history', bucket });
  });

  it('fall back to somewhere sensible', () => {
    expect(parseRoute('')).toEqual({ page: 'home' });
    expect(parseRoute('#/nowhere')).toEqual({ page: 'home' });
    expect(parseRoute('#/buckets')).toEqual({ page: 'buckets' });
    expect(parseRoute('#/me/cdn?kind=nonsense&open=nope')).toMatchObject({ page: 'bucket', bucket, kind: null, open: null });
    expect(() => parseRoute('#/me/%E0%A4%A')).not.toThrow();
  });
});
