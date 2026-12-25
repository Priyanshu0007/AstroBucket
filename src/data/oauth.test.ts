import { beforeEach, describe, expect, it } from 'vitest';
import { finishSignIn, startSignIn } from './oauth';

const start = () => new URL(startSignIn('client', 'https://app.test/')).searchParams;

beforeEach(() => sessionStorage.clear());

describe('signing in with GitHub', () => {
  it('accepts an answer to a sign-in that started here', () => {
    const state = start().get('state');
    expect(finishSignIn(`?code=abc&state=${state}`)).toEqual({ code: 'abc', returnTo: '' });
  });

  it('refuses a link someone else made', () => {
    expect(finishSignIn('?code=abc')).toHaveProperty('problem');
    start();
    expect(finishSignIn('?code=abc&state=guess')).toHaveProperty('problem');
  });

  it('accepts each answer once', () => {
    const state = start().get('state');
    finishSignIn(`?code=abc&state=${state}`);
    expect(finishSignIn(`?code=abc&state=${state}`)).toHaveProperty('problem');
  });

  it('says when the person cancelled, and ignores ordinary addresses', () => {
    expect(finishSignIn('?error=access_denied')).toEqual({ problem: 'GitHub sign-in was cancelled.' });
    expect(finishSignIn('')).toBeNull();
  });
});
