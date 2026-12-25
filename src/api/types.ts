export interface GithubCredentials {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

export interface GithubFile {
  name: string;
  path: string;
  sha: string;
  size: number;
  type: 'file' | 'dir';
}

export interface GithubRepo {
  id: number;
  name: string;
  owner: { login: string };
  default_branch: string;
  description: string | null;
  private: boolean;
  html_url: string;
  permissions?: { push?: boolean };
}

export interface GithubProfile {
  login: string;
}

export interface GithubTreeItem {
  path: string;
  mode?: string;
  sha: string;
  type: 'blob' | 'tree';
  size?: number;
}
