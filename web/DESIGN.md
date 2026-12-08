# Nottingham design spec

Version 3. Supersedes the dark glow-card build and the paper/folder build (commit 5bac55c). This is the implementation contract for the web app in `web/`.

## 1. Concept

Nottingham is a back office. Every page is a typeset form that reports chain state at one block, and the only "event" the interface ever stages is a decision being stamped on a record. The paper is a page, not a prop: one flat tone, one ink, a strict grid, and typographic hierarchy doing all the work. Nothing is aged, tilted, textured, or blended. If a detail would not survive on a Swiss annual report or a 1985 trade confirmation printed on a laser printer, it is not in this build.

Quality bar, three references:
- A Swiss annual report (Müller-Brockmann school): grid, two faces, generous margins, rules as the only ornament.
- A 1985 Bloomberg or Merrill trade confirmation: dense tabular numbers, fixed columns, labels in condensed caps, one stamp where a decision was made.
- Linear's product surfaces: nothing misaligned by a pixel, one type scale, motion only when state changes.

Explicitly removed from the current build: desk background, manila folder, floating sheet with shadow, trapezoid clip-path tabs, label sticker with red rules, sprocket holes, green-bar stripes, pink and yellow slips, graph-paper background, hatched bars, pencil displacement filter, stamp erosion filter, noise overlay, mix-blend-mode on logos, Caveat handwriting, random rotations, per-row stamps, the "N-1" suffixes in tabs, "Form N-x (rev. 12/26)" footer line, highlighter backgrounds, dotted-underline links.

## 2. Color

Exactly eight values. Define them as CSS variables and Tailwind theme colors; never introduce another hex in a component.

| Token | Hex | Use |
|---|---|---|
| `paper` | `#F4F1EA` | page background, everything sits directly on it |
| `paper-2` | `#ECE8DF` | the only secondary surface: table header row, selected list item, hover row, input focus background |
| `ink` | `#1A1916` | all primary text, rules that mean "section", active tab underline, primary button |
| `ink-2` | `#6B675E` | labels, secondary text, placeholder, disabled |
| `rule` | `#D8D3C6` | hairline rules in tables and between fields |
| `red` | `#B42318` | negative deltas, errors, "at risk", "void", the Final stamp |
| `green` | `#1F6F43` | Cleared and Final stage text, "holds" verdict, positive deltas |
| `blue` | `#2F4F9E` | links only |

Rules: no gradients, no noise, no blend modes, no `backdrop-filter`, no box shadows anywhere except the scrubber popover (`0 8px 24px rgba(26,25,22,.12)`). The page background is `paper` edge to edge; there is no floating sheet. `color-scheme: light` only.

## 3. Typography

Two faces, self-hosted from `@fontsource` packages (install `@fontsource/ibm-plex-mono` and `@fontsource/ibm-plex-sans-condensed`), loaded as four woff2 files total, `font-display: swap`, preloaded in `index.html`.

- **IBM Plex Mono** for every number, every value a clerk would have typed, body copy, and the document title. It descends from IBM's typewriter and terminal lineage, has true tabular figures, and reads as engineering rather than "retro". Weights: 400, 600.
- **IBM Plex Sans Condensed** for labels, column headings, tab names, section titles, buttons. Condensed caps are what pre-printed forms used, and staying inside one superfamily keeps x-heights and rhythm consistent. Weights: 500, 600.

Set `font-feature-settings: "tnum" 1` on `body`. Letter-spacing is applied only where the scale says so.

One type scale. No other sizes exist in the codebase.

| Name | Size / line | Face, weight | Tracking | Used for |
|---|---|---|---|---|
| `t-display` | 32 / 36 | Mono 600 | -0.01em | the one hero figure per page |
| `t-title` | 20 / 24 | Mono 600, uppercase | 0.12em | document title |
| `t-figure` | 22 / 28 | Mono 600 | 0 | figure strip values |
| `t-body` | 13 / 20 | Mono 400 | 0 | table cells, field values, body copy, inputs |
| `t-label` | 11 / 16 | Condensed 600, uppercase | 0.08em | labels, column headings, section titles, tabs, buttons |
| `t-small` | 11 / 16 | Mono 400 | 0 | sub-lines under figures, timestamps, footers |

