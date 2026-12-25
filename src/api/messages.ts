export type Action = 'add' | 'delete' | 'move' | 'rename' | 'edit' | 'folder' | 'restore' | 'undo';

/** The last line lets the history screen recognise commits this app made. */
export const commitMessage = (action: Action, summary: string) => `${summary}\n\nAstroBucket-Action: ${action}`;

export const baseName = (path: string) => path.split('/').pop() ?? path;

/** "logo.png" for one path, "3 files" for several. */
export const countOrName = (paths: string[]) => (paths.length === 1 ? baseName(paths[0]) : `${paths.length} files`);
