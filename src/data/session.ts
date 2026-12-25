import { HttpError, overNetwork } from '../api/http';
import { fetchUserProfile } from '../api/client';
import { clearDisk } from './disk';
import { createStore, readSaved, save, useStore } from './store';
import type { Bucket } from './links';

export interface Session {
  token: string;
  owner: string;
}

const SESSION = 'astrobucket-session';
const LEGACY = 'astrobucket-creds';
const listKey = (owner: string) => `astrobucket-attached-repos-${owner}`;
const lastKey = (owner: string) => `astrobucket-active-repo-${owner}`;

type SavedBucket = Pick<Bucket, 'repo' | 'branch'>;

/** The first version of the app kept one repo beside the token. */
function readSession(): Session | null {
  const saved = readSaved<Session>(SESSION);
  if (saved?.token && saved.owner) return { token: saved.token, owner: saved.owner };
  const old = readSaved<Session & { repo?: string; branch?: string }>(LEGACY);
  if (!old?.token || !old.owner) return null;
  if (old.repo) {
    const bucket = { repo: old.repo, branch: old.branch || 'main' };
    save(listKey(old.owner), [bucket]);
    save(lastKey(old.owner), bucket);
  }
  save(SESSION, { token: old.token, owner: old.owner });
  save(LEGACY, null);
  return { token: old.token, owner: old.owner };
}

const session = createStore<Session | null>(readSession());
export const useSession = () => useStore(session);

/** True when GitHub has stopped accepting the saved token. */
const expired = createStore(false);
export const useSignInExpired = () => useStore(expired);
export const markSignInExpired = () => expired.set(session.get() !== null);

function signIn(next: Session) {
  save(SESSION, next);
  session.set(next);
  expired.set(false);
}

export async function signInWithToken(token: string) {
  const profile = await fetchUserProfile(token);
  signIn({ token, owner: profile.login });
}

/** Swaps GitHub's one-time code for a token, through the app's own server. */
export async function signInWithCode(code: string) {
  try {
    const response = await overNetwork({ method: 'POST', url: '/api/auth/github', headers: {}, params: {}, body: { code } });
    const data = response.data as { access_token?: string; user?: { login?: string } };
    if (!data.access_token || !data.user?.login) throw new Error("GitHub didn't send back a sign-in. Try again.");
    signIn({ token: data.access_token, owner: data.user.login });
  } catch (error) {
    if (error instanceof HttpError) {
      throw new Error((error.response?.data as { error?: string } | undefined)?.error ?? "Couldn't reach the sign-in server. Try again.", { cause: error });
    }
    throw error;
  }
}

/** Forgets the token and every saved copy of someone's files. */
export function signOut() {
  save(SESSION, null);
  expired.set(false);
  session.set(null);
  void clearDisk();
}

/** The buckets someone has opened, so they are one press away. */
const buckets = createStore<{ owner: string; list: SavedBucket[] }>({ owner: '', list: [] });

const bucketsOf = (owner: string) => {
  if (buckets.get().owner !== owner) buckets.set({ owner, list: readSaved<SavedBucket[]>(listKey(owner)) ?? [] });
  return buckets.get().list;
};

const isSame = (a: SavedBucket, b: SavedBucket) => a.repo.toLowerCase() === b.repo.toLowerCase() && a.branch === b.branch;

export const useSavedBuckets = (owner: string): SavedBucket[] => {
  const { owner: loaded, list } = useStore(buckets);
  return loaded === owner ? list : (readSaved<SavedBucket[]>(listKey(owner)) ?? []);
};

export const lastBucket = (owner: string): SavedBucket | null => readSaved<SavedBucket>(lastKey(owner));

export function rememberBucket(owner: string, { repo, branch }: SavedBucket) {
  const bucket = { repo, branch };
  save(lastKey(owner), bucket);
  const list = bucketsOf(owner);
  if (list.some((other) => isSame(other, bucket))) return;
  buckets.set({ owner, list: [...list, bucket] });
  save(listKey(owner), buckets.get().list);
}

export function forgetBucket(owner: string, bucket: SavedBucket) {
  buckets.set({ owner, list: bucketsOf(owner).filter((other) => !isSame(other, bucket)) });
  save(listKey(owner), buckets.get().list);
  const last = lastBucket(owner);
  if (last && isSame(last, bucket)) save(lastKey(owner), buckets.get().list[0] ?? null);
}
