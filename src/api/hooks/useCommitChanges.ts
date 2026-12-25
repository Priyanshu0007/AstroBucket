import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { commitChanges } from '../commit';
import type { FileChange } from '../commit';
import type { GithubCredentials } from '../types';

/** GitHub's file lists can lag a moment behind a new commit. */
const LIST_DELAY = 600;

/** Reloads everything shown about a bucket after it has changed. */
export const useRefreshBucket = () => {
  const queryClient = useQueryClient();
  return useCallback(
    async ({ owner, repo, branch }: GithubCredentials) => {
      await new Promise((resolve) => setTimeout(resolve, LIST_DELAY));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['repoContents', owner, repo, branch] }),
        queryClient.invalidateQueries({ queryKey: ['repoTree', owner, repo, branch] }),
      ]);
    },
    [queryClient],
  );
};

export interface CommitChangesParams {
  creds: GithubCredentials;
  changes: FileChange[];
  message: string;
}

/** Makes one commit, then refreshes the lists. They refresh after a failure too, in case that is why it failed. */
export const useCommitChanges = () => {
  const refreshBucket = useRefreshBucket();
  return useMutation({
    mutationFn: ({ creds, changes, message }: CommitChangesParams) => commitChanges(creds, changes, message),
    onSettled: (_result, _error, { creds }) => refreshBucket(creds),
  });
};
