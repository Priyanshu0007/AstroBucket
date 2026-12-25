# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers and makers who need a permanent public URL for a small asset (an image for a README, a font, a script, a stylesheet) and already have a GitHub account. They arrive mid-task from an editor or a pull request, want the link, and go back. *(Inferred from the README, landing copy and feature set. The owner accepted "the fastest route from a file to a working link" as the product's purpose.)*

## Product Purpose

AstroBucket turns a GitHub repository into a file bucket and gives every file a jsDelivr CDN link. Success is the shortest route from a file on the user's machine to a working link in their clipboard, in an app that itself loads and responds fast.

## Positioning

There is no AstroBucket server holding files. The bucket is the user's own Git repository, so every change is a commit: it has history, it can be undone, and it stays with the user if AstroBucket disappears.

## Operating Context

- Used beside an editor, a browser and a GitHub tab, mostly on a desktop, sometimes on a phone to grab a link.
- Files arrive by drag, paste (screenshots) or file picker, singly or as whole folders.
- Links are pasted into Markdown, HTML, CSS and plain chat.

## Capabilities and Constraints

- React 19, Vite 8, TypeScript, vanilla CSS, TanStack Query. No Tailwind.
- Client-side app. The one server piece is the OAuth code exchange (`api/auth/github.ts`), so "credentials never leave your browser" is only strictly true for personal access tokens. API tokens are stored in `localStorage`.
- Existing functions to keep: GitHub OAuth and token sign-in, attach / create / detach a repository, browse, search, upload files and folders, create folder, move, delete, batch delete, batch ZIP download, copy CDN links, previews (image, video, audio, PDF, Markdown, code, spreadsheet, DOCX), image editor with crop / rotate / compress / convert, storage breakdown.
- Added in the December 2026 redesign: rename, undo, one commit per operation, link formats, latest versus pinned links, real change history, warnings before a file is too big to serve.
- GitHub: the contents endpoints must not be called in parallel. Recursive trees are capped at 100,000 entries / 7 MB and flag `truncated`. Files over 100 MB are unsupported.
- jsDelivr defaults: 20 MB per file and 150 MB per GitHub repository (its data API README says 50 MB). Branch links are cached 12 hours at the CDN and 7 days in browsers. Commit links are immutable and cached for a year. HTML is served as plain text. Private repositories are not served.
- jsDelivr's terms prohibit use as a general-purpose file or media host.

## Brand Commitments

- The name AstroBucket.
- Solid surfaces. The owner rejected the glass treatment.
- Nothing else carries over. The owner asked that every element be open to complete change with no reference to the previous design, including its palette, typefaces, logo drawing and layout.

## Evidence on Hand

- Screenshots of the app with sample files, in `docs/screenshots/`.
- Measured on 25 December 2026: the bucket screen loads about 100 KB of compressed JavaScript, down from 301 KB. Opening a folder or a filter with 5,000 files took under 25 ms with the processor slowed 4 times.
- No testimonials, customer names, usage counts or benchmarks exist. Do not invent any.

## Product Principles

1. The link is the product. It is visible wherever a file is, and one action from the clipboard.
2. Every change is one commit, and can be undone.
3. Show true numbers or none.
4. The interface never waits for the network to show something it already knows.
5. Say what will not work before the user does it.

## Accessibility & Inclusion

Not specified by the owner. Working target: WCAG 2.2 AA, full keyboard operation, reduced-motion support, usable at 360 px wide.
