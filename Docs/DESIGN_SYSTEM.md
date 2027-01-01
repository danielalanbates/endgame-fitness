# Endgame Fitness design system: Forge (7.56.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://endgamefitness.app/ · Support: help@batesai.org

Daniel asked for a polished look that doesn't read as a generic website with emojis, and said "All graphics should be custom made". He picked **Forge** out of two directions on 2026-12-18. This page is the reference for anyone (person or AI) changing how the web app looks.

## Rules

| Rule | Why |
|---|---|
| No emoji anywhere the app writes text. | Daniel: "Emojis aren't a good look." `tests/icons.test.mjs` fails on emoji in `app.mjs`, `core.mjs`, `joy.mjs`, `celebrate.mjs`, `update-bar.mjs`, `launch-guard.mjs` and every `views-*.mjs`. |
| Every graphic is the app's own. | No Lucide, Phosphor, Material, Font Awesome or any other icon pack. Icons are drawn by hand in `icons.mjs`. |
| Colours come from tokens. | Write `var(--accent)`, never a hex value, so both themes work. |
| The dragon logo stays the brand mark. | `dragon-*.webp` / `dragon-*.png` are unchanged. |
| Accessibility holds. | Body text at least 7:1, muted and accent text at least 4.5:1 on the page in both themes (tested). Tap targets keep their sizes from 7.53.0. Decorative icons are `aria-hidden`; an icon on its own gets a `label`. |

## Look in one line

Dark graphite panels, ember orange accent, condensed uppercase headings, square 2 px line icons with one ember-filled area.

## Tokens (`style.css`, top of file)

