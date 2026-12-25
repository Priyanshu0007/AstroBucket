# Playful Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild AstroBucket's interface in the Playful design on top of uploads and changes that are safe, undoable and honest about progress.

**Architecture:** Six steps, each leaving the app working. Step 1 replaces every write to GitHub with one engine that stores file contents, then makes one tree and one commit and moves the branch. Steps 2 to 6 build the new interface on that engine.

**Tech Stack:** React 19, Vite 8, TypeScript 6, vanilla CSS, TanStack Query 5, axios. New: DOMPurify (runtime), Vitest and jsdom (development only).

**Spec:** [2026-12-25-playful-redesign-design.md](../specs/2026-12-25-playful-redesign-design.md)

Step 1 is broken into tasks below. Steps 2 to 6 list their files, interfaces and exit checks. Each gets its own task plan when it starts, because it builds on what the step before it actually produced.

## Global Constraints

- One action, one commit. At most three file contents upload at once.
- If the branch has moved, rebuild on the new version and try again, up to three times.
- Files over 100 MB can't be added.
- Every number on screen is real.
- No existing function disappears.
- Vanilla CSS. No Tailwind.
- Exact versions in `package.json`, as today.
- Lint errors never go above today's 20, and reach 0 by the end of step 6.
- Don't commit unless the owner asks. Each task ends with the full test run and a type check instead.

## Review Focus

1. A dropped project folder that contains `.git`: those files are refused by name, and the rest are saved. (Task 3)
2. Someone else changes the bucket during an upload: both changes are kept. (Task 1)
3. A move onto a name that is taken, or of a file that has changed: nothing changes, and the file is named. (Tasks 1 and 4)
4. A brand-new repo with no commits: the first upload works. (Task 3)
5. The connection drops as the branch moves: a commit that landed is not reported as failed, and is not made twice. (Task 1)

---

## Step 1: Safe uploads, changes and previews

### File structure

| File | Responsibility |
|---|---|
| `src/api/request.ts` | Waiting and retrying when GitHub or the network asks for it |
| `src/api/errors.ts` | Turning any failure into one plain sentence |
| `src/api/commit.ts` | The engine: store contents, make one commit, handle conflicts |
| `src/api/changes.ts` | Working out the file changes for delete, move and new folder |
| `src/api/messages.ts` | Commit messages |
| `src/api/upload.ts` | Uploading a batch with real progress |
| `src/api/hooks/useCommitChanges.ts` | Running a change and refreshing the lists |
| `src/lib/safeHtml.ts` | Markdown to cleaned HTML |
| `src/lib/docxFrame.ts` | The sealed page a Word file is drawn in |
| `src/test/fakeGithub.ts` | An in-memory GitHub for tests |

Removed: `uploadFile` and `deleteFile` in `src/api/client.ts`, `useUploadFile.ts`, `useDeleteFile.ts`, and `src/lib/github.ts` (nothing imports it).

### Task 1: One-commit engine

**Files:** create `src/api/commit.ts`, `src/api/request.ts`, `src/test/fakeGithub.ts`, `src/api/commit.test.ts`; modify `package.json`, `vite.config.ts`.

**Interfaces produced:**

```ts
// request.ts
export function withRetry<T>(run: () => Promise<T>, options?: { onWait?: (until: Date) => void }): Promise<T>

// commit.ts
export interface FileChange {
  path: string;
  blobSha: string | null;      // null removes the file
  mode?: string;               // default: keeps 100755, otherwise 100644
  expected?: string | null;    // what must be there now. null = nothing. Left out = anything
}
export interface CommitResult { commitSha: string; parentSha: string; changed: boolean }
export class ConflictError extends Error { readonly paths: string[] }
export function createBlob(creds, contentBase64: string, options?: { onProgress?: (fraction: number) => void; onWait?: (until: Date) => void }): Promise<string>
export function ensureBranch(creds): Promise<void>
export function commitChanges(creds, changes: FileChange[], message: string): Promise<CommitResult>
```

`fakeGithub.ts` produces `createFakeGithub(files?: Record<string, string>)` with `adapter`, `files()`, `commits`, `requests`, `commitFromElsewhere(files)` and `failNext(match, response)`. It copies GitHub's documented behaviour: updates that aren't fast-forward fail with 422, deleting a missing path fails with 422, malformed paths fail with 422, and an empty repo answers 409.

