import type { Action } from '../api/messages';

export interface ReadableCommit {
  text: string;
  /** Null for a commit made outside AstroBucket. */
  action: Action | null;
}

const PAST: Record<string, string> = {
  Add: 'Added', Delete: 'Deleted', Move: 'Moved', Rename: 'Renamed', Edit: 'Edited', Create: 'Created', Restore: 'Restored', Undo: 'Undid',
};

/** Turns "Move 2 files to icons" into "Moved 2 files to icons". Other commits keep their own words. */
export function readCommitMessage(message: string): ReadableCommit {
  const [first = ''] = message.split('\n');
  const action = message.match(/\nAstroBucket-Action: (\w+)\s*$/)?.[1] as Action | undefined;
  if (!action) return { text: first || 'No message', action: null };
  const verb = first.match(/^\w+/)?.[0] ?? '';
  return { text: (PAST[verb] ?? verb) + first.slice(verb.length), action };
}