`:root, :root[data-theme="dark"]` is Forge dark (the default) and `:root[data-theme="light"]` is Forge light. Both define the same names.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--accent` | #FF6A1A | #E45F17 | Ember: buttons, active nav, rings, bars. Light is darker so marks reach 3:1 on white |
| `--accent-2` | #FF9A57 | #C4470A | Focus rings |
| `--accent-rgb` | 255 106 26 | 228 95 23 | Tints: `rgb(var(--accent-rgb) / .14)` |
| `--on-accent` | #1A0B02 | #1A0B02 | Text on an ember fill (6.7:1 dark, 5.4:1 light) |
| `--accent-text` | #FF9A57 | #B03E07 | Ember-coloured text on the page (links, "See all") |
| `--chip-text` | #FFC3A0 | #8F330A | Text in tinted chips |
| `--hero` | = `--accent` | = `--accent` | Primary buttons and hero cards |
| `--scale`, `--on-scale`, `--scale-text`, `--scale-rgb` | #62C554, #06170A, #7FD672 | #35852C, #FFFFFF, #256B1E | Done: green fills, their label, green text |
| `--gold`, `--on-gold`, `--gold-text`, `--gold-rgb` | #F2C14E, #1F1602, #F2C14E | #D9A017, #1F1602, #7D5800 | Earned: XP, levels, records. `--gold` is only ever a fill with `--on-gold` on it |
| `--gold-mark` | #F2C14E | #9A6F00 | Gold marks with nothing written on them: level ring, meters, achievement icons (3.7:1 or better on every panel) |
| `--ice`, `--on-ice`, `--ice-text`, `--ice-rgb` | #7CC4F5, #04121F, #9AD2F8 | #327AAC, #FFFFFF, #1C669B | Rest and deload |
| `--bg` | #0A0C0B | #F1F3EE | Page |
| `--panel`, `--panel-2`, `--panel-3` | #131614, #1A1E1B, #252B27 | #FFFFFF, #F5F7F2, #E6EAE2 | Cards, raised rows, tracks and pressed states |
| `--field` | #0A0C0B | #FFFFFF | Inputs |
| `--field-line` | #6E7470 | #81877F | The edge of inputs, selects, steppers and tick boxes (at least 3:1) |
| `--nav-bg`, `--nav-line`, `--nav-text`, `--nav-icon` | #070908, #191D1A, #C3C9C4, #8B948D | #FBFCFA, #DFE4DB, #333A35, #667069 | Sidebar and bottom bar |
| `--text`, `--muted` | #F2F4F0, #9DA69F | #131714, #57605A | Text |
| `--line`, `--line-2` | #232925, #333B36 | #DFE4DB, #C7CFC3 | Hairlines on cards and labelled buttons (decorative, under 3:1 on purpose) |
| `--timer-work`, `--timer-steady`, `--timer-rest`, `--timer-done`, `--timer-plenty`, `--timer-low` | #D92D20, #0F7F74, #2877C4, #1C8463, #15803D, #F59E0B | same | Timer boxes: one fill per phase, label `--white` (or `--on-gold` on amber) |
| `--white`, `--black` | #FFFFFF, #000000 | same | Constants: a label on a coloured fill, shadows, scrims |
| `--icon-tone` | = `--accent` | = `--accent` | Fill of an icon's accent area (`.ico .f`) |
| `--purple` | = `--accent` | = `--accent` | Legacy alias so older rules pick up Forge |
| `--blue`, `--green`, `--orange`, `--yellow`, `--amber`, `--red`, `--cyan`, `--ok` | #7CC4F5, #62C554, #FF9A57, #F2C14E, #F2C14E, #FF6B5E, #56BEEA, #3E9A34 | #1C669B, #2B7A23, #B03E07, #7D5800, #7D5800, #C62A1D, #3E89A8, #2B7A23 | Status and legacy text colours |

Contrast held by the stylesheet (measured 2026-12-22, static): text and labels at least 4.5:1, marks that carry meaning and control edges at least 3:1, in both looks. Still under 3:1 by choice: bar tracks and empty marks, hairlines on labelled buttons, the chosen segment's fill (it is also bold). A state is never shown by red against green alone: a missed day is a ring, a partly done day a half disc.

`index.html`, `manifest.webmanifest` and the goal pages use the dark page colour #0A0C0B as theme colour; `theme.mjs` switches the theme-color meta to #F1F3EE in light.

### Spacing (8.53.0, GUI idea 29)

`--sp-1` 4px, `--sp-2` 8px, `--sp-3` 12px, `--sp-4` 16px, `--sp-5` 20px, `--sp-6` 24px, `--sp-8` 32px, declared once in the dark `:root` (both looks share them). New rules use only these; `.card`, `.row-between`, `.stats3` already do, older rules move over when they are touched. A test keeps the 8.53.0 block on the grid.

## Type

| Face | File | Use |
|---|---|---|
| "EF Display" = Barlow Condensed 700 and 800 | `font-display-700.woff2`, `font-display-800.woff2` | Page titles, card headings, nav labels, buttons; uppercase |
| "EF Text" = Inter 400 to 700 | `font-text-400…700.woff2` | Everything else |

Both are SIL Open Font License 1.1; credits and licence text are in `fonts-OFL.txt`, which ships with the app. The fonts are served from the app itself (no Google Fonts request). Page titles get an "Endgame Fitness" kicker through `.page-title::before`.

## Icons (`icons.mjs`)

7.63.0 added `yoke`, `log`, `sandbag`, `keg` (strongman implements) and `grip` (the drag handle on the priority ranking).

8.2.0 added `half` (a half-filled disc: partly done; its filled half is `--scale`).

Player badges (`local-game.mjs` `COLORS`): the symbol is white, or dark on the colours in `PALE_COLORS` (peach, mint, yellow), so it reads at 3:1 or better across the part of the badge it covers. `tests/colour-contrast.test.mjs` measures this and the gold marks.

`.why-line` (8.3.0) is the In-depth coaching reason: small muted text above a movement or a food. On the meal plan it is a row of its own (`tr.why-row`) so it runs the width of the table.

126 original icons on a 24 by 24 grid: 2 px strokes in `currentColor` with square caps, and at most one filled accent area (class `f`, filled with `--icon-tone`). Inactive nav icons drop the fill.

| Call | Gives |
|---|---|
| `icon(name, { size, cls, label, fallback })` | Inline `<svg class="ico ico-NAME">`. Default 20 px; CSS sizes `svg.ico` to 1.25em in text. Unknown names draw `fallback` (default `sparkle`). |
| `withIcon(name, html)` | Icon followed by `<span>html</span>` |
| `drawIcon(ctx, name, x, y, size, { stroke, tone })` | The same icon on a canvas (share card) |
| `iconName(x)` | The icon name for a name or an older emoji, or null |
| `stripEmoji(text)` | Plain text without emoji (keeps © and arrows); used by `note()` and the celebration text |
| `iconizeHtml(html)` | Safety net run on every full render and on the exercise picker lists: emoji in text become icons, emoji inside tags, attributes, `textarea`, `option`, `title`, `script` and `style` are removed |
| `LEGACY` | Map from older emoji to icon names |

In source, import as `import { icon as I } from "./icons.mjs"` and write `${I("trophy")} Won`.

### Older data that still holds emoji

Saved players (`avatarEmoji`), group emblems, feed reaction keys (stored on the server as emoji), programs saved before 7.56.0 and several data modules (`goal-catalog.mjs`, `program-generator.mjs`, `game-rules.mjs`, `safety-gear.mjs`, `skip-reasons.mjs`, `lifetime-quests.mjs`, `checkins.mjs`, `social.mjs`, `program-model.mjs`, `waiver.mjs`) still carry emoji as data. `icon()` accepts those and draws the matching icon through `LEGACY`, and `iconizeHtml` catches any that reach the screen. A test fails if a data module gains an emoji that `LEGACY` can't map. `program-generator.mjs` was left as is on purpose: changing its output needs a `MODEL_VERSION` bump and rebuilds everyone's program.

New code stores icon names: avatar symbols (`local-game.mjs SYMBOLS`), achievement badges (`views-game.mjs ACH_BADGE`), group emblems (`GROUP_EMBLEMS`, a select, at most 16 characters to fit the server field). The free-typed "Any emoji" profile picture box was removed; a player picks an icon, an achievement badge or a photo.

### Adding an icon

1. Sketch it on a 24 by 24 grid with 2 px of padding. Keep strokes 2 px, square caps, miter joins.
2. Add an entry to `ICONS`: a list of parts `[kind, data, tone]`, kind `p` (path d), `c` ([cx, cy, r]) or `r` ([x, y, w, h, rx]); tone `"f"` for the one filled accent area.
3. If it replaces an emoji, add the emoji to `LEGACY`.
4. Check it at 16, 20 and 40 px in both themes (the contact sheet script below), and run `npm test`.

### Current set

`dashboard`, `home`, `dumbbell`, `kettlebell`, `program`, `trophy`, `medal`, `target`, `compass`, `flag`, `chart`, `bars`, `stopwatch`, `chat`, `people`, `gear`, `flame`, `sun`, `moon`, `bolt`, `swords`, `castle`, `calendar`, `check`, `close`, `plus`, `play`, `prev`, `pause`, `arrow`, `chevron`, `chevdown`, `bandage`, `walk`, `run`, `star`, `crown`, `versus`, `broadcast`, `list`, `warning`, `heart`, `lock`, `bike`, `mountain`, `sparkle`, `shield`, `volume`, `mute`, `menu`, `more`, `swap`, `info`, `sleep`, `rest`, `chevup`, `muscle`, `barbell`, `scale`, `book`, `mobility`, `medical`, `confetti`, `snowflake`, `rocket`, `gem`, `sprout`, `hammer`, `person`, `camera`, `hand`, `zen`, `finish`, `climb`, `swim`, `belt`, `road`, `tree`, `row`, `boxing`, `ball`, `wind`, `cone`, `leaf`, `stone`, `repeat`, `wave`, `leg`, `ski`, `bench`, `rack`, `pullup`, `rings`, `band`, `wheel`, `box`, `rope`, `stairs`, `luggage`, `cheer`, `share`, `drop`, `ticket`, `chain`, `gift`, `pin`, `stop`, `brain`, `pen`, `clock`, `shoe`, `circle`, `burst`, `battery1`, `battery2`, `battery3`, `battery4`, `battery5`, `building`, `bulb`, `map`, `note`, `paw`, `undo`, `flip`

App icons and launch screens (7.58.0): `scripts/make-app-icons.py` draws them from `dragon-logo.webp` on `#0C0D10` with an ember glow and floor line. Maskable icons keep the dragon inside the 60% safe zone. Rerun the script after changing the logo. See `Docs/NATIVE_FEEL.md`.

