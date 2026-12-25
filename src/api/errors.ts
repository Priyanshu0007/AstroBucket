import axios from 'axios';
import { isRateLimit, rateLimitEnds } from './request';

export const clockTime = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Says what went wrong, and what to do about it, in one plain sentence or two. */
export function describeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Couldn't reach GitHub. Check your connection and try again.";
    const { status } = error.response;
    const message = (error.response.data as { message?: string } | undefined)?.message ?? '';

    if (isRateLimit(error)) {
      const ends = rateLimitEnds(error);
      return ends
        ? `GitHub's request limit is used up. Try again after ${clockTime(ends)}.`
        : 'GitHub asked us to slow down. Try again in a few minutes.';
    }
    if (status === 401) return "GitHub didn't accept your sign-in. Sign in again.";
    if (status === 403 && message.includes('Resource not accessible')) {
      return 'Your GitHub token can\'t change this repo. Give it "Contents: Read and write" permission.';
    }
    if (status === 404) return "GitHub can't find this repo or branch, or your token can't change it.";
    return message || error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Try again.';
}
