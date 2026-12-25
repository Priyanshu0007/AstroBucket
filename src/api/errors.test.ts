import { describe, expect, it } from 'vitest';
import { ConflictError } from './commit';
import { describeError } from './errors';
import { HttpError } from './http';

const refused = (status: number, message = '', headers = {}) => new HttpError(`Request failed with status code ${status}`, { status, headers, data: { message } });

describe('describeError', () => {
  it.each([
    ['a dropped connection', new HttpError('Network Error'), "Couldn't reach GitHub. Check your connection and try again."],
    ['an expired sign-in', refused(401, 'Bad credentials'), "GitHub didn't accept your sign-in. Sign in again."],
    ['a token without write access', refused(403, 'Resource not accessible by personal access token'), 'Your GitHub token can\'t change this repo. Give it "Contents: Read and write" permission.'],
    ['a missing repo', refused(404, 'Not Found'), "GitHub can't find this repo or branch, or your token can't change it."],
    ['a taken name', new ConflictError(['a.txt'], 'taken'), 'a.txt already exists.'],
    ['several changed files', new ConflictError(['a.txt', 'b.txt'], 'changed'), '2 files were changed somewhere else, including a.txt. The newest versions are here now, so check them and try again.'],
    ['anything else from GitHub', refused(422, 'Protected branch update failed'), 'Protected branch update failed'],
    ['a limit with no end time', refused(403, 'You have exceeded a secondary rate limit.'), 'GitHub asked us to slow down. Try again in a few minutes.'],
    ['something that is not an error', 'odd', 'Something went wrong. Try again.'],
  ])('explains %s', (_, error, sentence) => {
    expect(describeError(error)).toBe(sentence);
  });

  it('says when the hourly limit ends', () => {
    const reset = new Date(2026, 11, 25, 14, 5);
    const error = refused(403, 'API rate limit exceeded', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset.getTime() / 1000) });
    const time = reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    expect(describeError(error)).toBe(`GitHub's request limit is used up. Try again after ${time}.`);
  });
});
