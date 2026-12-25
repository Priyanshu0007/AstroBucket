import { HttpError, overNetwork } from './http';
import type { HttpRequest, HttpResponse, Transport } from './http';
import { withRetry } from './request';
import type { GithubCredentials, GithubFile, GithubProfile, GithubRepo, GithubTreeItem } from './types';

type Listener = () => void;
let onRefused: Listener = () => {};

/** Calls back when GitHub stops accepting the sign-in, so the app can ask for a new one. */
export const whenSignInRefused = (listener: Listener) => {
  onRefused = listener;
};

export type Options = Partial<Omit<HttpRequest, 'method' | 'url'>>;

async function ask<T>(method: HttpRequest['method'], path: string, { headers, params = {}, ...options }: Options = {}): Promise<HttpResponse<T>> {
  try {
    const response = await apiClient.transport({
      method, url: `https://api.github.com${path}`, params, ...options,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...headers },
    });
    return response as HttpResponse<T>;
  } catch (error) {
    if (error instanceof HttpError && error.response?.status === 401) onRefused();
    throw error;
  }
}

export const apiClient = {
  /** Tests put a stand-in for GitHub here. */
  transport: overNetwork as Transport,
  request: ask,
  get: <T>(path: string, options?: Options) => ask<T>('GET', path, options),
};

/** Makes a path safe to put in an address, so a name can contain spaces, # or %. */
export const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      let encoded = reader.result?.toString().replace(/^data:(.*,)?/, '');
      if ((encoded?.length ?? 0) % 4 > 0) {
        encoded += '='.repeat(4 - ((encoded?.length ?? 0) % 4));
      }
      resolve(encoded || '');
    };
    reader.onerror = (error) => reject(error);
  });
};

const sign = (token?: string): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

const repoPath = ({ owner, repo }: Pick<GithubCredentials, 'owner' | 'repo'>) => `/repos/${owner}/${repo}`;

export const fetchUserProfile = (token?: string): Promise<GithubProfile> =>
  apiClient.get<GithubProfile>('/user', { headers: sign(token) }).then((response) => response.data);

const PER_PAGE = 100;

/** Every repo the person owns, most recently changed first. GitHub gives them 100 at a time. */
export async function fetchUserRepos(token?: string): Promise<GithubRepo[]> {
  const repos: GithubRepo[] = [];
  for (let page = 1; ; page++) {
    const { data } = await withRetry(() =>
      apiClient.get<GithubRepo[]>('/user/repos', {
        params: { affiliation: 'owner', sort: 'pushed', per_page: PER_PAGE, page },
        headers: sign(token),
      }),
    );
    repos.push(...data.map(({ id, name, default_branch, description, private: isPrivate, html_url, owner }) => ({
      id, name, default_branch: default_branch || 'main', description, private: isPrivate, html_url, owner: { login: owner.login },
    })));
    if (data.length < PER_PAGE) return repos;
  }
}

export const fetchRepo = (creds: GithubCredentials): Promise<GithubRepo> =>
  withRetry(() => apiClient.get<GithubRepo>(repoPath(creds), { headers: sign(creds.token) })).then((response) => response.data);

export const createRepo = (token: string, repo: { name: string; description: string; private: boolean }): Promise<GithubRepo> =>
  apiClient.request<GithubRepo>('POST', '/user/repos', { body: { ...repo, auto_init: true }, headers: sign(token) }).then((response) => response.data);

/** One folder's files, for buckets too large for GitHub to list at once. */
export async function fetchFolder(creds: GithubCredentials, path: string): Promise<GithubTreeItem[]> {
  const { data } = await withRetry(() =>
    apiClient.get<GithubFile[] | GithubFile>(`${repoPath(creds)}/contents/${encodePath(path)}`, {
      params: { ref: creds.branch, _: Date.now() },
      headers: sign(creds.token),
    }),
  );
  return (Array.isArray(data) ? data : [data]).map(({ path, sha, size, type }) => ({ path, sha, size, type: type === 'dir' ? 'tree' : 'blob' }));
}

/** A file's contents by content ID, so a stale copy is impossible and browsers can keep it. */
export const fetchBlob = (creds: GithubCredentials, sha: string, onProgress?: (fraction: number) => void): Promise<Blob> =>
  withRetry(() =>
    apiClient.get<Blob>(`${repoPath(creds)}/git/blobs/${sha}`, {
      headers: { ...sign(creds.token), Accept: 'application/vnd.github.raw+json' },
      asFile: true,
      onReceived: onProgress,
    }),
  ).then((response) => response.data);

/** The content ID a file had at one commit, or null if it wasn't there. */
export async function fetchFileAt(creds: GithubCredentials, path: string, commitSha: string): Promise<{ sha: string; size: number } | null> {
  try {
    const { data } = await withRetry(() =>
      apiClient.get<GithubFile | GithubFile[]>(`${repoPath(creds)}/contents/${encodePath(path)}`, { params: { ref: commitSha }, headers: sign(creds.token) }),
    );
    return Array.isArray(data) ? null : { sha: data.sha, size: data.size };
  } catch (error) {
    if (error instanceof HttpError && error.response?.status === 404) return null;
    throw error;
  }
}

export interface CommitSummary {
  sha: string;
  message: string;
  date: string;
  url: string;
  parents: string[];
}

/** The bucket's commits, newest first. With a path, only the ones that touched that file. */
export async function fetchCommits(creds: GithubCredentials, { path, page = 1, perPage = 30 }: { path?: string; page?: number; perPage?: number } = {}): Promise<CommitSummary[]> {
  interface RawCommit {
    sha: string;
    html_url: string;
    commit: { message: string; committer: { date: string } | null };
    parents: { sha: string }[];
  }
  try {
    const { data } = await withRetry(() =>
      apiClient.get<RawCommit[]>(`${repoPath(creds)}/commits`, {
        params: { sha: creds.branch, path, page, per_page: perPage, _: Date.now() },
        headers: sign(creds.token),
      }),
    );
    return data.map(({ sha, html_url, commit, parents }) => ({
      sha, message: commit.message, date: commit.committer?.date ?? '', url: html_url, parents: parents.map((parent) => parent.sha),
    }));
  } catch (error) {
    // A repo with no commits yet.
    if (error instanceof HttpError && error.response?.status === 409) return [];
    throw error;
  }
}

/** The files one commit left in place, for showing a few of them. */
export const fetchCommitFiles = (creds: GithubCredentials, sha: string): Promise<{ path: string; sha: string }[]> =>
  withRetry(() =>
    apiClient.get<{ files?: { filename: string; sha: string; status: string }[] }>(`${repoPath(creds)}/commits/${sha}`, { headers: sign(creds.token) }),
  ).then(({ data }) => (data.files ?? []).filter((file) => file.status !== 'removed').map((file) => ({ path: file.filename, sha: file.sha })));
