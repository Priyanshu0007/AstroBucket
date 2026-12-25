# AstroBucket redesign: Playful

Status: approved by the owner on 25 December 2026. Build plan: [2026-12-25-playful-redesign.md](../plans/2026-12-25-playful-redesign.md).

Working prototype: [prototype.html](2026-12-25-playful-redesign/prototype.html). Open it in a browser. The first frame is clickable and has a light/dark switch. Its images sit beside it. Older-version pictures, dates, folders and some files in it are samples.

## Why

AstroBucket exists to be the shortest route from a file to a working link. Today it works against that:

- Files start about 61% of the way down the screen, under a large drop area, and the link itself is never shown.
- Uploads and deletes run in parallel against a GitHub endpoint that must be called one at a time, so batches can fail. Upload progress is invented, and batch delete errors are hidden.
- The growth chart is invented, and the storage meter shows the wrong limit.
- A Markdown file in a bucket can run code in the app's page, where the GitHub token is stored.
- Refreshing loses your place, and the back button doesn't work.

## Goals

1. Selecting a file shows its link, and one press copies it.
2. Every action is one commit and can be undone.
3. Every number on screen is real.
4. Folders, filters and searches respond without waiting for the network.
5. People learn what won't work before they do it.
6. The app looks like nothing else in its category, in light and dark.

**Not in this work:** a backend, accounts beyond GitHub, teams, other CDNs, other storage providers, translation.

**It has failed if** it is pretty but slower to get a link from, if big blocks push files off the screen, or if any existing function disappears.

## Approaches considered

| | What it means | Trade-off |
|---|---|---|
| Restyle the current screens | New colours and type on today's layout | Quick, but keeps the buried files and unsafe uploads |
| **Rebuild the interface in place (chosen)** | Same project and stack. New screens and a new data layer. Preview readers and editor maths are reused | More work, but fixes the causes and keeps what works |
| Start a new app | New repo or framework | Loses working code for no gain to the user |

The owner asked for every element to be open to change, chose solid over glass, and chose Playful from four design languages.

## The look

**One rule holds it together: colour means something.** Nothing is coloured for decoration.

| Colour | Meaning | Light, background / text | Dark, background / text |
|---|---|---|---|
| Mint | The selected file, and anything that is live | `#bdf0d3` / `#0f3d28` | `#17503a` / `#c9f7de` |
| Coral | Adding something | `#ff7a59` / `#2b0d04` | same |
| Sky | Images | `#cbe3ff` / `#0c3563` | `#173f69` / `#d3e8ff` |
| Pink | Video and audio | `#ffd3e2` / `#661636` | `#662440` / `#ffdbe7` |
| Butter | Fonts. Also "check this first" messages, always with words | `#ffeaa0` / `#4c3900` | `#574609` / `#ffeeb0` |
| Lilac | Code | `#ddd6ff` / `#30226f` | `#3d3080` / `#e4deff` |
| Grey | Documents and everything else | `#f1f4f2` / `#17221d` | `#1c2420` / `#eef5f1` |
| Ink | The main button | `#17221d` / `#ffffff` | `#eef5f1` / `#111613` |

Page: `#ffffff` light, `#111613` dark. Secondary text: `#56645d` light, `#a0b0a8` dark. Every pair above measures at least 7:1. Secondary text measures at least 5.6:1.

**Type.** Gabarito for everything, self-hosted. Geist Mono only for links and code. Main sizes: 67 landing headline, 43 sign-in, 26–28 titles, 18 main button, 15 body, 13.5 smallest. Letter spacing never tighter than -0.04em.

**Shape.** Blocks 24–26 px corners, thumbnails 18 px, buttons fully round. No outlines on coloured blocks. Only the tilted preview has a shadow. Main controls are 44 px or taller. Small ones (folder pills, link types, tick marks) are at least 28 px with clear space around them.

**Motion.** Two ideas only. Things you can pick up tilt slightly, and the star from the logo turns when a link is copied. Blocks shrink and grow over 450 ms. With reduced motion on, everything changes instantly.

**Logo.** A star dropping into a bucket, drawn in one line weight. It replaces the current logo and favicon.

**Words.** Short and plain: "Bring back", not "Revert commit". GitHub terms appear only where the user is heading to GitHub.

## Screens

### Bucket

On the left, a mint card for the selected file. On the right, top to bottom:

1. Bucket name (opens the bucket menu), search, history, Upload.
2. **Kind blocks.** One per kind present. Width follows real space used, with a minimum so labels fit. Pressing one filters to that kind. These replace the storage page.
3. "7.4 MB used of 150 MB."
4. **Folder pills.** "All" shows every file in every folder. Opening a folder shows its path and its subfolders. Files can be dropped onto a pill to move them.
5. Files, as a grid or a list.

**Big blocks never cost space when there is a lot to see.** In the list, or once the files scroll, the blocks shrink to a single 42 px row and stay at the top. The list adds size and folder, and can be sorted by name, size or kind. Sorting by size replaces the "largest files" table.

**The file card:** preview, name (press to rename), size and dimensions, link type, the link, Copy, then Edit (images only), Move, Download, Delete, then older versions.

- Link types change with the file. CSS for a font gives a full `@font-face`. HTML for a script gives a `<script>` tag.
- The last link type used is remembered.
- Each older version has its own Copy, which gives a permanent link, and Restore.
- After a file is replaced, the card says the normal link can show the old file for up to 12 hours, or 7 days in a browser that already loaded it, and offers the permanent link.
- In a private repo, Copy is off and says "Private, so links won't work". Everything else still works.

**Several files:** tick them, or Shift- or Cmd-click. The card becomes a stack with "Copy 4 links", Move, ZIP and Delete.

