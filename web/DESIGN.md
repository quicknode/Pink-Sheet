# Pink Sheet design spec

Version 4. Supersedes version 3 (the typeset-form build, commit a0e0a95) and renames the app from Nottingham to Pink Sheet. The approved reference is the mock at `mocks/paper.html` (screenshots `mocks/paper-fold.png`, `mocks/paper-full.png`). This document is the implementation contract for `web/`.

## 1. Concept

Pink Sheet is the markets section of a salmon financial daily, printed fresh at every block. The front page writes the state of Robinhood Chain Mainnet as news: a serif headline with the live figures in the sentence, a deck, a captioned chart, pull figures, and dense closing-price tables. The other four pages are the inside sections of the same paper. Underneath, it is a live tool: rows open, columns sort, the chart answers the cursor, numbers refresh in place, and the reader can pick any past edition by block or date.

Three references for the quality bar: the Financial Times markets pages (salmon, serif headlines, hairline columns, tables set to the point), a Swiss annual report (grid, two faces, nothing decorative), and a Bloomberg function screen (every number aligned, every state visible, nothing waits on a spinner).

Removed, compared with the current build: the "form" framing (document heads, form numbers, "Form 1"), the memo fields (To, From, Re, Method), stamps of any kind, the figure strip as the page opener, monospace type, the chain id, the name Nottingham.

Kept from the current build: every feature and data hook (see section 9), the performance architecture (contexts, coarse tick, memoized rows, row caps), the logo resolver with its ink-coverage check.

## 2. Name and copy

- Product name: **Pink Sheet**. Used in the `<title>` ("Pink Sheet"), the footer, the README, the print statement, and anywhere the app refers to itself. Never "The Pink Sheet" in running text.
- Masthead: **The Pink Sheet**, the only place the article appears. Subtitle under it: "Stock token back office · Robinhood Chain Mainnet".
- The chain is always "Robinhood Chain Mainnet". The chain id is never shown anywhere, including the README and the status route copy.
- Footer, one line: "Robinhood Chain Mainnet · Powered by Quicknode: Stock Token API, Explorer API, core RPC · Read only, nothing here signs or sends."
- Tabs: Desk, Flight, Events, Drill, Wallet. Section titles on the pages: Front page (Desk), Settlement (Flight), Corporate actions (Events), Stress test (Drill), Statement of account (Wallet).
- Sentence case for every label, header, and value. Uppercase is produced only by the `t-label` style. No "…" placeholders: loading text is "Loading…" in the slot the value will fill; a value with no data is an en dash.

## 3. Color

Seven values, defined as CSS variables and Tailwind theme colors. No other hex appears in a component; the print statement is the one exception because it is a standalone document.

| Token | Hex | Use |
|---|---|---|
| `paper` | `#FFF1E5` | page background, edge to edge |
| `paper-2` | `#F9E4D2` | the only secondary surface: row hover, expanded ticket band, selected picker cell, sorted header cell, crosshair label, input focus |
| `ink` | `#1F1A17` | headlines, figures, body text, section rules, the primary button |
| `ink-2` | `#6B5F57` | decks, labels, captions, company names, secondary cells |
| `rule` | `#E8D2C1` | hairline rules: table rows, column rules, strip dividers |
| `accent` | `#0D5C63` | links, positive deltas, the live dot, the chart peak and crosshair dot, the Cleared and Final stage words, the ink-flash underline |
| `red` | `#A3271D` | negative deltas, "At risk", Void, errors, the pinned edition in the dateline |

No gradients, no texture, no noise, no blend modes, no filters, no backdrop blur. One shadow, on the edition popover only: `0 8px 24px rgba(31,26,23,.14)`. `color-scheme: light`.

## 4. Typography

Two families, self-hosted from `@fontsource-variable`, three woff2 files total, preloaded in `index.html`, `font-display: swap`. No Google Fonts request.

- **Newsreader** (`@fontsource-variable/newsreader`, the file with the `opsz` and `wght` axes, plus the italic file): masthead, headlines, decks, pull figures, captions. A text serif with optical sizes so the 60px masthead and the 17px deck come from one family and still look cut for their size. Weights used: 400, 500, 600 (variable).
- **Source Sans 3** (`@fontsource-variable/source-sans-3`, one file): tables, labels, nav, buttons, inputs, body. Humanist, narrow enough for dense tables, with true tabular figures.

`font-variant-numeric: tabular-nums` on `body`. Font variation settings for Newsreader are set per style below; never leave `opsz` to auto.

One type scale. Seven sizes. Nothing else exists in the codebase; a reviewer measures every text node against this table.

| Name | Size / line | Family, weight | Settings | Used for |
|---|---|---|---|---|
| `t-masthead` | 60 / 60 | Newsreader 500 | `opsz 72`, tracking -0.01em | the masthead only |
| `t-headline` | 36 / 40 | Newsreader 500 | `opsz 48`, tracking -0.012em | one lead headline per page; also the Drill verdict |
| `t-display` | 44 / 48 | Newsreader 500 | `opsz 72`, tracking -0.01em | the one hero figure per page (Key figures top cell, countdown) |
| `t-figure` | 26 / 32 | Newsreader 500 | `opsz 36` | key figures, pull figures, notice headings |
| `t-deck` | 17 / 26 | Newsreader 400 | `opsz 18` | deck under the headline, brief headlines at weight 600, captions in italic at 13 / 20 (`t-caption`, same family, italic, `opsz 14`; counted as the body size) |
| `t-body` | 13 / 20 | Source Sans 400 | tabular | table cells, inputs, notes, footer, the italic serif caption above shares this size |
| `t-label` | 11 / 16 | Source Sans 600 | uppercase, tracking 0.12em | kickers, column headers, section headers, nav, buttons, stage words |
| `t-small` | 11 / 16 | Source Sans 400 | tabular | ages, timestamps under values, company names, sub-lines (same size as `t-label`, different case and weight; not a new size) |

Color pairing is fixed: headlines and figures `ink`; decks, captions, labels, company names `ink-2`; a figure inside a deck sentence is `ink` at weight 500.

## 5. Layout

