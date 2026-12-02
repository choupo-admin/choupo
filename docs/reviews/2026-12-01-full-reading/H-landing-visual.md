# www.choupo.org home page: visual formatting review

Reviewed 2026-12-01. Rendered: the LIVE site (https://www.choupo.org, HTTP 200) with
Playwright/Chromium at 1366x768, 1920x1080, 390x844 (mobile), plus 768, 920, 960 and 1024 px
checks. The live HTML is the built form of `origin/main:site/index.html` (same CSS; the build
only fills the generated blocks), so every `file:line` below is `site/index.html` on origin/main.
Screenshots: `shots/` beside this file (`d1366-t00..08`, `d1920-*`, `m390-t00..13`, `t768-*`,
`d920-nav.png`, `d1366-dejavu-fold.png`). Raw measurements: `measure.txt`.

Scope: formatting only (layout, type, spacing, hierarchy, alignment, contrast, colour,
responsiveness, consistency). Wording and section order are the other reviewer's.

Limit of this review: the render machine has Inter installed, so every screenshot shows Inter.
What a Windows or macOS visitor sees (finding 2) is derived from the CSS font-matching rules,
not from a render; it must be checked on a real Windows machine.

## 1. Verdict

1. The page is a 12 432 px column of text (16.2 screens at 1366x768; 21 444 px, 25 screens, on a
   phone) with no picture of the product anywhere: the only images are the logo, three times.
2. The first screen is misaligned and undecided: the hero block starts 170 px to the right of the
   logo and of every section below it, stacks seven type levels in 500 px, and has no button.
3. There is no type or spacing system: 15 font sizes, 9 font weights, 3 text measures in one
   section, 5 kinds of card, 5 kinds of link; and the font itself is never loaded, so the page
   only looks as designed on a machine that happens to have Inter.

## 2. Findings, in the order a first-time visitor meets them

### S1 (seen in the first 5 seconds)

**F1. Hero column is off the page grid by 170 px.**
Where: `.hero-content`, line 163 (`max-width: 820px` on an element that is also `.wrap`, whose
`margin: 0 auto` then centres the 820 px box).
Seen: `d1366-fold.png`, `d1920-t00.png`. Measured at 1366: nav logo and every section's left
edge x = 103; hero mark, eyebrow, h1, doors x = 273. At 1920: 380 against 550. The eye reads the
nav logo and the hero logo as two unrelated left edges, and the hero as a narrower page than
the one that follows.
Fix: keep `.wrap` at full 1160 and constrain the children instead:
`.hero-content { max-width: none; }` and
`.hero-content > :not(.door-grid) { max-width: 760px; }`, `.door-grid { max-width: 1160px; }`
(four doors of 281 px instead of 196 px, which also cures F5).

**F2. The typeface is not shipped; the weights used do not exist outside a variable Inter.**
Where: line 58 `font-family: Inter, "Segoe UI", system-ui, ...`; no `@font-face`, no font link
(`document.fonts` is empty in the rendered page). Weights declared: 400, 500, 600, 650, 700,
720, 800, 850, 880 (lines 117, 165, 166, 196, 213, 260 and others).
Effect: a visitor without Inter installed gets Segoe UI (Windows), San Francisco (macOS) or the
distribution's default (Linux). By the CSS weight-matching rule a requested 800, 850 or 880
resolves upward to the 900 face where the family has one, so on Windows every button label,
eyebrow, text link (800), the nav brand and the stat numbers (850) and the h1 (880) would be
drawn in the Black cut, and 650/720 collapse to 700. On a font with no 800+ face they all
collapse to Bold and the hierarchy between 700 and 800/850 disappears. With a wider fallback the
layout moves: forcing DejaVu Sans grows the page from 12 432 to 12 798 px and re-breaks the door
text (`d1366-dejavu-fold.png`).
Fix: self-host Inter variable (one `InterVariable.woff2`, about 350 kB, or a Latin subset of
about 110 kB) with `@font-face { font-family: "Inter"; font-weight: 100 900; font-display: swap;
src: url("fonts/InterVariable.woff2") format("woff2"); }`, and reduce the weights to three:
400 (text), 600 (labels, h3, links), 750 (h1, h2, buttons, stat numbers). Same treatment for
"JetBrains Mono" (lines 188, 230, 236, 248), which is also not shipped and falls back to
Consolas or the system monospace.

**F3. The first screen has no primary action and is cut by the fold.**
Where: `.hero` line 150 (`min-height: 660px`), `.hero-content` line 163 (padding 90/96),
`.hero-mark` line 161.
Seen: `d1366-fold.png`. The hero is 821 px tall under a 65 px nav, in a 768 px viewport: the
doors end at y = 746, 22 px above the fold, and the counts line (y = 768) is exactly cut. The
only filled button on the first screen is the 38 px compact one in the nav; the four doors are
outlined boxes of equal weight, so nothing says "start here". The top 190 px of the hero are
spent on padding and a second copy of the logo that already sits 120 px above it in the nav.
Fix: `.hero { min-height: 0; }`, `.hero-content { padding: 56px 0 64px; }`, remove `.hero-mark`
from the hero (or reduce it to the F8 illustration slot), and put one filled `.button`
(46 px, "Open Choupo in the browser") plus one `.button.secondary` directly under `.hero-copy`,
`margin-top: 28px`, before the doors. Target: h1, tagline, copy, buttons and the doors' titles
all above y = 700 at 1366x768.

**F4. Seven type levels in the hero, two of them fighting.**
Where: lines 165, 166, 168, 348 and the eyebrow (65).
Seen: `d1366-fold.png`. In order: eyebrow 13 px/800 caps teal; h1 76 px/880; `.h1-sub`
25.84 px/500; `.hero-tagline` 29 px/720; `.hero-copy` 20 px/400; door titles 20 px/700 teal;
door text 14 px; counts 14 px. The sub-title (25.84 px) and the tagline (29 px) are 3 px apart in
size, 18 px apart on the page, and both span about 600 px: two competing second lines. The
h1's `line-height: 0.98` puts the sub-title 6 px under the cap height of "CHOUPO" while the
tagline sits 18 px lower: the spacing does not say which line belongs to which.
Fix: one scale and one second line. h1 64 px/750, `line-height: 1.05`; `.h1-sub` becomes the
eyebrow's neighbour or drops to 18 px/500 `#b8c5c0` with `margin-top: 8px`; tagline 28 px/600,
`margin-top: 28px`; copy 18 px, `margin-top: 12px`, `max-width: 620px` (about 65 characters).

**F5. The four doors are cramped and unequal.**
Where: `.door-grid` line 171, `.door` line 172, `.door span` line 176.
Seen: `d1366-fold.png`. Each door is 196 px wide, 158 px of text: 14 px text at about 22
characters per line, 3 lines in three doors and 5 in the third, so three cards carry 39 px of
dead space at the bottom (all are 161 px tall). No arrow or other affordance; the border is
`rgba(255,255,255,.3)` on the night background, 2.70:1, under the 3:1 minimum for a control's
boundary.
Fix: with F1 the doors are 281 px wide (about 34 characters per line, 2 lines each, equal
heights for free). `.door { padding: 20px; border-color: rgba(255,255,255,.42); }` (3.6:1),
`.door strong::after { content: " \2192"; }`, `.door span { margin-top: 8px; }`.

**F6. Nothing but text: 16 screens with no image of the product.**
Where: whole page; the only `<img>` elements are the mark in the nav (line 388), the mark in
the hero (410) and the logo in About (839).
Seen: every `d1366-t0*.png`. The right 273 px of the hero and its radial gradient are empty; the
single "visual" on the page is the monospace trace in the glass-box section, 5 400 px down.
For a tool whose claim is that you can see it work, the formatting shows no flowsheet, no plot,
no screen.
Fix (layout only): make the hero a two-column grid, `grid-template-columns: minmax(0, 1fr)
minmax(0, 1.05fr); gap: 56px; align-items: center`, text left, a real screenshot of the app
right (PNG or WebP, 1200 px wide, `border: 1px solid rgba(255,255,255,.14); border-radius: 8px;
box-shadow: 0 24px 60px rgba(0,0,0,.45)`), collapsing to one column under 900 px with the image
after the buttons. Give the Plant, Learn and Data sections one 560 px figure each on the right
of their header (`grid-template-columns: 1fr 560px`), which also uses the 400 px of empty space
beside every lede (F9).

### S2 (seen while scrolling)

**F7. "Teach" is a 1 907 px table with an empty middle column.**
Where: `.workflow` line 205 (`grid-template-columns: 130px 1fr 1.2fr`), reused for the lecturer
activities and for "Cases".
Seen: `d1366-t02.png`, `d1366-t03.png`. Columns are 130 / 441 / 529 px. The middle column holds
a one- or two-line h3 (23 to 47 px tall) beside a body of 214 to 264 px: each of the five rows
leaves a white rectangle of about 441 x 200 px. The h3 baseline (y + 28) and the body's first
baseline do not share a line box either (18 px/1.3 against 16 px/1.55, a 1 px drift).
Fix: two columns, `grid-template-columns: 300px minmax(0, 680px); gap: 48px`; put the caps label
and the h3 in the left cell (label `margin-bottom: 6px`), body right. Rows shrink to the body's
height and the section loses roughly 300 px. In "Cases", where the body is 2 lines, the same grid
gives 5 compact rows.

**F8. Section labels (eyebrows) come in four formats.**
Where: `.eyebrow` line 65; overridden by `.principle-copy p` (line 180, 17 px) and
`.dark .principle-copy p` (line 350, `#b8c5c0`) in the glass-box section, and by `.about p`
(line 252, `--muted`) in About.
Seen: `d1366-t03.png` bottom ("GLASS BOX AND VERIFICATION" at 17 px, grey), `d1366-t08.png`
("PEOPLE AND GOVERNANCE" 13 px, grey) against the 13 px teal of the other ten. Also: `.eyebrow`
and `.workflow .type` have `letter-spacing: 0` (800 and 850), while `.included.ref em` and
`.edutool-shelf` are 12 to 13 px with `.06em` (lines 271, 378). Caps set at 13 px/800 with no
tracking read as cramped: in `d1366-t00.png` the word spaces of "A COMPLETE PLANT, IN THE OPEN"
are about 3 px, so the line reads as one block.
Fix: one rule for all four classes: `font-size: 12px; font-weight: 700; letter-spacing: .08em;
text-transform: uppercase; line-height: 1.4;` and restore the colour with
`.principle-copy .eyebrow, .about .eyebrow { font-size: 12px; color: var(--teal-ink); }` and
`.dark .principle-copy .eyebrow { color: var(--teal-bright); }`.

**F9. Three right edges in one section, and lines up to about 160 characters.**
Where: h2 line 73 (no max-width, 1 160 px), `.lede` line 75 (760), `.plant-copy` line 354
(900), `.verdicts li` line 371 (1 160), `.included-note` line 263, `.release-line` line 367,
`.edutool-note` (all 1 160).
Seen: `d1366-t00.png`, `d1366-t01.png`: in the Plant section the text blocks end at x = 1 263,
863, 1 263, 1 003, 1 263. Measured line lengths: `.lede` 68 to 85 characters (good);
`.plant-copy` 95 to 105; verdict text 896 px at 15 px, about 125; `.release-line` (15 px) and
`.included-note` (14 px) full width, about 155 to 165 characters per line, more than twice the
45-to-90 range.
Fix: one measure. `h2 { max-width: 22ch; }` is too tight for these titles, so use
`h2 { max-width: 880px; text-wrap: balance; }` (stops the "gap reported." widow at 1366);
`.lede, .plant-copy, .included-note, .edutool-note, .release-line, .prompt-note
{ max-width: 720px; }`; `.verdicts { max-width: 960px; }`.

**F10. Fifteen font sizes and no spacing scale.**
Where: whole stylesheet. Sizes in use (px): 12, 13, 14, 15, 16, 17, 18, 20, 22, 25.84, 26, 29,
30, 36, 76. Headings alone: h2 36, `.sub-head` 26, `.cite-head` 22, `.learn-head` 20, h3 18,
`.edutool h3` 17. Body alone: 18, 17 (`.plant-copy`, `.principle-copy p`), 16, 15 (verdicts,
release line), 14, 13, 12. Vertical margins in use: 5, 6, 8, 10, 12, 13, 14, 16, 18, 20, 22,
24, 26, 28, 30, 34, 42, 44, 54, 64, 84.
Seen: side by side in `d1366-t01.png` (17 px paragraph above 15 px rows above 13 px captions)
and `d1366-t08.png` (15 px release lines, 14 px monospace citation, 22 px sub-heading).
Fix: sizes 13 / 15 / 17 / 20 / 26 / 36 / 64 only (caption, small, body, h3 and lede, sub-head,
h2, h1): move 12 to 13, 14 to 15 or 13, 16 to 17, 18 to 17 or 20, 22 to 26 or 20, 29 and 30 to
26 (stat numbers 32 is the one allowed extra). Spacing on an 8 px scale: 8, 16, 24, 32, 48, 64,
96; section padding 96 px; `.section-head` margin-bottom 48; `.sub-head` margin 64/24.
Declare both as custom properties in `:root` so a later rule cannot invent a sixteenth size.

**F11. Five card styles, mixed corners, three accent-bar widths.**
Where: `.door` (172: 1 px border, radius 6, gap 12); `.included`/`.edutool` (258, 283: square,
hairline grid of 1 px gaps); `.capability`/`.score` (195, 220: square, dark hairline grid);
`.resource` (240: no box, 4 px top bar); `.prompt-card`, `.citation` (246: square box with 5 px
left bar). Left bars: `.caution`, `.run-note` 3 px; `.trace`, `.policy` 4 px; `.citation` 5 px.
Radii: buttons and doors 6 px, chips 4 px, About logo 10 px, everything else 0.
Seen: square cards holding rounded buttons in `d1366-t05.png` (prompt card) and
`d1366-t08.png` (citation); rounded doors above square stat tiles in `d1366-t00.png`.
Fix: one radius token `--r: 6px` on every boxed element (`.included-grid, .edutool-grid,
.capability-grid, .scoreboard, .prompt-card, .citation, .commands, .trace, .about-logo`, with
`overflow: hidden` on the hairline grids); chips `border-radius: 999px` or 6 px; every accent
bar 3 px.

**F12. Accent colours that mean nothing, applied inconsistently.**
Where: `.resource:nth-child(2)`, `(3)` lines 241-242; `.capability .number` lines 196-199.
Seen: `d1366-t07.png`: the documentation cards have teal, yellow and coral top bars in the first
row and three teal bars in the second, because only children 2 and 3 are coloured. In
`d1366-t05.png`/`t06.png` the four capability labels are yellow, coral, teal and light blue.
Elsewhere yellow means caution (`.run-note`, `.caution`, "not closed") and coral means policy.
Fix: delete lines 241-242 (all bars teal, 2 px) and lines 197-199 (all four labels
`--teal-bright`); keep yellow for caution only.

**F13. Links have five appearances; one of them does not look like a link.**
Where: `.text-link` line 244 (teal, 800, underlined); `.included a { color: inherit;
text-decoration: none }` line 262, which strips both from the `.text-link` inside the
reference tiles; `.edutool-go` line 289 (teal, 13 px, arrow, no underline); underlined 800-weight
16 px links two lines long in Teach; nav links.
Seen: `d1366-t01.png`: "Open the case" is 13 px bold in body ink (16.66:1, same colour as the
headings) with no underline. `d1366-t02.png`: "Open the EduTool: Four ways to price a mixture
(NRTL · UNIFAC · COSMO-SAC · PC-SAFT)" is 86 characters of bold underline on two lines.
Also: teal-bright 20 to 30 px bold marks a link in the hero doors and plain non-clickable words
in the scoreboard ("Convergence", "Balances", line 223), `d1366-t04.png`.
Fix: one action-link style, `font-weight: 600; color: var(--teal-ink); text-decoration:
underline; text-decoration-thickness: 1px; text-underline-offset: 3px;` with a trailing arrow;
`.included.ref a.text-link { color: var(--teal-ink); text-decoration: underline; }`;
scoreboard titles in white (`.score strong { color: var(--white); font-size: 26px; }`).

**F14. Narrow screens lose the navigation, and 901 to 950 px breaks it.**
Where: line 307 (`.nav-links a:not(.button) { display: none; }` under 900 px), with no
replacement menu; `.nav-links` line 110 has no `white-space: nowrap`.
Seen: `m390-t00.png`, `t768-fold.png`: logo and one button only, on a page of 21 444 px (390)
or 16 170 px (768). `d920-nav.png`: between 901 and about 950 px every two-word label wraps
("A complete / plant", "Glass / box", "Run / it") and the button becomes two lines
("Open Choupo- / dev"); the link row is 59 px tall in a 64 px bar.
Fix: `.nav-links a { white-space: nowrap; }`, `.nav-links { gap: 20px; }`, move the breakpoint
to 1000 px, and under it show the links as a horizontally scrolling row below the brand:
`.nav-links { overflow-x: auto; scrollbar-width: none; }` in a second 44 px row, or a
`<details>` menu button; no JavaScript is needed for either.

**F15. Two stacked buttons where a row was intended.**
Where: line 700 (`display: flex; flex-wrap: wrap; gap: 12px` inside the 474 px column of
`.run-grid`, line 297).
Seen: `d1366-t07.png`: "Run Choupo-dev — latest" (227 px) above "Run Choupo-2608 — stable"
(243 px): 227 + 12 + 243 = 482 px, 8 px more than the column, so they wrap, with different
widths and a ragged right edge.
Fix: `.run-grid { grid-template-columns: 1fr 1fr; }` (558 px columns) or shorten the labels;
if they must stack, give both `width: 260px`.

**F16. Footer: four unequal columns, the first one broken into five lines.**
Where: `.footer-grid` line 303 (`display: flex; justify-content: space-between`).
Seen: `d1366-t08.png`: column widths 138 / 166 / 406 / 378 px. The first wraps as "Choupo-2608 ·
GPL- / 3.0-or-later · / Corresponding source / · Licence and no / warranty", with separators
orphaned at line starts and "GPL-3.0" split across lines.
Fix: `.footer-grid { display: grid; grid-template-columns: 1.2fr 1.2fr 2fr 2fr; gap: 32px; }`,
the first column as a list (`display: grid; gap: 4px`, one item per line, no "·"),
`footer { padding: 48px 0; line-height: 1.6; }`.

### S3 (seen on inspection)

**F17. White and paper bands are indistinguishable.**
Where: `--paper: #f4f5f1` against `#ffffff` (1.10:1), alternated by five inline
`style="background:var(--white)"` attributes (lines 445, 520, 583, 679, 836).
Seen: all tiles; on white sections the white stat tiles disappear into the band and only the
1.47:1 hairline (`--line` on white) draws them. Fix: `--paper: #eef1ec` (1.16:1) or keep one
light background and separate sections with a 1 px `--line` rule; replace the inline styles by
a `.section.alt` class.

**F18. Text under the contrast minimum.**
Where: `.edutool p.edutool-teaches` line 288: `--muted` at `opacity: .8`, 12 px, on white =
3.63:1 (minimum 4.5:1). Seen: `d1366-t02.png` ("Chart → Curve → Choose → Diagnose").
Fix: remove `opacity: .8` (5.58:1) and use 13 px. Everything else measured passes: body muted
5.58:1 on white and 5.10:1 on paper, teal-ink 7.97:1, hero copy 13.1:1, coral label 5.07:1.

**F19. Mobile scoreboard loses one divider.**
Where: line 222 `.score:nth-last-child(-n+2) { border-bottom: 0; }` (specificity 0,2,0) beats
the 620 px rule `.score, .score:nth-child(2n) { border-bottom: 1px ... }` for the third card.
Seen: `m390-t06.png`: lines between Convergence/Balances and Balances/Golden, none between
Golden and Provenance. Fix: in the 620 px block add
`.score:nth-last-child(-n+2) { border-bottom: 1px solid var(--line-dark); }` before the
`:last-child` rule.

**F20. Tap targets of 16 to 22 px.**
Where: every standalone text link (`.text-link`, `.edutool-go`, footer links, the
`.prompt-details summary`): 20 px tall at 390 px, footer links 16 px (20 such links on mobile,
`measure.txt`, "taps"). Fix: `.text-link, .edutool-go { display: inline-block; padding: 10px 0;
}` for standalone links (not those inside sentences); `footer a { padding: 6px 0;
display: inline-block; }`.

**F21. Code box clipped on a phone.**
Where: `.commands` line 230, 13 px monospace, no wrapping. Seen: `m390-t10.png`: the last
comment line is cut at "WebAssembly" by the box edge. Fix: `@media (max-width: 620px)
{ .commands { font-size: 12px; padding: 16px; white-space: pre-wrap; overflow-wrap: anywhere; }
}`.

**F22. A stat tile that is a link among three that are not.**
Where: Data section, fourth `.included` tile ("Catalogue", `d1366-t04.png`): same 30 px/850
ink as the numbers 656, 250 and 2,590; only a 13 px arrow in the caption marks it.
Fix: give it the action-link style of F13, or `background: var(--paper)` and teal-ink title.

**F23. About: a bordered logo box and a narrow heading column.**
Where: `.about` line 251 (`0.7fr 1.3fr`), `.about-logo` line 253. Seen: `d1366-t08.png`: the
h2 wraps in 387 px; the 240 px logo sits in a 1 px rounded frame on a white band, the only
framed image on the page and the third copy of the mark. Fix: drop the frame
(`border: 0; width: 160px`) or drop the image; `.about { grid-template-columns: 1fr 1.6fr; }`.

## 3. What is good and must be kept

- The palette: near-black `#101614`, paper, one teal in two tuned values. The split of
  `--teal-ink` and `--teal-bright` is correct and measured (7.97:1 and 8.61:1); no text pair
  except F18 falls under 4.5:1.
- The 1 160 px container with 24 px gutters (16 px under 620 px): no horizontal scroll at any
  width tested (390, 768, 901 to 1024, 1366, 1920); `scrollWidth` equals the viewport everywhere.
- The hairline stat grids (`.included-grid`: 1 px lines, number over caption). They are the
  page's strongest and most "engineering" component; make the other cards follow them.
- The monospace trace on the dark band (`.trace`): the one place the page shows the product's
  character. It deserves to be higher and bigger, not restyled.
- h2 at 36 px/1.15 and the `.lede` at 18 px on a 760 px measure (68 to 85 characters): the right
  proportions; the fixes above extend that measure to the rest.
- The sticky 64 px nav with a single filled button, and the 46 px button height.
- The phone layout of the hero and of the stat tiles (2 x 2) reads well as it is
  (`m390-t00.png`, `m390-t01.png`).
- Collapsed `<details>` for the operating systems and the prompt: they keep two long blocks out
  of the scroll.

## 4. A way back to www.choupo.org from the app

Rendered: `https://www.choupo.org/app/?workspace=methods` at 1366x768 and 390x844
(`shots/app1366-edutools.png`, `app1366-topbar.png`, `app390-edutools.png`,
`app390-topbar.png`; script `tools/app.js`). Measured: the page holds 0 links to the site. The
lockup is a `div` with `onClick={goHome}` and title "Home (welcome)" (origin/main
`gui/src/ui/TopBar.tsx:451-453`), so the only "home" a visitor finds is the app's own; the Help
menu (`gui/src/ui/MenuBar.tsx:727-770`) lists guides, prompts and topics, not the site.

Formatting defect seen on the way (desktop only): the top bar is 32 px tall and reads
"Tool: EduTools home ▾ | Help | [logo] CHOUPO®" from the left, so the lockup sits at x = 252,
after the menus, while on the phone (64 px bar, two rows) it leads at x = 12. On every site and
app the visitor knows, the mark at the far left is the way out; here it is neither first nor a
way out.

Proposal (visual placement only):

1. **Lockup first, on every width.** Order the 32 px bar as `[mark] CHOUPO® | Tool ▾ | Help`,
   lockup at x = 12, a 1 px `--mantine-color-default-border` divider 16 px tall with 12 px of
   space each side. Its click keeps going to the app's welcome screen (what it does now).
2. **One explicit text link to the site, at the right end of the same bar**, after the four
   icons and a second 1 px divider: `choupo.org ↗` (or `← choupo.org`), 13 px, weight 500,
   dimmed colour (`var(--mantine-color-dimmed)`, 4.5:1 or better on the bar), hover in the
   accent colour with underline offset 3 px; hit area 28 px tall, padding 0 8px; opens in the
   same tab (`href="https://www.choupo.org/"`). Text, not a fifth icon: the four icons already
   there are unlabelled, and a house icon would be read as the welcome screen. Under 600 px the
   bar has two rows; put the link at the right end of the second row, level with "Help" (that
   row has about 180 px free right of Help at 390 px).
3. **The same destination in Help**, as its last item below a `Menu.Divider`:
   "Choupo website (choupo.org)", with `↗` in the item's `rightSection` where F1 sits on the
   first item.
4. **EduTools home footer**: one 13 px dimmed line, 48 px under the last card group, left-aligned
   to the 1 200 px content column (x = 83 at 1366): `Choupo · www.choupo.org · User Guide ·
   Theory Guide`. A visitor who has scrolled 112 tools ends at the site, not at a blank edge.

Do not make the lockup itself point to the site: inside a case, the welcome screen is the home
students need, and two different meanings for the same mark would be worse than either.