- [x] **Step 1:** Install `dompurify`, and `vitest` and `jsdom` for development, with `--save-exact`. Add `"test": "vitest run"`. Set the test environment to jsdom.
- [x] **Step 2: Write failing tests** in `commit.test.ts`:
  - `makes one commit for many changes`: 25 puts and 1 delete give `commits.length` + 1 and the right files.
  - `keeps a change made elsewhere at the same time`: `commitFromElsewhere` runs before the branch moves. Both files exist afterwards.
  - `gives up after three tries when the branch keeps moving`: rejects, and exactly 3 branch updates were sent.
  - `refuses to overwrite a file that must not exist`: `expected: null` on a taken path rejects with `ConflictError`, `paths` is `[path]`, and no commit is made.
  - `refuses when a file changed since it was read`: same, with an old `expected`.
  - `refuses to put a file inside another file`: `a/b` when `a` is a file.
  - `skips deleting a file that is already gone`: resolves with `changed: false`.
  - `makes no commit when nothing changes`: putting identical content gives `changed: false`.
  - `trusts a commit that landed when the reply was lost`: the branch update applies and then the connection drops. Resolves, with exactly one new commit.
  - `keeps an executable file executable`: mode stays `100755`.
  - `runs two changes to the same bucket one after the other`: both land, with no failed branch update.
  - `waits as long as GitHub asks, then carries on`: 429 with `retry-after: 2`, using fake timers.
  - `does not wait for an hourly limit that is far away`: 403 with `x-ratelimit-remaining: 0` and a reset 30 minutes away rejects at once.
- [x] **Step 3:** Run `npx vitest run src/api/commit.test.ts`. Expected: fails, because the modules don't exist.
- [x] **Step 4:** Implement `withRetry`. No reply or 5xx: wait 1, 2, then 4 seconds. Rate limit: use `retry-after`, or the reset time if it is under 2 minutes away, or 60 seconds. Four tries in total. One shared pause, so all requests stop together.
- [x] **Step 5:** Implement `commit.ts`. Per attempt: read the branch, its commit and its full file list; check every `expected`; create the tree on top of the current one; create the commit; move the branch with `force: false`. If moving fails, read the branch again: ours means success, a different one means try again. Changes to the same bucket queue behind each other.
- [x] **Step 6:** Run the test file again. Expected: all pass. Then `npx tsc -b`.

### Task 2: Plain error sentences

**Files:** create `src/api/errors.ts`, `src/api/errors.test.ts`.

**Interfaces produced:** `describeError(err: unknown): string`

- [x] **Step 1: Write failing tests** with these exact sentences:

| Failure | Sentence |
|---|---|
| No reply | `Couldn't reach GitHub. Check your connection and try again.` |
| 401 | `GitHub didn't accept your sign-in. Sign in again.` |
| 403 containing "Resource not accessible" | `Your GitHub token can't change this repo. Give it "Contents: Read and write" permission.` |
| Rate limit with a reset time | `GitHub's request limit is used up. Try again after {local time}.` |
| 404 | `GitHub can't find this repo or branch, or your token can't change it.` |
| `ConflictError` | Its own message |
| Anything else from GitHub | GitHub's `message` |

- [x] **Step 2:** Run it, see it fail, implement, see it pass.

### Task 3: Batch upload with real progress

**Files:** create `src/api/upload.ts`, `src/api/messages.ts`, `src/api/upload.test.ts`; modify `src/components/FileExplorer/useBatchUpload.ts`, `UploadProgressPanel.tsx`.

**Interfaces produced:**

```ts
export interface UploadInput { id: string; path: string; file: File }
export type UploadUpdate =
  | { status: 'uploading'; progress: number }
  | { status: 'completed' }
  | { status: 'failed'; error: string };
export function uploadBatch(creds, files: UploadInput[], options: {
  folder: string;
  onUpdate: (id: string, update: UploadUpdate) => void;
  onWait?: (until: Date) => void;
}): Promise<{ commit: CommitResult | null; failed: string[] }>

// messages.ts
export type Action = 'add' | 'delete' | 'move' | 'rename' | 'edit' | 'folder' | 'undo';
export function commitMessage(action: Action, summary: string): string
```

`commitMessage` puts the sentence first, then a line `AstroBucket-Action: add`. History uses that line in step 3 to recognise the app's own commits.