Color pairing is fixed: `t-label` is always `ink-2` except section titles and active tabs, which are `ink`. `t-body` is `ink`; secondary cells (block numbers, counterparties, ages) are `ink-2`.

## 4. Layout

- Page max width 1280px, centred, horizontal margin 40px (32px below 1366px viewport). Content width therefore 1200px.
- 12-column grid, 24px gutters. Column = 78px at full width. Every region in section 6 is described in these columns.
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64. Nothing else.
- Section spacing: 48px between sections, 24px between a section header and its content, 16px between stacked elements inside a section.
- Table row height 36px exactly (cell padding 8px 12px, line-height 20). Header row 32px.
- The page is the paper. No sheet, no desk, no border around the content.

Header (sticky, `paper` background, 1px `rule` bottom border, no blur):

```
|  NOTTINGHAM  Stock token back office        Desk  Flight  Events  Drill  Wallet         ● Live  Head 132,678,863  Final lag 10,861     [As of: Live ▾]  |
|  ———————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————  |
```

- Height 56px. Brand: "NOTTINGHAM" in `t-label` at `ink` weight 600, then "Stock token back office" in `t-small` `ink-2`, same baseline, 12px apart. No logo mark.
- Tabs: five text tabs in `t-label`, 24px apart, vertically centred. Active tab is `ink` with a 2px `ink` underline that sits exactly on the header's bottom rule (position absolute, bottom -1px). Inactive tabs are `ink-2`, hover `ink`. No background, no border, no clip-path, no form numbers.
- Status cluster, right aligned, `t-small`: a 6px dot (`green` when connected, `red` when not) + "Live" / "Reconnecting", then "Head 132,678,863", then "Final lag 10,861". Items 16px apart. When the Stock Token API is unavailable, append "RPC fallback" in `red`.
- Scrubber: a 32px-tall button, 1px `ink` border, `t-label`, reads "As of · Live" or "As of · Block 132,000,000" (the block part in Mono 600). When pinned to a block, the border and text turn `red`. Popover: 320px wide, `paper` background, 1px `rule` border, the one allowed shadow, 24px padding, two inputs and two buttons as specified in section 5.

Footer: one line of `t-small` `ink-2`, 64px below the last section: "Robinhood Chain 4663 · Quicknode Stock Token API, Explorer API, core RPC · Read only, nothing here signs or sends."

## 5. Components

All sizes are exact. States listed are the only states.

**Document head.** Full width. Title in `t-title`. Right-aligned on the same baseline: form name in `t-label` `ink-2` (e.g. "Daily blotter · Form 1"). Below, 16px: a single row of fields, each "LABEL" (`t-label`) then 8px then value (`t-body`), fields 32px apart, wrapping allowed. Below the fields, 24px, a 1px `ink` rule. No hand notes. If the scrubber is pinned, the head shows a last field "Read at · Block n" in `red`.

**Figure strip.** Full width, a row of 4 or 5 equal cells separated by 1px `rule` vertical dividers, 1px `rule` top and bottom. Cell padding 16px 24px, first cell padding-left 0, last padding-right 0. Contents, top to bottom: label (`t-label`), 8px, value (`t-figure`, or `t-display` for the one hero cell per page), 4px, sub-line (`t-small` `ink-2`, max two lines). Values never contain logos larger than 20px. No stamps in the strip.

**Section header.** `t-label` in `ink`, numbered "1 · Transfer flow" with the number in `ink-2`. Right slot for a `t-small` note or a link. 1px `ink` rule below, 8px under the text. 24px to content.

**Table.** Full width, `border-collapse: collapse`.
- Header row: `t-label` `ink-2`, `paper-2` background, 1px `rule` bottom border, sticky inside any scrolling wrapper.
- Body rows: 36px, 1px `rule` bottom border, no zebra striping. Hover `paper-2`. Clickable rows get `cursor: pointer` and no other affordance.
- Alignment: text columns left; every numeric column right-aligned with `tnum`, a fixed `width` set on the `<col>` so columns never shift between renders (shares 120px, USD 120px, block 128px, age 72px, multiplier 112px, percent 88px). Addresses in Mono `ink-2`, shortened 6+4.
- Token cell: 20px logo box, 8px gap, symbol in Mono 600, then the company name in `t-small` `ink-2` on the same line after 8px, truncated at 160px. Single line, never stacked.
- Stage column in tables is plain text, uppercase `t-label`: Received and Posted in `ink-2`, Cleared and Final in `green`, Void in `red`. No stamps in tables.
- Row cap: 60 rows, then a full-width 36px "Show 60 more" row styled as a button-less link in `t-label`. Scrolling wrappers are not used; the page scrolls.