## Components

The Forge layer is the block "===== Forge design system (7.56.0) =====" near the end of `style.css`, followed by small fixes. It restyles, without new markup: cards (panel with a 1 px line), buttons (primary = ember gradient with `--on-accent` uppercase label; default = panel), fields, chips and tags, the sidebar (uppercase labels, ember left bar on the active page), the bottom tab bar and sub-tabs, hero cards, stat tiles, the level ring, bars, the workout set rows and effort boxes, menus, notices, the XP bubble (`.joy-xp`; star sparks are a CSS clip-path, no markup) and the update bar. The Mac blocks from 7.49.0 to 7.54.0 still come last for desktop sizes.

- Today card (8.15.0, `.today-card`): ember left edge (ice on rest days, green when done), an uppercase kicker, a display-face name, a short list, one primary button.
- Progress bars (`.today-bar`, `.wk-progress`): 6 px, `--panel-3` track, `--accent` fill, no motion under Reduce Motion.
- Undo message (`#notice.has-undo`): the usual message with an underlined UNDO button; it is the only message that takes taps.
- No text glyphs for controls: use `more`, `chevdown`, `chevup`, `chevron`, `close`, `flip` from `icons.mjs` (8.15.0 replaced them in the live workout). Typographic marks inside text (3 × 10, ›) stay.
- Messages (8.16.0, `#notice`): a small panel card with a mark: a green tick, or an amber warning sign when the text says something didn't or can't happen (`core.mjs` `noticeTone`). Words only; never an emoji.
- Sets x reps (8.16.0, `.scheme-pill`): a soft ember pill on the right of every exercise row; green when that exercise is done.
- Home (8.16.0): one setup banner at a time; cards in one order on every screen: Today, streak, food, today's tiles, quests, recent, achievements, community.
- Empty state (8.53.0, `emptyState(icon, line, button)` in `core.mjs`): a round tinted icon, one line, at most one button. Used for Home recent workouts, the feed, the board and friends.
- Loading (8.53.0, `shimmer(what, rows)`): grey bars that sweep; still under Reduce Motion; `role="status"` with "Loading …" for screen readers. Replaces spinner + "Loading…".
- Friend row (8.53.0, `friendRow` in `views-community.mjs`, `friend-row.mjs`): a drawn letter badge in one of six token hues, a green ring when they trained today, and a small "Trained 2 h ago" line.
- Finish summary (8.53.0, `.fin-card`): one card (stats, records, then extras under a hairline), one sticky Done.
- Takeaway (8.53.0, `.takeaway`): one plain sentence with the bulb mark under a chart, saying what it means.
- Settings index (8.53.0, `.set-index`): a sticky side list of section names at 1100 px and wider; hidden on phones.
- Rest pill (8.53.0): in the phone layout the running timer is a round-ended bar fixed just above the tab bar.
- Short choices (8.53.0): 2 to 4 short options are segmented buttons (`.seg`), longer lists keep the drop-down; RIR keeps its stepper.
- Test bar (8.53.0, `.test-bar`): dashed strip on draft builds in test mode only.
- Weight chips (8.54.0, `.wchips` in `weight-chips.mjs`): four chips above a focused weight box, 44×40 px, out of the Tab order; shown only while the box has focus.
- Chart label (8.54.0, `.ch-tipbox` in `chart-tip.mjs`): a text-coloured rounded label with the background colour for its words, kept inside the chart, above the point unless there's no room. The tapped dot or bar gets an outline.
- Workout list (8.54.0, `.wk-outline` in `wk-outline.mjs`): at 1200 px wide and 560 px tall or more, a sticky 236 px list beside the cards; the current exercise has an accent dot and an inset accent edge on its card.
- Pressed look (8.16.0): buttons and menu rows shrink a touch when pressed, or darken under Reduce Motion.