- [x] **Step 1: Write failing tests:**
  - `saves 25 files as one commit`
  - `never uploads more than three files at once`
  - `reports a file as completed only after the commit lands`
  - `saves the rest when one file fails`: one content request fails with 422. The other two are saved, and the failed one carries GitHub's message.
  - `marks every file failed when the commit fails`
  - `refuses .git folders and files over 100 MB by name, and saves the rest`: `Git doesn't allow this name.` and `Over 100 MB, which GitHub can't store.`
  - `uploads into a repo with no commits yet`
  - `replaces a file that already exists`
  - `writes a clear commit message`: `Add logo.png to icons`, `Add 3 files to icons`, `Add 3 files`.
- [x] **Step 2:** Run it, see it fail, implement, see it pass.
- [x] **Step 3:** Make `useBatchUpload` a thin wrapper around `uploadBatch`. Delete the invented progress timer. Keep what it returns, and add `notice: string | null`, set by `onWait` to `GitHub asked us to slow down. Carrying on at {time}.` Show it in the panel.
- [x] **Step 4:** `npx vitest run && npx tsc -b`.

### Task 4: Delete, move, new folder and image edits as one commit

**Files:** create `src/api/changes.ts`, `src/api/changes.test.ts`, `src/api/hooks/useCommitChanges.ts`; modify `FileExplorer.tsx`, `ExplorerView.tsx`, `ImageEditor.tsx`, `src/api/client.ts`, `src/api/types.ts` (add `mode` to `GithubTreeItem`), `src/api/hooks/index.ts`; delete the files listed above.

**Interfaces produced:**

```ts
export function removeChanges(tree: GithubTreeItem[], items: { path: string; sha: string; type: 'file' | 'dir' }[]): FileChange[]
export function moveChanges(tree: GithubTreeItem[], from: { path: string; sha: string; type: 'file' | 'dir' }, to: string, overwrite?: boolean): FileChange[]
```

- [x] **Step 1: Write failing tests:**
  - `deletes a folder with everything in it, including hidden placeholder files`
  - `does not touch a folder whose name only starts the same`: deleting `icons` leaves `icons-old/a.svg`.
  - `moves a file without downloading it`: no content is read or stored, and there is one commit.
  - `moves a whole folder`
  - `refuses to move a folder into itself`: `A folder can't be moved into itself.`
  - `refuses to move onto a taken name unless told to overwrite`
- [x] **Step 2:** Run it, see it fail, implement, see it pass.
- [x] **Step 3:** Switch every caller to these functions, with `describeError` for messages. The image editor stores the new image, and removes the original in the same commit when asked.
- [x] **Step 4:** Remove the old functions. `grep -rnE "\buploadFile\b|\bdeleteFile\b|lib/github" src` finds nothing. Then `npx vitest run && npx tsc -b && npx eslint .`, with 20 errors or fewer.

### Task 5: Safe Markdown previews

**Files:** create `src/lib/safeHtml.ts`, `src/lib/safeHtml.test.ts`; modify `MarkdownPreview.tsx`.

**Interfaces produced:** `renderMarkdown(source: string): string`

- [x] **Step 1: Write failing tests:** scripts, `onerror`, `javascript:` links, `<iframe>`, `<form>`, `<style>` and `style=` are all removed. Headings, tables, images, code and task lists stay. Links get `target="_blank"` and `rel="noopener noreferrer"`.
- [x] **Step 2:** Run it, see it fail, implement with DOMPurify's HTML-only profile, see it pass.

### Task 6: Word previews in a sealed frame

`docx-preview` writes text from the document straight into the page while it draws, and opens embedded web pages with the app's own permissions. Cleaning its output afterwards is too late, so it runs in a frame that can't reach the app or its token.

**Files:** create `src/lib/docxFrame.ts`, `src/lib/docxFrame.test.ts`; modify `DocxPreview.tsx`.

**Interfaces produced:** `docxFrameHtml(jszip: string, docxPreview: string): string`

- [x] **Step 1: Write failing tests:** library text containing `</script>` can't close the script early, and `renderAltChunks` is off.
- [x] **Step 2:** Implement. `DocxPreview` loads both libraries as text only when a Word file opens, and draws in an iframe whose `sandbox` never includes `allow-same-origin`.
- [x] **Step 3:** Check in a real browser: a normal document appears, and a hostile one can't read `localStorage`.

