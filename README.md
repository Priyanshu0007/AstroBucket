# AstroBucket

Drop a file, get a link. AstroBucket saves files to a GitHub repo you own, and gives each one a public [jsDelivr](https://www.jsdelivr.com/) link.

**[Open AstroBucket](https://astrobucket.vercel.app)**

![The bucket screen: the selected file and its link on the left, every file on the right](docs/screenshots/bucket.jpg)

## What it does

- **Links first.** The selected file's link is always on screen, one press from your clipboard, as a plain link, Markdown, HTML or CSS.
- **Add files by dropping, pasting or choosing them.** All the files you add together become one commit, and AstroBucket checks each link before it says the link is live.
- **Undo anything.** Uploads, moves, renames, edits and deletes are commits in your repo. Undo puts back only the files that change touched.
- **Older versions.** Every file keeps its past versions, each with a permanent link.
- **Preview** images, video, audio, PDF, Markdown, code, fonts, spreadsheets and Word files.
- **Edit images:** crop, resize, rotate, flip, and convert to WebP, JPEG or PNG.
- **Works by keyboard,** on a phone, and in light or dark.

| Image editor | Dark | Phone |
|---|---|---|
| ![Cropping an image](docs/screenshots/editor.jpg) | ![The bucket screen in dark](docs/screenshots/bucket-dark.jpg) | ![One file on a phone](docs/screenshots/phone.jpg) |

The screenshots show sample files.

## What to know first

- The repo has to be **public** for links to work.
- jsDelivr serves files up to **20 MB**, from repos up to **150 MB**. One of its documents says 50 MB, so AstroBucket warns you from there.
- jsDelivr is for open source files. Its [terms](https://www.jsdelivr.com/terms/acceptable-use-policy-jsdelivr-net) don't allow using it as general file or media hosting.
- After you replace a file, its usual link can show the old one for up to 12 hours, or 7 days in a browser that already opened it. The permanent link is right straight away.

## Your sign-in

There is no AstroBucket server holding your files. The browser talks to GitHub directly, and your sign-in is kept in that browser's `localStorage`.

- **An access token** goes only to GitHub.
- **Continue with GitHub** passes through one small function, [`api/auth/github.ts`](api/auth/github.ts), which swaps GitHub's one-time code for a token. It doesn't store anything.

## Keyboard

| Key | Does |
|---|---|
| Arrow keys, Home, End | Move between files. Hold Shift to select several |
| Enter | Copy the link |
| Space | Open the preview |
| Delete | Delete, with Undo |
| `/` | Search |
| Cmd or Ctrl with C, A, Z | Copy the link, select all, undo |

## Run it yourself

You need Node.js 22 or later.

```bash
git clone https://github.com/Priyanshu0007/AstroBucket.git
cd AstroBucket
npm install
npm run dev
```

You can sign in with an access token straight away. For "Continue with GitHub", make a GitHub OAuth app and copy `.env.example` to `.env`.

| Command | Does |
|---|---|
| `npm test` | Runs the tests, against a stand-in for GitHub |
| `npm run build` | Checks types and builds |
| `npm run lint` | Checks the code |

It's built with React, TypeScript, Vite and plain CSS. [DESIGN.md](DESIGN.md) describes the look, and [PRODUCT.md](PRODUCT.md) describes what the app is for.

---

Made by [Priyanshu Gupta](https://priyanshu0007.vercel.app)