**Stamp.** Two sizes, flat ink, no filter, no texture. Border 2px solid currentColor, radius 3px, Condensed 600 uppercase, tracking 0.12em, `line-height: 1`.
- Row stamp: 11px text, padding 3px 6px. Rotation 0.
- Verdict stamp: 18px text, padding 8px 14px, border 3px, rotation fixed at -3deg.
Allowed exactly here: (a) the four stage slots of the transaction ticket in Flight, one row stamp each for reached stages; (b) the Drill finding verdict, verdict size, "HOLDS" in `green` or "AT RISK" in `red`. Nowhere else. Everything that was a stamp elsewhere becomes plain `t-label` text.

**Tick-box progress.** Four 12px squares, 1px `ink` border, 6px apart, filled solid `ink` when reached. Letters R P C F under them are dropped; the column header reads "R · P · C · F". Used in the departures board and wallet transfers.

**Button.** Height 32px, padding 0 16px, `t-label`, 1px `ink` border, `paper` background. Primary: `ink` background, `paper` text. Hover: primary `#2B2A26`, secondary `paper-2`. Disabled: 40% opacity. No icons, no spinners inside buttons; a working button shows "Working…" text.

**Input / select.** Height 32px, `t-body`, 1px `rule` border, `paper` background, padding 0 8px, no radius. Focus: border `ink`, background `paper-2`, no ring. Placeholder `ink-2`. Select uses the native control with `appearance: none` and a 10px `ink` chevron at right 8px.

**Inline bar.** Height 8px, `paper-2` track, `ink` fill, no border, no hatch. Used in "Last hour by token" with the symbol (Mono 600, 56px column) left and the value (`t-small`, right-aligned, 80px) right.

**Line chart.** SVG, height 160px, full width. Plot line `ink` 1.5px, no fill. Three horizontal gridlines in `rule`, no vertical lines, no background. Axis labels in `t-small` `ink-2`: max value top-left, start time bottom-left, "now" bottom-right. Peak marked by a 3px `red` dot with the value in `t-small` `red` beside it, no dashed line.

**Empty state.** `t-body` `ink-2`, left-aligned (not centred), 24px top and bottom padding: "No transfers in flight."

**Loading state.** `t-small` `ink-2` "Loading…" in the section header's right slot; content area shows a 1px `rule` placeholder box of the expected height with no shimmer.

**Links.** `blue`, no underline, underline on hover.

## 6. Pages

Each page is a column of sections on the 12-column grid. Column counts are given in brackets.

### Desk · Daily blotter · Form 1

```
Document head: DAILY BLOTTER ............................ Daily blotter · Form 1
 DATE  Mon, Dec 7 2026 07:45 PM ET   BLOCK 132,677,259   SESSION After hours   SEQUENCER ok
────────────────────────────────────────────────────────────────────────────────
Figure strip [12]
 VALUE IN FLIGHT (hero) | FINALITY LAG | SESSION | NEXT CORPORATE ACTION
────────────────────────────────────────────────────────────────────────────────
[8] 1 · Transfer flow, last 90 min        [4] 2 · Last hour by token
    line chart 160px                          up to 9 inline bars
    4 mini figures under it (label + t-figure), divided by rule
────────────────────────────────────────────────────────────────────────────────
[8] 3 · In flight now (table, 10 rows)    [4] 4 · Recent corporate actions
    Token | Shares | USD | To | Block | Age | Stage     list, 7 rows, 36px each:
                                                        logo symbol  type ..... +0.053%
                                                        date in t-small below is NOT used;
                                                        date goes right of type in ink-2
────────────────────────────────────────────────────────────────────────────────
[12] 5 · Price feeds
    four-column grid of rows, 32px: logo symbol | price (right) | age (right, ink-2) | status text
```