### Step 1 exit checks

- [x] `npm test`, `npm run build` pass. Lint has 20 errors or fewer.
- [x] The app runs in a real browser against the fake GitHub: 25 files make one commit, and a hostile Markdown file does nothing.
- [ ] The same upload, delete, move and new-folder actions work against real GitHub. Skipped by the owner on 25 December 2026, so this has only run against the stand-in in `src/test/fakeGithub.ts`.

---

## Step 2: The new look and the bucket screen

**Done.** Built on 25 December 2026. Checked in light, dark and at 360 px. With 5,000 files and the processor slowed 4 times, folders and filters took under 25 ms.

**Files:** `src/styles/tokens.css`, `src/styles/base.css`, `src/ui/` (Pill, RoundButton, Icon, Logo), `src/bucket/` (BucketScreen, FileCard, SelectionCard, KindBlocks, FolderPills, FileGrid, FileList), `src/data/useBucket.ts`, `src/data/kinds.ts`, `src/data/links.ts`, `src/data/thumbnails.ts`, `src/routes.ts`.

**Interfaces:** `useBucket(creds)` gives `{ files, folders, totals, truncated, status }` from one file list, remembered between visits. `kindOf(path)` gives one of `image | video | audio | font | code | document | other`. `linkFor(creds, file, format, version?)` gives the text to copy, with special characters in names encoded, which the app doesn't do today.

**Exit checks:** the prototype's first frame works on real data in light, dark and at 360 px. A folder or filter responds within 100 ms with 5,000 files. Refresh and back keep your place. Every link type is tested, including names with spaces, `#` and `%`. A ZIP names any file it couldn't include. Today those are left out silently.

## Step 3: Adding files, undo, history and older versions

**Done.** Built on 25 December 2026. All four tray states, holding files over 20 MB, undo with clashes, Replace, Keep both and Restore were run in a browser against the stand-in GitHub.

**Files:** `src/upload/` (UploadTray, DropLayer), `src/data/undo.ts`, `src/data/history.ts`, `src/history/HistoryScreen.tsx`, `src/bucket/VersionList.tsx`.

**Interfaces:** `undoChanges(commit, currentTree)` gives `{ changes: FileChange[]; clashes: string[] }`. `linkIsLive(url)` answers whether jsDelivr serves it.

**Exit checks:** the four tray states in the spec. Files over 20 MB are held. Undo restores exactly the files an action touched, and asks first if one changed since. Replace and Keep both work.

## Step 4: Full preview and image editor

**Done.** Built on 25 December 2026. All eight preview types open. Hostile Markdown, Word, HTML and SVG files couldn't read the sign-in. `xlsx` now comes from SheetJS's own site at 0.20.3, which fixes both problems.

**Files:** `src/preview/`, `src/editor/`. Existing readers and `ImageEditorUtils.ts` move across. Each loads only when used.

**Exit checks:** all eight preview types open. The editor's current tools all work, and "Save copy" and "Replace original" are one commit each. Replace the spreadsheet reader: `npm audit` reports two high-severity problems in `xlsx` 0.18.5 with no fix published on npm. An SVG opened by itself can't run code as the app.

## Step 5: Getting started, bucket menu and landing page

**Done.** Built on 25 December 2026. Sign-in with GitHub was run against a stand-in for GitHub's page, including forged and used links. A repo at place 230 was found by search.

**Files:** `src/start/` (SignIn, BucketPicker, NewBucket), `src/bucket/BucketMenu.tsx`, `src/landing/Landing.tsx`.

**Exit checks:** sign-in with GitHub and with a token. Repos beyond the first 100 can be found by search, which today's list can't do. Private repos say what won't work. No claim on the landing page goes beyond the spec.

## Step 6: Finish

**Done.** Built on 25 December 2026. First load is about 100 KB, partly because a small request helper replaced axios. Lint has 0 errors, and `npm audit` finds nothing. Not yet run against real GitHub.

First load under 110 KB of compressed JavaScript. Keyboard, screen reader, reduced motion and 360 px checks on every screen. Lint at 0 errors. Old components and styles deleted. The glass rules in `.agents/AGENTS.md` replaced, `DESIGN.md` written, README updated with new screenshots.