## Voice

Daniel, Dec 21, 2026: the site read like "a chat log that an ai made with itself while editing the web site". `tests/plain-words.test.mjs` guards this.

- Talk to the player about their training, food or recovery. Never about the app: no version numbers, no "now", "used to" or "moved", no reasons for a design choice.
- One fact, once per page. If a card needs a paragraph, it is two cards or none.
- Everyday words: "sets a week", not "weekly volume"; "nothing this week", not "0 below floor". RIR, RPE and deload are fine where the player uses them.
- Say what to do: "Drop the weight about 10%", not "fatigue detected".
- Reasons belong in `Docs/` and code comments.

## Appearance setting (`theme.mjs`)

Settings > Appearance: **Dark** (default), **Light**, **Match my device**. Stored on the device in `localStorage["ef-theme"]`, applied as `<html data-theme="dark|light">` by `initTheme()` at boot; "Match my device" follows `prefers-color-scheme` live. Not synced to the account.

## Checking the look

- Screenshots: serve `Web/local-app` with `node tests/e2e/serve.mjs .` and capture phone (390 by 844) and Mac (1280 by 860) in both themes. Set `localStorage["ef-theme"]` to `light` before load for light.
- `style.css` changes need the `?v=css-<8 hex>` hash updated in `index.html` and `sw.js` (tested).

## Next pathways

1. Move the remaining data-module emoji to icon names when each module is next touched (`program-generator.mjs` only with a `MODEL_VERSION` bump).
2. Sync the Appearance choice with the account if Daniel wants it to follow him across devices.
3. Player colours (`local-game.mjs COLORS`) still start with purple; consider an ember-first palette.
4. The Mac app (Swift) still uses SF Symbols and emoji; port the Forge tokens and icons if the Mac app is updated.
5. Set the theme before first paint (a tiny inline script in `index.html`) if a flash of dark shows for light users.