Cut: the "credit advice · copy" slip, the hand "peak" annotation (replaced by the chart's red dot), the mint-window tick box (becomes a sub-line "Mint window open, changes in 4d 0h"), the "prepared by" field.

### Flight · Settlement log · Form 2

```
Document head: SETTLEMENT LOG
 HEAD n   SAFE n   FINALIZED n   WINDOW 6,194 transfers over 10,838 blocks
Figure strip [12]
 IN FLIGHT (hero) | RECEIVED | POSTED | CLEARED | FINAL     (labels are plain t-label, values t-figure, sub-line USD)
[12] 1 · Transaction inquiry
    [ input, 8 cols ][ Look up ]
    ticket (only after lookup): meta line t-small, then a 4-cell strip 96px tall;
    reached stages show a row stamp centred; future stages show the estimate in t-small ink-2
    right of the ticket [4]: transfers in this tx as a plain list
[12] 2 · Departures
    right slot: token select + "n lines"
    table: Token | Shares | USD | From | To | Block | Age | Stage | R·P·C·F   (60 rows + show more)
```

Cut: the "STAMPS" legend field (move its content to a `t-small` line under section 2's header: "Received = sequenced · Posted = batch on Ethereum · Cleared = safe · Final = finalized"), sprocket wrapper, scroll-to-top on row click (keep the lookup, no scroll).

### Events · Notice of corporate action · Form 3

```
Document head: NOTICE OF CORPORATE ACTION
 ON RECORD n   SCHEDULED n   PENDING MULTIPLIERS n tokens   SOURCE Stock Token API
Figure strip [12]
 NEXT ACTION (hero: symbol + countdown) | ACTIONS ON RECORD | LATEST BATCH (up to 7 logos, 20px, 4px apart) | SOURCE (plain text)
[12] Scheduled (only when one exists): a strip-style row, 1px rule top/bottom, 24px padding:
     20px logo  SYMBOL  countdown in t-display  |  TOKEN · ACTION · MULTIPLIER a → b · LANDS date   (four fields)
[12] 1 · Actions on record
    right slot: token select
    table: Token | Type | Source | Effective | Block | Old multiplier | New multiplier | Ratio | Share impact
    Source is plain text: "Robinhood" in ink, "inferred" in ink-2
```

Cut: the yellow slip, the hand note about PAUSED feeds (becomes a `t-small` `ink-2` line under the scheduled row).

### Drill · Stress test memorandum · Form 4

```
Document head: STRESS TEST MEMORANDUM
 TO Risk desk   FROM Nottingham   RE SPCX · Forward split · ratio 2   METHOD eth_simulateV1 with state overrides
Figure strip [12]
 COLLATERAL ON MORPHO (hero) | SUBJECT | SCENARIO | LAST FINDING
[4] 1 · Set up                                 [8] 2 · Finding   (or "How to read a finding" before the first run)
    STOCK TOKEN                                     right slot: "simulated at block n · time"
    grid 5 across, each 56px tall:                  summary strip: 5 mini figures + verdict stamp in a 6th 160px cell
    20px logo, symbol t-label, borrow t-small       table: Market | Pair | LLTV | Price | Oracle | Borrowers | Liquidatable | At risk
    selected: paper-2 background + 1px ink border   Oracle column is plain text: Adjusts (green) / Frozen (ink) / Misprices (red) / Reprices (ink-2)
    SCENARIO: radio list, 12px tick squares,        expanded market: nested table with Borrower | Collateral | Debt | LTV before | LTV after | Status (text)
    selected row paper-2                            below: two columns "What was overridden" / "What the oracle read" as t-small lists
    RATIO slider (native range, accent ink)
    [ Run on live mainnet state ] primary, full width
    read-only note t-small ink-2
                                               [8] 3 · Previous findings (table, 8 rows)
```

Cut: "circle one" note and red circle (replaced by the selected state above), "tick one of each", all stamps except the verdict.

### Wallet · Statement of account · Form 5

```
Document head: STATEMENT OF ACCOUNT
 READ AT BLOCK n   BLOCK HASH 0x…   SOURCE Stock Token API
[12] 1 · Account
    ADDRESS [ input, 8 cols ] [ Open ] [ Print statement ]
Figure strip [12] (after load)
 HOLDINGS (hero) | TOP POSITIONS (up to 6 logos) | DIVIDENDS AND SPLITS | PRICED (n of m, plain)
[8] 2 · Positions                              [4] 3 · Dividends and splits
    table: Token | Shares | Raw | Multiplier |     list rows 36px: logo symbol type · date ..... +sh / usd
           Price | Value | Priced | (drill link)
    total row: 1px ink top rule, Mono 600
[12] 4 · Transfers
    table: Token | Dr/Cr | Shares | USD | Counterparty | When | Stage | R·P·C·F   (60 rows + show more)
    "Dr out" in red, "Cr in" in ink
```

Cut: the "Audit · Recomputable" stamp cell (replaced by PRICED), carbon slips, sprocket wrapper, the double-rule total.

Print statement: keep, restyle with the same two faces, `paper` background, same table rules.

## 7. Motion

Two animations only.
- `stamp-in`: the verdict stamp and ticket stamps scale from 1.3 to 1 with opacity 0 to 1, 220ms, `cubic-bezier(.2,.8,.2,1)`. Runs once on mount of a newly reached stage or a new finding.
- `fade-in`: page content opacity 0 to 1, 160ms ease-out, on route change. Applied to the page root only.
Nothing else animates. No per-row, no shimmer, no pulsing dot, no hover transitions longer than 100ms.

## 8. Logos

A fixed 20px by 20px box (`width`, `height` attributes set, `object-fit: contain`), `filter: grayscale(1)`, no blend mode, no background, no border, no radius. Sources in order: financialmodelingprep `image-stock/<TICKER>.png`, Parqet, then a 20px box with 1px `ink` border and the first two letters in `t-small` Mono 600. `loading="lazy"` on every image. One size everywhere except the Events scheduled row and Drill subject figure, which use 24px.

## 9. Performance rules

1. No SVG filters, no `backdrop-filter`, no `mix-blend-mode`, no fixed full-screen overlays, no CSS `filter` other than `grayscale(1)` on 20px images.
2. The one-second clock must not re-render tables. Provide a `useNow(intervalMs)` hook; tables and lists use a 15-second tick, and the age cell is its own memoized component that subscribes to the coarse tick. Only countdowns (session, next action, scheduled row) use the 1-second tick, each in its own small component.
3. Every table row is a `memo`'d component keyed by `txHash-logIndex`; props are primitives or stable objects.
4. Departures and wallet transfers render at most 60 rows; "Show 60 more" appends. The in-flight table on Desk renders 10.
5. Live SSE flight payloads update a store once; derived arrays (`byStage`, filtered, sorted) are memoized on the payload identity.
6. Images: explicit `width`/`height`, `loading="lazy"`, `decoding="async"`.
7. Fonts: four woff2 files via `@fontsource`, `<link rel="preload" as="font">` for all four, `font-display: swap`. No Google Fonts stylesheet request.
8. No `columns-*` CSS layout; use a grid.
9. No `position: sticky` inside scroll containers; the page scrolls, the header is the only sticky element.
10. Lighthouse performance on `/flight` with 300 rows in the store must stay above 90 on desktop; interaction to next paint under 100ms when switching the token select.

## 10. Polish checklist

A reviewer ticks all fifteen or sends it back.

1. Every text size on screen is one of the six scale sizes.
2. Only the two faces are loaded; no Google Fonts request in the network tab.
3. Every number in a table is right-aligned with tabular figures and columns do not shift when data refreshes.
4. All rules are exactly 1px (section rules `ink`, hairlines `rule`); no 2px or 3px rules anywhere except stamp borders.
5. Header is 56px, tabs are plain text with a 2px underline that touches the bottom rule.
6. No element is rotated except the verdict stamp at -3deg.
7. No shadows except the scrubber popover; no gradients, noise, blur, blend modes, or filters beyond logo grayscale.
8. Stamps appear only in the transaction ticket and the drill verdict.
9. Logos are 20px (24px in the two named places), grayscale, on no background.
10. Every section starts with a numbered `t-label` header and a 1px `ink` rule; sections are 48px apart.
11. Figure strips have equal cells, dividers, and one hero figure per page.
12. Empty and loading states are left-aligned text, never centred italics or spinners.
13. Row hover is `paper-2` only; no color flashes, no per-row animation.
14. At 1366 and 1280 wide, nothing wraps inside a figure cell or table header and no horizontal scroll appears.
15. The page feels instant: no visible re-render flicker on the one-second tick, token select switches under 100ms.