**When it opens:** the last file you had selected in that bucket, or the first file. An empty bucket shows a coral block in place of the card, asking for the first file.

### Adding files

Drop or paste anywhere, or press Upload for files or a folder. The Upload button grows into a tray over the kind blocks, so the file list stays usable.

1. **Dropping:** the window turns coral and names the destination folder. The tray lets you change it.
2. **Adding:** real progress for each file. A file over 20 MB is held with "Leave it out" or "Add anyway". Images over 20 MB also get "Make it smaller". Files over 100 MB can't be added, and the tray says so. A name that already exists offers "Replace" or "Keep both".
3. **Checking:** the app asks jsDelivr for each link. It says "live" only when the link answers. If a link doesn't answer within 30 seconds, it says the file is saved and the link is still on its way.
4. **Live:** "Copy 2 links" and Undo.

### Undo and history

- Delete, move and rename happen at once, with an Undo tray. There is no "Are you sure?", except when deleting more than 20 files.
- History lists real commits. AstroBucket's own read as sentences with an Undo. Others show their commit message and a link to GitHub.
- Undo makes a new commit that puts back only the files that action touched. If one has changed since, the app names it and asks before replacing it.

### Full preview

Pressing the preview grows the mint card to fill the window, with the file large and the link controls beside it. Arrow keys move between files. All current preview types stay: image, video, audio, PDF, Markdown, code, spreadsheet, Word.

### Image editor

All current tools stay: crop with set shapes, resize with a lock, rotate, flip, format, quality. The new size is the largest thing on the panel. "Save copy" is the main button. "Replace original" is second, and can be undone. The commit-message box goes, because the app writes a clear message itself. The save path moves into "Save copy".

### Getting started and the bucket menu

- **Sign in:** GitHub, or an access token.
- **Choose a bucket:** one searchable list of your repos, plus New bucket. This replaces attaching repos one by one. Private repos say what won't work.
- **Bucket menu:** switch bucket, new bucket, remove from list, light/dark/automatic, sign out. It replaces the settings window.

### Landing page

One screen: the promise, a sample file with its link, the real limits, and undo. The claims about unlimited bandwidth go, because jsDelivr's terms don't support them.

### Phone

The bucket screen drops the card. Tapping a file fills the screen with it. Upload stays at the bottom, within reach of a thumb. Usable down to 360 px.

### Problems

| When | What the user sees |
|---|---|
| Offline | The files already loaded, still searchable, with "You're offline. Changes are paused." |
| GitHub limit reached | The time it resets. Waiting uploads carry on by themselves |
| Sign-in expired | A sign-in tray on top of the current screen, so nothing is lost |
| Someone else changed the bucket | The change is reapplied on top. The user is asked only if the same file changed |
| More files than GitHub lists at once | "Showing part of this bucket", and folders load as they are opened |

## Behaviour underneath

**One action, one commit.** Upload file contents, then make one tree and one commit, then move the branch. Move and rename reuse the content already stored, so nothing is downloaded or uploaded again. At most three contents upload at once, and the app backs off when GitHub asks it to. If the branch has moved, rebuild on the new version and try again, up to three times.

**One file list.** Load the repo's file list once. Folders, search, filters, counts and sizes come from it. After an action, update it straight away and undo the update if the action fails. Remember it between visits, show it at once, then refresh quietly.

**Addresses.** Bucket, folder, file and history each have a URL, so refresh, back and sharing work.

**Thumbnails.** Make a small copy the first time an image is seen and keep it in the browser by its content ID. Files being uploaded get theirs without a download. Images over 3 MB show their kind tile until opened.

**Safety.** Markdown is cleaned before it is shown. Word files are drawn in a sealed frame that can't reach the app or its token, because their preview library is unsafe before any cleaning could happen. Code and spreadsheet contents are shown only as text. Files are identified by path, so identical files no longer clash.

**Speed targets.** First load under 110 KB of compressed JavaScript, down from 301 KB, with previews, the editor and ZIP loaded only when used. A folder or filter responds within 100 ms with 5,000 files.

**Keyboard.** Arrows move, Enter or Cmd/Ctrl+C copies the link, Space opens the preview, `/` searches, Delete deletes, Cmd/Ctrl+Z undoes. Copying selected text still copies the text.

## Build order

Each step leaves the app working.

1. Safe previews, one-commit actions, and tests for both.
2. The new look, addresses, and the bucket screen.
3. Adding files, undo, history and older versions.
4. Full preview and image editor.
5. Getting started, bucket menu and landing page.
6. Speed, keyboard, phone and accessibility checks, then project docs. The glass rules in `.agents/AGENTS.md` are replaced, and a DESIGN.md is written.

New packages: DOMPurify (cleans previews), plus Vitest and jsdom (tests, development only).

## How we'll know it works

- Tests cover building commits, undo, conflicts, link types, kinds and storage totals.
- The build and lint checks pass. Lint has 20 errors today.
- Adding 25 files makes exactly one commit, and Undo restores the previous state.
- A Markdown file with a script in it does nothing when previewed.
- Every screen is checked in light, dark, at 360 px, by keyboard alone, and with reduced motion.

## Calls made here for the owner to check

1. Deleting doesn't ask first, because it can be undone.
2. "All" shows files from every folder together.
3. The storage page goes. Its real parts move into the kind blocks and the size sort.
4. The commit-message box goes from the editor.
5. The bucket limit is shown as 150 MB. jsDelivr's own documents disagree (150 MB in one, 50 MB in another), so the app turns the figure butter from 50 MB and explains why.

## Left to the builder

File and component structure, the router, how progress is measured, how long lists are kept fast, exact icon drawings, and small spacing choices that fit the rules above.