- Page max width 1320px, centred, horizontal padding 32px. Content width 1256px.
- 12-column grid, 28px gutters. Column rules: every grid cell that follows another gets a 1px `rule` line 14px to its left (the mock's `.col+.col:before`). Column rules run the full height of the row.
- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48. Section rows are 48px apart. A section header is 12px above its content. Stacked elements inside a section are 16px apart.
- Table row height 32px (cell padding 6px 0, first cell no left padding, last cell no right padding). Dense price tables (feeds board) 28px. Header row 24px, no background; 1px `ink` rule under it.
- The page is the paper. No cards, no boxes with backgrounds except the two bordered boxes named in section 6 (the inquiry box and the notice box).

**Page chrome, identical on all five pages:**

```
 topline (sticky, 40px, 1px ink rule below)
 Robinhood Chain Mainnet · Block 132,731,296 · Monday 7 December 2026 · 9:21 PM ET        ● Live · Head 132,731,296 · Final lag 9,566
 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
                                              The Pink Sheet                                   (t-masthead, centred, 22px above, 10px below)
                              ──── STOCK TOKEN BACK OFFICE · ROBINHOOD CHAIN MAINNET ────     (t-label, two 120px rules either side)
 ═══════════════════════════════════════════════════════════════════════════════════════════  (1px ink rule, 4px gap, 1px ink rule)
                       DESK        FLIGHT        EVENTS        DRILL        WALLET            (nav, t-label, 44px apart, 14px/11px padding)
 ───────────────────────────────────────────────────────────────────────────────────────────  (1px rule)
```

- Topline: `t-body` `ink-2`, block number in `ink` weight 600. The block and the date are one clickable span: `cursor: pointer`, 1px dotted `ink-2` underline on hover, `title="Choose an edition"`. This is the edition control (section 7). Right side: a 6px `accent` dot (`red` when disconnected) + "Live" / "Reconnecting", "Head n", "Final lag n", 16px apart. When the Stock Token API is unavailable append "RPC fallback" in `red`. The topline is the only element on the one-second head context.
- Masthead and nav scroll with the page; only the topline is sticky. Active tab is `ink` with a 2px `ink` underline; inactive `ink-2`, hover `ink`. No form numbers.
- Footer: 36px below the last row, 1px `ink` rule, 8px, the footer line in `t-small` `ink-2` left, and "Every figure is chain state at block n" right (block = the edition block when pinned, else the head).

## 6. Components

Exact sizes. Listed states are the only states.

**Lead story.** Kicker (`t-label` `accent`), 8px, headline (`t-headline`, max 62ch), 12px, deck (`t-deck` `ink-2`, max 62ch, figures inside in `ink` 500), 22px to the next element. Headline and deck are template sentences filled with live data; templates are given per page in section 8. While loading, the headline reads "Loading the latest edition" and the deck is empty; the headline swaps in place (ink-flash does not fire on first fill).

**Section header.** `t-label` `ink`, 2px `ink` rule above, 3px padding-top, 12px below. Right slot: `t-body` `ink-2` note, a link, a select, or sort state. Sections inside a sidebar column use a 1px rule instead of 2px (the mock's `.sec-wrap`).

**Key figures sidebar.** A column of cells separated by 1px `rule`, each 11px top and 12px bottom padding: label (`t-label` `ink-2`), 4px, value (`t-figure`; the first cell `t-display`), 3px, note (`t-small` `ink-2`, right-aligned, max two lines). A unit after a value ("blocks") is `t-body` `ink-2`, 6px after.

**Pull figures.** A row of 4 cells, 1px `rule` top and bottom, 1px `rule` dividers, 10px padding, first cell no left padding: label (`t-label`), 2px, value (`t-figure`), with an optional delta in `t-small` `accent` or `red` 4px after.

**Table.** `border-collapse: collapse`, `table-layout: fixed`, a `<colgroup>` on every table. Header cells `t-label` `ink-2`, left for text, right for numbers, 5px bottom padding, 1px `ink` rule. Body cells `t-body`, numbers right-aligned, secondary cells `ink-2`. Row hover `paper-2`. Clickable rows get `cursor: pointer`. Columns never clip their own regular content; widths come from one shared `W` map (symbol 168 with name, shares 104, usd 104, address 128, block 112, age 64, stage 88, ticks 88, type 160, when 176, multiplier 104, pct 96, count 88, time 88); audit every table at 1280 and 1440. Row cap 60 then a 32px "Show 60 more" row in `t-label` `ink`, hover `paper-2`. No scroll containers; the page scrolls.

**Sortable header.** Any header cell marked sortable: click cycles descending, ascending, default. The sorted cell is `ink` and carries a 7px solid triangle (▾ or ▴, drawn with CSS borders, `ink`) 4px after the text; the header background becomes `paper-2` for the sorted column only. Sort is client-side and memoized on (rows, key, dir). Sortable columns: Departures (shares, USD, block, age, stage), Positions (shares, value), Price feeds (symbol, last, age), Notices (effective, share impact), Last hour by token (transfers, value). Nothing else sorts.

**Token cell.** 16px logo, 6px, symbol (`t-body` 700, tracking 0.02em), 6px, company name (`t-small` `ink-2`, truncated to the column). One line.

**Logo.** `TokenMark` as today: a 16px by 16px box with explicit `width`/`height`, `object-fit: contain`, `decoding="async"`, lazy except the first 12 rows of a table and every logo outside a table. Full colour, no filter: on salmon, grayscale marks go muddy and read as smudges; a small full-colour mark reads as a listing logo in a newspaper's financial pages. Sources in order: financialmodelingprep `image-stock/<TICKER>.png`, Parqet, then the fallback box: 16px, 1px `ink` border, first two letters in `t-small` 600. The module-level resolver and the ink-coverage check (under 6% coverage falls back) stay. 20px in exactly three places: the Drill token picker, the notice box on Events, the Subject key figure on Drill. Never in the masthead, headlines, decks, briefs, or captions.

**Bordered box.** 1px `ink` border, 16px padding, `paper` background, no radius. Two uses only: the inquiry box (Flight, Wallet) and the notice box (Events). Inside, a `t-label` title with a 1px `rule` under it, 12px, then content.

**Input.** Height 32px, `t-body`, 1px `rule` border, `paper` background, padding 0 8px, no radius. Focus: `ink` border, `paper-2` background, no ring. Placeholder `ink-2`. Inside a bordered box the input has no border of its own: a 1px `ink` bottom rule only (classified-ad style). Select: native with `appearance: none`, a 10px `ink` chevron at right 8px, same height.

**Button.** Height 32px, padding 0 16px, `t-label`, 1px `ink` border, `paper` background, hover `paper-2`. Primary: `ink` background, `paper` text, hover `#2B2522` (defined as the token `ink-hover`, allowed as the eighth color). Disabled 40% opacity. A working button reads "Working…". The Run button on Drill is the only primary button that is full width.

**Stage word.** `t-label`: Received and Posted `ink-2`, Cleared and Final `accent`, Void `red`. Used in every stage column. There are no stamps in this build.

**Tick-box progress.** Four 10px squares, 1px `ink` border, 5px apart, filled `ink` when reached. Header "R · P · C · F".

**Inline bar.** 7px tall, `ink`, inline-block, width proportional to the column maximum, in a 72px cell. Used in Last hour by token.

**Line chart.** SVG, 230px tall in the lead story, full column width. Ink line 1.3px, no fill, two `rule` gridlines at one third and two thirds, a 1px `ink` baseline, x labels at start, one third, two thirds, "now" in `t-small` `ink-2`, y labels right-aligned above the gridlines. Peak: 3.5px `accent` dot, value in the right-hand label column. Caption below in `t-caption`: "Dollar value of stock token transfers per minute, Eastern time. Peak of $789.4k at 9:09 PM. Source: Quicknode Stock Token API and core RPC."

**Crosshair.** Pointer over the chart: a 1px `ink-2` vertical line at the nearest minute, a 4px `accent` dot on the line, and a label (`paper-2` background, 1px `rule` border, 4px 8px padding, `t-small`, `ink`) 12px above the dot reading "8:22 PM · $394.7k · 51 transfers", flipped to the left of the line when within 160px of the right edge. The overlay is one absolutely positioned div over the SVG; the nearest index is derived from `clientX`; state lives inside the chart component and nothing else re-renders. Touch: tap behaves as hover; leaving clears.

**Live number (ink-flash).** Any value that can change while the page is open (key figures, pull figures, topline block, stage counts, table cells that are already on screen) renders through a `LiveValue` component. When its formatted text changes after first paint, it plays `ink-flash`: a 2px `accent` underline (`box-shadow: inset 0 -2px 0 var(--color-accent)`) that fades to transparent over 600ms, ease-out, once. New rows entering a table do not flash. The topline block number flashes on every head.

**Countdown.** `t-display` or inline in a headline, on the one-second clock, in its own component so only that text re-renders. Formats as "3h 12m 08s" above an hour, "12m 08s" under, "now" at zero.

**Briefs.** A list of items 9px top and 10px bottom padding, 1px `rule` between: heading in `t-deck` 600 at 16px (the brief size is the deck style at weight 600; it is the one place `t-deck` is used at 16 / 20, treat as the same scale step) with the delta coloured `accent` or `red`, and a `t-small` `ink-2` line under it.

**Empty state.** `t-body` `ink-2`, left-aligned, 24px padding top and bottom: "No transfers in flight."

**Loading state.** "Loading…" in the section header's right slot; the content area is a `rule`-bordered box of the expected height, no shimmer. The lead headline uses the loading sentence from the lead-story component.

**Edition popover.** 280px wide, `paper` background, 1px `rule` border, the one shadow, 24px padding, positioned under the dateline span. Contents: `t-label` "Choose an edition", 8px, input "Block number", 12px, `t-label` "Or a date and time, Eastern", 8px, `datetime-local` input, 16px, buttons "Open edition" (primary) and "Back to live". Escape and click-outside close it. Enter in either field applies.

## 7. The edition control

The "As of" feature is the newspaper's edition. There is no separate button.

- Live: the dateline reads "Robinhood Chain Mainnet · Block 132,731,296 · Monday 7 December 2026 · 9:21 PM ET". Block and date come from the head context and refresh every second; the block number flashes.
- Pinned: the dateline reads "Edition: block 132,000,000 · Tuesday 2 December 2026 · 4:10 PM ET" in `red` (weight 600 on the block), followed by " · Back to live" as an `accent` link. The topline's right side still shows the live head and lag.
- Picking: clicking the block or date opens the popover. A block number applies directly. A date is converted with `/api/block-at?t=`. After pinning, the dateline needs that block's timestamp: use `GET /api/block/:number` returning `{ number, hash, timestamp }` (add it to the server with `eth_getBlockByNumber` if it does not exist; cache by number).
- Pages that honour the edition (Desk, Wallet: the API takes `?block=`): every fetch passes the block, the lead story is written in the past tense ("sat", "trailed"), and the footer reads "Every figure is chain state at block n" with the edition block.
- Pages that cannot (Flight, Events, Drill: `/flight`, `/actions`, `/drill/*` take no block): directly under the page's first section header, one line in `t-caption` (italic serif) `ink-2`: "Live only. The edition setting does not apply to this page." Nothing else on those pages changes; they keep showing live data.
- The pinned state lives in the existing `ScrubContext`; the URL gets `?edition=<block>` so an edition can be shared, and the app reads it on load.

## 8. Pages

Twelve-column grid, `[n]` is the column span. Templates are exact; `{}` are live values formatted with the existing helpers (`usd` compact for millions, `num` for counts, `ago` for durations).

### Desk, the front page

```
[7] IN FLIGHT (kicker)                              [2] KEY FIGURES            [3] LAST HOUR BY TOKEN        $11.7m
    {usd} of stock tokens sits between                  Value in flight            Symbol | Share | Transfers▾ | Value▾
    the sequencer and Ethereum        (t-headline)      $4.5m (t-display)         16px logo SYM  bar  403  $5.7m
    deck: "{n} transfers have been sequenced but        note                       … up to 11 rows, sortable
    are not yet final. The finalized tag trails the     Finality lag
    head by {lag} blocks, about {min} minutes of        9,566 blocks
    chain. {SYM} led the last hour with {usd} of the    About 16 minutes behind the finalized tag · sequencer {word}
    {usd} that moved; the heaviest minute carried       Session
    {usd}."                                             Overnight
    TRANSFER FLOW, LAST 90 MINUTES      Last hour $x    Next change in 6h 38m · mint window open, changes in 3d 23h
    chart 230px with crosshair                          Next corporate action
    caption (t-caption)                                 NVDA in 3h 12m  (t-figure; or "None scheduled" in ink-2)
    pull figures: Transfers / 15 min +72% | Peak        {label} · ratio {r} · {date}   (or "Latest 50 actions on record")
    minute | Tokens traded | Average transfer
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[8] IN FLIGHT NOW   Most recent transfers past the sequencer · Settlement log →   [4] CORPORATE ACTIONS   All notices →
    Token | Shares▾ | USD▾ | To | Block▾ | Age▾ | Stage▾   (10 rows, sortable)        briefs, 7 items:
    16px logo SYM Company · figures · 0x8366…0951 (link) · Received                 "GOOGL reinvests a dividend, +0.053%"
                                                                                     "Dec 6, 8:15 PM ET · block n · multiplier a → b · inferred"
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[12] PRICE FEEDS   35 live · 0 closed · Chainlink answers in USD, age since last update
     five tables of 7 to 8 rows, 28px: 16px logo SYM | Last▾ | Age▾ | Status      Status: Live ink-2, Closed ink-2, Stale/Paused red, No feed ink-2
```

Headline fallbacks: no flight data, "Waiting for the first transfers of this edition". Deck omits any clause whose figure is missing. "Tokens traded" is the count of symbols in the last hour. Cut: the document head, the figure strip, the "Sequencer" field (now a clause in the Finality lag note).

### Flight, Settlement

```
[8] SETTLEMENT (kicker)                                            [4] bordered box: LOOK UP A TRANSACTION
    {n} transfers await finality on Ethereum,                          "Any Robinhood Chain Mainnet transaction hash"
    worth {usd}                                 (t-headline)           [ 0x…  ________________ ] [ Look up ]
    deck: "The head is at block {head}; the safe tag trails           error line in red under the field
    by {n} blocks and the finalized tag by {n}. {received}             (ticket renders full width under the lead row)
    transfers have been received, {posted} posted to
    Ethereum, {cleared} cleared and {final} are final."
    pull figures: Received | Posted | Cleared | Final  (count, and USD in t-small under each)
    stage words in the labels use the stage colours
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[12] ticket (only after a lookup; same component as the inline ticket below)
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[12] DEPARTURES   [All tokens ▾]  289 lines
     t-small ink-2: "Received = sequenced · Posted = batch on Ethereum · Cleared = safe · Final = finalized. Click a line to open its ticket."
     Token | Shares▾ | USD▾ | From | To | Block▾ | Age▾ | Stage▾ | R · P · C · F     (60 rows + Show 60 more)
     ▸ clicked row: the row stays, and a full-width ticket band opens directly under it (paper-2, 24px padding, 1px rule below):
       [8] Tx 0x…  Block n  Batch #n  n L1 confirmations  L1 batch tx ↗  Explorer ↗
           four cells, 1px rule dividers, 80px tall: each has the number (t-label), the stage word (t-figure for reached, t-body ink-2 for pending),
           and under it either the time reached (t-small) or the estimate ("about 8m 41s", "about 40 s after inclusion", "6 to 13 min", "13 to 19 min")
           reached cells get a 10px filled tick before the word; pending cells an empty tick
           warnings line t-small ink-2
       [4] STOCK TOKEN TRANSFERS IN THIS TX: list rows 32px: logo SYM · shares · USD · to (link); "Included {date}" under
     one ticket open at a time; clicking the open row closes it; the URL carries ?tx=; no scrolling on click
```

Cut: the document head and its Head / Safe / Finalized fields (now in the deck), the figure strip, the scroll-to-inquiry behaviour.

### Events, Corporate actions

```
[8] CORPORATE ACTIONS (kicker)                                     [4] KEY FIGURES (sidebar cells)
    with a scheduled action:                                           Next action      NVDA · 3h 12m 08s (t-display countdown) or "None scheduled"
    "{SYM} {verb phrase} in {countdown}"      (t-headline, ticking)    Actions on record  103 · "96 dividend reinvested · 5 forward split · 2 multiplier change"
       verb phrases: splits {a} for {b} / reverse splits {a} for {b}   Latest batch     BMNR, GOOGL, UNH +4 (logos 16px, 4px apart, before the symbols)
       / reinvests a dividend of {impact} / changes its multiplier     Pending multipliers  0 tokens
    without one:                                                       Source           Stock Token API · "every action, with the block and tx it landed in"
    "No corporate action is scheduled; {n} are on record"
    deck: "The last batch landed {date}: {n} dividends across {syms}. Robinhood schedules the multiplier change onchain ahead of time; it appears here the moment it does."
    bordered NOTICE box (only with a scheduled action), full column: title NOTICE OF {ACTION}; 20px logo SYM (t-figure);
      fields in four columns (Token, Action, Multiplier a → b, Lands); note in t-caption: "Feeds for this token should read paused around the flip. Every holder's share count changes in one block; raw balances do not move."
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[12] NOTICES   [All tokens ▾]
     Token | Type | Source | Effective▾ | Block | Old multiplier | New multiplier | Ratio | Share impact▾   (all rows, sortable where marked)
     Source: "Robinhood" ink, "Inferred" ink-2. Block links to the explorer. Negative impact red.
```

Cut: the document head fields, the figure strip. The scheduled-row strip becomes the notice box.

### Drill, Stress test

```
[4] STRESS TEST (kicker)                                [8] FINDING (section header; right: "Simulated at block n · date")
    bordered? no: a plain form column                       before the first run: headline "Pick a token and a scenario, then run"
    STOCK TOKEN (t-label)                                     deck: the three-paragraph explanation, as three deck paragraphs (max 62ch)
    logo grid 5 across, cells 64px tall: 20px logo,         after a run:
      SYM (t-label ink), borrow (t-small ink-2);             "Holds" or "At risk"   (t-headline; At risk in red)
      selected cell paper-2 with 1px ink border;             deck: "A {scenario} of {SYM} at ratio {r} leaves {n} of {m} borrowers above water across {k} markets.
      20 shown, "Show all 55" / "Show fewer" rows                   {u} oracle(s) misprice by the ratio, {h} freeze, {a} adjust. {usd} of debt is newly liquidatable."
    SCENARIO (t-label)                                        pull figures: Markets | Misprice | Frozen | Borrowers | Liquidatable   (red when > 0 where it matters)
      radio rows 40px: 12px circle (filled ink when on),      Market | Pair | LLTV | Price | Oracle | Borrowers | Liquidatable | At risk
      name (t-body 600), description (t-small ink-2),           Oracle: Adjusts accent, Frozen ink, Misprices red, Reprices ink-2
      selected row paper-2                                      click a row: expands a paper-2 band with the borrowers table (Borrower | Collateral | Debt | LTV before | LTV after | Status)
    RATIO 2 (t-label with the value)                            Status: "Liquidated by scenario" red, "Already liquidatable" ink-2, "Safe" accent
      native range, accent-color ink                          two columns of t-small: What was overridden / What the oracle read under the scenario
    [ Run on live mainnet state ]  (primary, full width)      caption t-caption: "Method: eth_simulateV1 with state overrides; every market's oracle and positions are re-read inside the simulated block. Nothing is signed or sent."
    t-small ink-2 read-only note                        [8] PREVIOUS FINDINGS
    error line red                                           When | Token | Scenario | Markets | Borrowers | Liquidatable | At risk | Block  (8 rows)
```

Key figures for this page sit above the two columns as a pull-figure row: Collateral on Morpho (hero, with "borrowed against 55 tokens in 227 markets · index still backfilling" when applicable) | Subject (20px logo + SYM, "$548k borrowed across 10 markets") | Scenario | Last finding. Cut: To, From, Re, Method fields (Method is now the caption), the verdict stamp.

### Wallet, Statement of account

```
[12] bordered box: STATEMENT OF ACCOUNT · "Any address on Robinhood Chain Mainnet"
     [ 0x… _______________________________________ ] [ Open ] [ Print statement ]      error line red
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
after load:
[8] STATEMENT (kicker)                                           [4] KEY FIGURES
    "This account holds {usd} in {n} stock tokens"  (t-headline)     Holdings {usd} (t-display) · "{n} stock tokens · block n"
    deck: "Read at block {n}{, hash 0x…}. {priced} of {n}            Top positions  six 16px logos, 4px apart · symbols in the note
    positions carry a Chainlink answer at that block. {k}            Dividends and splits  {n} · "worth about {usd} when they landed"
    dividends and splits have landed on these tokens, worth          Priced  {priced} of {n} · note
    about {usd} when they did."                                      Source  Stock Token API / Multicall
    POSITIONS   raw × multiplier = shares
    Token | Shares▾ | Raw | Multiplier | Price | Value▾ | Price age | (Drill link)
    total row: 1px ink rule above, 600 weight
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[4] DIVIDENDS AND SPLITS (list rows 32px: logo SYM · type · date · +shares · usd)     [8] TRANSFERS   Explorer API, full history
                                                                                          Token | Dr / Cr | Shares | USD | Counterparty | When | Stage | R · P · C · F  (60 + Show 60 more)
                                                                                          "Dr out" red, "Cr in" ink
```

Before load the page shows only the inquiry box and, below it, a `t-caption` line: "Enter an address to print its statement at the current edition." Print statement: keep the window-print flow, restyled: salmon page, Newsreader title "Statement of account", Source Sans table, the same seven colors as literals, the footer sentence about recomputing from the block number. Cut: the document head fields (block, hash, source are now in the deck and sidebar), the figure strip.

## 9. Feature inventory (nothing dropped)

Desk: value in flight, finality lag, session with next change and mint window, next corporate action with countdown, 90-minute flow chart, last hour by token, in-flight table with wallet links, recent corporate actions, price feeds with status. Flight: head/safe/finalized, stage counts and USD, transaction lookup with finality stages, estimates, batch number, L1 confirmations, L1 batch tx and explorer links, transfers in the tx, departures board with token filter and progress ticks. Events: next action countdown, on-record counts by type, latest batch, pending multipliers, source, scheduled-action detail with the paused-feed note, full notices table with token filter and explorer links. Drill: collateral totals, token picker with borrow per token, five scenarios with parameter, run, verdict, summary, per-market results with oracle behaviour, borrower expansion, overrides and oracle reads, history. Wallet: address lookup, holdings total, top positions, dividends and splits with per-event gains, priced count, positions table with drill links and total, transfers with direction and stage, print statement. Global: live status, head and lag, edition by block or date, pages that honour or decline the edition.

## 10. Motion

Two animations.
- `ink-flash`: 600ms, ease-out, once, on a `LiveValue` whose text changed after first paint. Also used by the topline block number.
- `fade-in`: page root opacity 0 to 1, 160ms ease-out, on route change.
The crosshair, the inline ticket, sorting, and the popover appear instantly, no transition. Hover transitions are 80ms on background only. Nothing else moves. Countdowns update text; that is not an animation.

## 11. Performance rules

1. No SVG filters, no `backdrop-filter`, no `mix-blend-mode`, no CSS `filter`, no fixed overlays.
2. The one-second clock reaches the topline, `Countdown` components, and nothing else. Tables, lists, briefs, and age cells use the 15-second coarse tick through `useNow(15000)`; `Age` stays a memoized cell.
3. Head, coarse head, flight, and scrub contexts stay split as they are; the lead story subscribes to the coarse head.
4. Every table row, brief, list row, and picker cell is a `memo`'d component with primitive props; the Flight row keeps its comparator.
5. Departures and transfers cap at 60 with "Show 60 more"; Desk in-flight renders 10; notices render all rows (they are static per fetch) but the row component is memoized.
6. Sorting and filtering are `useMemo`'d on (rows, key, dir, filter). The crosshair keeps its state inside the chart; moving the pointer re-renders only the overlay.
7. `LiveValue` compares formatted strings; it never forces a parent re-render.
8. Images: explicit `width`/`height`, `decoding="async"`, `loading="lazy"` except the first 12 rows and non-table logos.
9. Fonts: three woff2 files, preloaded, `font-display: swap`, no external stylesheet.
10. Polling as today: Desk every 15s, Flight only while the stream is disconnected, Events every 60s, protocols every 120s. The inline ticket fetches `/tx/:hash` once per open.
11. No `position: sticky` except the topline. No scroll containers.
12. Lighthouse performance on the production build of `/flight` stays at 95 or above; idle main-thread work over 10 seconds under 300ms on `/flight` and under 400ms on `/`.

## 12. Polish checklist

A reviewer ticks all fifteen or sends it back.

1. Every text node measures as one of the seven scale sizes with the specified family and weight.
2. Only Newsreader and Source Sans 3 load, three files, no Google Fonts request.
3. The masthead reads "The Pink Sheet"; the name is "Pink Sheet" everywhere else; "Nottingham" and the chain id appear nowhere, including the title, README, and footer.
4. Each page opens with a kicker, a serif headline written as a sentence with live figures, and a deck; no document heads or form numbers remain.
5. Every table has a colgroup from the shared width map; numbers right-aligned with tabular figures; no cell clips its regular content at 1280 or 1440.
6. Sortable headers show the triangle and `paper-2` only on the sorted column; sorting a 300-row board does not visibly lag.
7. Clicking a Departures row opens the ticket directly beneath it, without scrolling; one ticket at a time; the URL updates.
8. The chart crosshair follows the pointer with the minute, value, and count label, and flips near the right edge.
9. Changed figures play exactly one 600ms accent underline; nothing flashes on first paint; new rows do not flash.
10. The dateline is the edition control: clicking the block or date opens the popover; a pinned edition shows in red with "Back to live"; Flight, Events, and Drill show the italic "Live only" line; Desk and Wallet re-read at the block.
11. Logos are 16px full colour (20px in the three named places), never in prose, with the lettered fallback for faint marks.
12. Rules are 1px `rule` or `ink`, section rules 2px `ink`, column rules present between grid columns; no shadows except the popover; no gradients, textures, blends, filters, or rotations.
13. Stage words use only the four colour rules; there are no stamps.
14. At 1280 and 1440 nothing wraps inside a key figure, pull figure, or table header, and no horizontal scroll appears.
15. Idle main-thread work and Lighthouse meet section 11; the one-second tick re-renders only the topline and countdowns.

## 13. Tear sheets and Listings (version 4.1 addendum)

Two additions. Everything above still holds; this section only adds. A reader must be able to click any ticker in the paper and land on that company's page, and there must be an index of every listed token. The additions reuse `Lead`, `Sec`, `KeyFigures`, `PullFigures`, `LiveValue`, `TokenCell`, `TokenMark`, `Cols`/`W`, `Th`/`useSort`, `LineChart`, `Age`, `Brief`, the inline ticket from Flight, `LiveOnly`, `Unavailable`, and the edition control. No new primitive is introduced except the `TickerLink` and the Listings row.

### 13.1 Every ticker is a link

A ticker is a destination, never a filter. Clicking a symbol goes to `/token/:symbol`. The select boxes on Flight and Events stay as the filters; nothing else changes meaning.

- **`TickerLink`** (new, in `components/TokenMark.tsx`): a `react-router` `Link` to `/token/{SYMBOL}` carrying the current `?edition=` search (the same `search` the nav tabs carry), rendered as the symbol text in `t-body` 700, tracking 0.02em, `ink`, no underline; hover `accent`, no underline change; `focus-visible` 1px `ink` outline, offset 2px. It wraps the symbol text only, never the logo or the company name, so the click target is the word.
- **`TokenCell`** renders its symbol through `TickerLink`. That alone covers: In flight now (Desk), Price feeds (Desk, both `FeedRow` and the dense tables), Departures (Flight), Notices (Events), Positions and Transfers (Wallet), and Last hour by token (Desk, the `TokenCell` without a name).
- **Briefs** (Desk, Corporate actions): the heading already links to `/events?s=SYM`. Keep that on the verb phrase; the leading symbol becomes a `TickerLink`. Two links in one heading, the symbol `ink`, the rest `ink` with the existing `hover:no-underline`.
- **Stock token transfers in this tx** (the ticket, Flight): the symbol after the 16px mark becomes a `TickerLink`. The `to` address keeps its Wallet link.
- **Wallet, Top positions** key figure: each logo+symbol pair's symbol becomes a `TickerLink`.
- **Events, Latest batch** key figure and the **notice box** symbol (`t-figure`): `TickerLink` with the figure's own size (the link inherits; `TickerLink` sets weight and tracking only when it is inside a table cell, so add a `plain` prop that renders the link with no typographic overrides).
- **Drill, Subject** key figure: the symbol is a `TickerLink plain`.
- **Drill, token picker tiles**: clicking the tile still selects the token (unchanged). Each tile gets a third line under the borrow figure: "Tear sheet" in `t-small` `accent`, which is the `TickerLink` with `plain` and the text "Tear sheet"; it stops propagation so it does not select. Tile height grows from 64px to 76px (20px mark, 2px, `t-label` symbol, 1px, `t-small` borrow, 1px, `t-small` link). Only the selected tile and tiles under the pointer show the line (opacity 0 otherwise, 80ms); keyboard focus on the link also shows it.
- **Drill, Previous findings** and **Finding** table: the symbol in the Token column is a `TickerLink`. The finding deck's `{SYM}` figure is a `TickerLink plain` in `ink` 500.
- **Nowhere else**: not in the masthead, headlines (except the Drill deck figure above), decks on Desk and Flight, captions, or the footer. A ticker inside a headline sentence stays plain text; the reader has the tables for the link.

### 13.2 Tear sheet, `/token/:symbol`

The route is `/token/NVDA` (uppercase symbol in the URL; lowercase input redirects to uppercase). Masthead and topline unchanged. The nav shows no active tab; instead a sixth, unlinked word "Companies" appears after Wallet in `ink-2` with the active marker (the 5px square and the 3px bar) and no hover state, only on this route. The edition control works as on Desk: the page honours the block for price, feed age, multiplier, Morpho positions and the in-flight window; the flow chart and the corporate action list do not, and say so (below).

```
[12] company header, 1px rule below, 24px padding bottom, 16px above the lead
     [20px mark]  NVDA   NVIDIA                                           Contract 0x4a0e…e35eea ⧉ · Explorer ↗ · Feed 0xb265…8bffb ⧉
     (t-figure symbol, t-deck ink-2 name, 12px apart; right side t-small ink-2, links accent, ⧉ is a 12px copy icon that reads "Copied" for 1.2s)
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[8] COMPANY (kicker)                                                   [4] KEY FIGURES (sidebar cells, 1px rules)
    headline (t-headline), deck (t-deck), templates below                  Last price        $130.36 (t-display)   note: "Chainlink · 22m 17s ago · Live" (status word coloured per feedClass)
    TRANSFER FLOW, LAST 90 MINUTES      Last hour $1.3m                    Session           Overnight             note: "Next change in 5h 15m · mint window open"
    chart 230px, this token only, same crosshair, same caption             Multiplier        1.001882              note: "Pending 1.002145 in 3h 12m 08s" (Countdown) or "No change scheduled"
      with the token in the sentence                                       Share of flight   $412k · 8.2%          note: "{n} transfers past the sequencer"
    pull figures: Transfers / 15 min | Peak minute | Share of last hour    Morpho debt       $307.8k               note: "{n} markets · {m} borrowers" or "Not used as collateral"
                  | Average transfer
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[8] IN FLIGHT   Most recent transfers past the sequencer · {n} lines   [4] CORPORATE ACTIONS   All notices →
    Token-less ledger: Shares▾ | USD▾ | From | To | Block▾ | Age▾ |        briefs, up to 7, same component as Desk,
    Stage▾ | R · P · C · F   (60 rows + Show 60 more)                       heading "Reinvests a dividend, +0.053%" (no symbol; it is the page's)
    rows open the inline ticket exactly as on Flight; ?tx= in the URL       line "Dec 6, 8:15 PM ET · block n · multiplier a → b · inferred"
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[8] LENDING   Morpho Blue markets using NVDA as collateral · Run the drill →    [4] CONTRACT (sidebar section)
    Market | Loan | LLTV▾ | Borrowers▾ | Debt▾ | Created                        rows 32px, 1px rules, label left t-label ink-2, value right t-body:
    0x9b4b4…b297b · USDG · 62.5% · 10 · $307.8k · block n                        Token  0x4a0e…e35eea ⧉ ↗
    (all markets, sortable; the Run the drill link goes to /drill?s=NVDA)        Standard  ERC-8056 (ERC-20 with uiMultiplier)
                                                                                  Proxy  BeaconProxy → Stock
                                                                                  Feed  NVDA / USD · 0xb265…8bffb ⧉ ↗  (or "No Chainlink feed")
                                                                                  24/7 feed  0x… ⧉ ↗ (only if present)
                                                                                  Trading  Tradable · whole and fractional (from tradingCapabilities; or the status word)
```

Columns: In flight uses `W.shares, W.usd, W.addr, W.addr, W.block, W.age, W.stage, undefined` (no symbol column; the page is the symbol). Lending uses `W.market, W.sym, W.lltv, W.count, W.usd, W.block`. The company header's address group uses `short(addr, 4)` and copies the full address.

**Headline and deck templates.** `{SYM}` is the symbol, `{usd}` compact, `{n}` counts. Clauses whose figure is missing are dropped; the sentence must still read as a sentence.

- With flow in the last hour: headline "{SYM} moved {usd} in the last hour across {n} transfers". Deck: "The feed reads {price}, {age} old{, with the market {session word}}. The multiplier is {mult}{ and changes to {pending} in {countdown}}. {usd} of {SYM} is past the sequencer and not yet final, {pct} of everything in flight. {usd} is borrowed against it on Morpho across {k} markets."
- No flow in the last hour but a feed: headline "{SYM} has not moved in the last hour; the feed reads {price}". Deck as above without the first clause's figures.
- No feed: headline "{SYM} has no Chainlink feed on Robinhood Chain Mainnet" and the deck opens with "Transfers are counted in shares only; nothing on this page is priced." then the multiplier and Morpho clauses.
- Pinned edition: past tense ("moved", "read", "was"), the flow clause is dropped (flow is live only), and the share-of-flight clause uses the rebuilt window with the Desk rule (dropped when `available` is false).
- Loading: "Loading {SYM}" with no deck. Unknown symbol: see 13.5.

**Empty states.** No feed: the Last price cell reads "No feed" (`t-figure` `ink-2`) with the note "Transfers are counted in shares; USD columns show an en dash", and the flow chart plots transfer count instead of USD, with the caption "Transfers per minute, Eastern time. This token has no Chainlink feed, so flow is counted, not priced." No actions: the Corporate actions section shows the empty state "No corporate actions on record for {SYM}." No Morpho markets: the Lending section shows "{SYM} is not used as collateral on Morpho Blue." and the Run the drill link is omitted. No transfers: "No {SYM} transfers in flight." The Contract section always renders.

**Edition on this page.** Under the first section header after the lead (Transfer flow) one `t-caption` line when pinned: "Flow and corporate actions are live; price, multiplier, Morpho positions and the in-flight window are read at block n." Price, feed age, session, multiplier (from `/api/token/:symbol?block=`) and the in-flight window follow the Desk rules; when the window is unavailable the Share of flight cell reads `Unavailable` and the In flight section shows "Not available for past editions". The footer reads the edition block.

**Other states.** The page polls `/api/token/:symbol` every 15s live, never when pinned; `/api/series?symbol=` every 30s live. The In flight ledger subscribes to the flight context filtered by symbol, as Desk does, so new rows arrive without a fetch. `Age` cells use the coarse tick. One ticket open at a time, keyed by row, `?tx=` in the URL, no scrolling on open.

### 13.3 Listings, `/listings`

A sixth section in the nav, after Wallet: "Listings". It is the index the tear sheets hang off, set like a closing-prices page.

```
[8] LISTINGS (kicker)                                                 [4] bordered box: FIND A LISTING
    "{n} stock tokens listed, {m} with a live feed,                        "Symbol or company name"
    {usd} moved in the last hour"              (t-headline)                [ nvda ___________________ ]  (filters as you type, 120ms debounce)
    deck: "{k} are tradable. {p} carry a pending multiplier.
    {q} are used as collateral on Morpho Blue, with {usd} borrowed
    against them. Prices are Chainlink answers at block {n}."
─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
[12] ALL LISTINGS   {shown} of {n} · sorted by {column}
     Token | Last▾ | Age▾ | Status | Multiplier▾ | Pending | Transfers▾ | Volume▾ | Morpho debt▾
     16px logo SYM Company · 130.36 · 22m · Live · 1.001882 · 3h 12m 08s (Countdown) or – · 4,375 · $1.3m · $307.8k
     all 204 rows, 28px dense rows (td-dense), no cap, rows link to the tear sheet (the whole row is clickable, cursor pointer, and the symbol is a TickerLink for keyboard users)
```

Columns from `W`: `W.symbol` (token cell with name, 168 is too narrow for the full name beside the symbol in a 1256px table, so add `W.listing: 232`), `W.price` is 68 and clips four-figure prices with cents, so add `W.last: 88`; `W.ageShort` 44; `W.feedStatus` 52 (header "Status"); `W.mult` 112; `W.count` 88 for Pending (a countdown "3h 12m 08s" fits 88 at `t-small`; it is a `Countdown` on the one-second clock inside its own memoized cell, and only tokens with a pending multiplier mount one); `W.count` 88 for Transfers; `W.usd` 104 for Volume; `W.usd` 104 for Morpho debt. Total fixed 892px, the Token column takes the rest.

Sortable: Token (by symbol), Last, Age, Multiplier, Transfers, Volume, Morpho debt. Not sortable: Status, Pending. Default sort: Volume descending; the header shows the triangle and `paper-2` on Volume at load (so `useSort` takes an initial key and direction). Clicking Volume again goes ascending, then default, which is Volume descending again (the default is not "unsorted" on this page; there is no natural order for an index). Tokens with no volume sort after those with volume in both directions.

Filter: the bordered box input matches symbol prefix or any word of the company name, case-insensitive, debounced 120ms, `useMemo`'d on (rows, query). The section header's right slot reads "{shown} of {n}" and updates with the filter. An empty match shows "No listing matches "{query}"." The query goes into the URL as `?q=`.

Status column: `feedWord`/`feedClass` as on Desk. Pending: the countdown in `t-small`, or an en dash. Multiplier: 6 decimals, `ink-2` when exactly 1.000000. Volume and debt: compact USD; en dash when zero.

Performance: no cap, 204 rows. Each row is a `memo`'d component with primitive props (symbol, name, price, updatedAt, status, multiplier, pendingAt, pendingMultiplier, transfers, usd, debt, eager). The table data comes from one fetch, `/api/listings`, every 30s live and once when pinned; the coarse tick reaches only the `Age` cells; the one-second clock reaches only the Pending cells that have a countdown. Sorting and filtering are memoized; a sort on 204 rows must not visibly lag. The first 12 rows load logos eagerly, the rest lazily. Row click uses one delegated handler on the `tbody` reading `data-symbol`, not 204 closures.

Edition: the page honours the block (`/api/listings?block=`): last price, age, status and multiplier are read at the block; transfers and volume use the rebuilt window with the Desk rule and show `Unavailable` cell text when the collector does not cover it; Morpho debt is read at the block. The headline goes past tense. The footer reads the edition block.

### 13.4 Server work

Three routes, each with a short in-memory cache keyed by block (15s live), returning only what the pages render.

- `GET /api/token/:symbol?block=` returns `{ token (the registry entry, multiplier as string, pendingMultiplier, pendingEffectiveAt, feed, feed247, tradingCapabilities, status, kind), feed (the Feed shape from getOracleHealth for this symbol, or null), session, inFlight ({ rows, count, valueUsd, available, window } filtered to the token, reusing inFlight(limit, upTo)), shareOfFlight (0..1 or null), volume ({ count, usd, shares } for the hour ending at the block or now), actions (every action for the symbol, past and scheduled, from getCorporateActions with symbols: [symbol], cached 60s), morpho ({ markets: [{ marketId, loanToken, loanSymbol, lltv, oracle, creationBlock, borrowers, borrowUsd }], borrowUsd, borrowers }, from stockMarkets()/borrowersOf() plus the live market() read already used by listProtocols, with the block tag when given), historic }`. Unknown symbol: 404 `{ error: "No listing for {SYMBOL}" }`.
- `GET /api/series?minutes=90&symbol=X&block=` adds the per-token series: `series(minutes, endTs, symbol)` filters the transfers table by token address. Same `{ available, points }` shape when `block` is given; points carry `n` (count) so the chart label and the no-feed count plot work.
- `GET /api/listings?block=` returns `{ block, tokens: [{ symbol, name, address, status, kind, multiplier, pendingMultiplier, pendingEffectiveAt, feed, price, priceUpdatedAt, feedStatus, transfers, usd, morphoBorrowUsd, morphoMarkets }], totals: { tokens, live, tradable, pending, collateralised, borrowUsd, volumeUsd }, volumeAvailable, historic }`, built from allTokens(), one getOracleHealth call, one volume(3600, endTs) call grouped by symbol, and the Morpho exposure already computed by listProtocols().bySymbol. Cached 15s live, per block when pinned.
- `volume()` and `series()` in `server/modules/flight.ts` gain an optional `token` argument (the address, matched case-insensitively). `inFlight()` gains an optional `token` filter the same way, applied before the limit.

### 13.5 Unknown symbol

`/token/XYZ` for a symbol not in the registry renders the normal chrome and, in place of the company header and lead, a `Lead` with kicker "Companies", headline "No listing for XYZ", deck "Robinhood Chain Mainnet lists {n} stock tokens. Check the symbol, or find it in the Listings." with "Listings" as an `accent` link to `/listings`. The server returns 404 and the page does not retry. The nav still shows the "Companies" marker.

### 13.6 Polish checklist additions

16. Every ticker in every table, brief, key figure, ticket list, and picker tile links to its tear sheet; the symbol word is the only link target; hover turns it `accent` with no underline; a ticker in a headline or deck is plain text except the Drill finding figure.
17. The tear sheet renders for every one of the listed symbols with a sentence headline, honours the edition for price, multiplier, Morpho and the in-flight window, says in one italic line what stays live, and shows the four empty states (no feed, no actions, no markets, no transfers) as specified.
18. The Drill picker tile still selects on click; the "Tear sheet" line appears only on the selected tile and under the pointer, and does not select.
19. Listings shows all tokens with no cap, loads sorted by Volume descending with the triangle on that column, filters by symbol or name with the count in the section header, and a sort or filter on the full table does not visibly lag; the one-second clock reaches only Pending countdowns.
20. `/token/` with an unknown symbol shows the 404 lead with the Listings link, and the nav marks "Companies" on every tear sheet.
