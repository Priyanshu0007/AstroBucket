# Working on AstroBucket

Read [PRODUCT.md](../PRODUCT.md) for what the app is for, and [DESIGN.md](../DESIGN.md) before changing how anything looks.

## How it works

- The app runs in the browser and talks to the GitHub API directly. A bucket is a repo, a file is a file, and every change is one commit.
- The only server code is `api/auth/github.ts`, which swaps GitHub's sign-in code for a token.
- Tokens stay in `localStorage`. Never send one anywhere but GitHub.

## Where things are

| Folder | Holds |
|---|---|
| `src/api` | Talking to GitHub: requests, commits, uploads, error messages |
| `src/data` | The file list, links, undo, history, thumbnails, sign-in and settings |
| `src/bucket`, `src/upload`, `src/history`, `src/preview`, `src/editor`, `src/start`, `src/landing` | One folder for each part of the screen |
| `src/ui` | Pieces shared by the screens |
| `src/styles` | `tokens.css` and `base.css` are shared. The others belong to one part |
| `src/test/fakeGithub.ts` | A stand-in for GitHub, for tests |

## Rules

- **One action is one commit.** Make changes with `useBucketActions().change`, which also gives Undo. Pass `expected` for each file, so a newer version is never overwritten.
- **Never run what is inside a file.** Markdown goes through `src/lib/safeHtml.ts`, Word files show in a sandboxed frame, and SVGs are only shown as `data:` images.
- **Keep the first load under 110 KB** of compressed JavaScript. Previews, the editor, history and ZIP load when they're used.
- **Lists must stay quick with 5,000 files.** Only the rows on screen are drawn.
- Plain CSS, no Tailwind. Exact versions in `package.json`.
- `npm test`, `npm run lint` and `npm run build` must pass.
