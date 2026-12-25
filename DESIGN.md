---
name: AstroBucket
description: Drop a file, get a link. Solid, playful blocks where colour always means something.
colors:
  page: "light-dark(#ffffff, #111613)"
  soft: "light-dark(#f1f4f2, #1c2420)"
  soft-2: "light-dark(#e4e9e6, #2a3530)"
  ink: "light-dark(#17221d, #eef5f1)"
  on-ink: "light-dark(#ffffff, #111613)"
  quiet: "light-dark(#56645d, #a0b0a8)"
  mint: "light-dark(#bdf0d3, #17503a)"
  mint-ink: "light-dark(#0f3d28, #c9f7de)"
  mint-well: "light-dark(#ffffff, #0f2c20)"
  coral: "#ff7a59"
  coral-ink: "#2b0d04"
  sky: "light-dark(#cbe3ff, #173f69)"
  sky-ink: "light-dark(#0c3563, #d3e8ff)"
  pink: "light-dark(#ffd3e2, #662440)"
  pink-ink: "light-dark(#661636, #ffdbe7)"
  butter: "light-dark(#ffeaa0, #574609)"
  butter-ink: "light-dark(#4c3900, #ffeeb0)"
  lilac: "light-dark(#ddd6ff, #3d3080)"
  lilac-ink: "light-dark(#30226f, #e4deff)"
typography:
  display:
    fontFamily: "Gabarito, system-ui, sans-serif"
    fontSize: "clamp(56px, 8.2vw, 96px)"
    fontWeight: 600
    lineHeight: 0.88
    letterSpacing: "-0.04em"
  title:
    fontFamily: "Gabarito, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: "-0.018em"
  body:
    fontFamily: "Gabarito, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.3
  label:
    fontFamily: "Gabarito, system-ui, sans-serif"
    fontSize: "14.5px"
    fontWeight: 500
  link:
    fontFamily: "'Geist Mono', ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  field: "16px"
  thumb: "18px"
  block: "24px"
  card: "26px"
  tray: "28px"
  pill: "99px"
components:
  button:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 20px"
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.pill}"
  button-coral:
    backgroundColor: "{colors.coral}"
    textColor: "{colors.coral-ink}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.mint-ink}"
    rounded: "{rounded.card}"
  field:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    height: "48px"
---

## Overview

Solid blocks of colour, one friendly typeface, and the link always in reach. The tokens live in `src/styles/tokens.css`, and the shared pieces in `src/styles/base.css`. There is no glass, blur or gradient text.

## Colors

**Colour means something. Nothing is coloured for decoration.**

| Colour | Means |
|---|---|
| Mint | The selected file, and anything that is live |
| Coral | Adding something |
| Sky | Images |
| Pink | Video and audio |
| Butter | Fonts. Also "check this first" messages, always with words |
| Lilac | Code |
| Grey (`soft`) | Documents and everything else |
| Ink | The main button, and what is chosen in a set |

Every colour has its own text colour. Always use the pair. Each pair measures at least 7:1, and `quiet` measures at least 5.6:1 on the page. A kind's colours come from a class such as `k-image`, which sets `--kind` and `--kind-ink`.

Light and dark come from `light-dark()`. The page follows the system unless someone picks a theme, which sets `data-theme` on `<html>`.

The landing page and the bucket picker are the exceptions. Their blocks and letters use the same colours to tell things apart.

## Typography

Gabarito for everything, served from the app. Geist Mono only for links and code. Titles are 26 to 34 px, the main button is 18, body is 15, and nothing people read is smaller than 13.5, apart from links. Letter spacing is never tighter than -0.04em.

## Layout

The bucket screen is a mint card on the left (292 to 352 px) and the files on the right, with 16 px between. Big blocks never take space from a long list: once files scroll, the kind blocks fold to one 42 px row.

Below 760 px the card becomes a full screen that opens from a file, trays rise from the bottom, and Upload stays under the thumb. Everything works at 360 px.

## Elevation & Depth

Flat. Only things you could pick up or that float have a shadow: the tilted preview (`--lift`), and menus, trays and messages (`--float`).

## Shapes

Buttons are fully round. Blocks are 24 to 28 px, thumbnails 18, fields 16. Coloured blocks have no outlines. The one ring in the design marks a chosen file or kind.

Main controls are at least 44 px. Small ones are at least 28 px, with clear space around them.

## Components

- **Copy button.** Ink, full width. The star from the logo turns as the word changes to "Copied".
- **Tray.** Grows out of Upload. Coral while asking for files, white while working, mint once links are live.
- **Message.** One at a time, at the bottom. Ink for what just happened, with Undo. Butter for a problem or a question, which stays until answered.
- **Motion.** Things you can pick up tilt a little, and the star turns. Blocks change size over 450 ms. With reduced motion, everything changes at once.
- **Logo.** A star dropping into a bucket, in one line weight.

## Do's and Don'ts

- Do say what won't work before someone does it, in butter, with words.
- Do show real numbers only.
- Do write short, plain words: "Bring back", not "Revert commit".
- Do give every action an Undo, not a question.
- Don't use coral for anything but adding.
- Don't add a colour that has no meaning in the table above.
- Don't use blur, see-through panels, gradient text or coloured side stripes.
