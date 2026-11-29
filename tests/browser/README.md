# Browser tests

End-to-end checks that run against the production build of the development
gallery (`apps/gallery/dist`) in a real headless browser. They drive the
components the way a user does: typing, clicking, keyboard, resizing,
reloading. They then check the rendered result: layout geometry, colours and
contrast, Local Storage contents and console errors.

```bash
npm test                                      # build the gallery, then run every suite
npm run test:browser                          # run every suite against the existing build
npm run test:browser -- methodology-flow      # run selected suites
npm run test:browser -- --verbose             # also list every passing check
```

- **Requirements:** Node.js 20+ and an installed Chromium-based browser (Edge,
  Chrome or Chromium). The runner finds it automatically; set
  `BROWSER=/path/to/browser` to choose one.
- **No test dependencies:** nothing is installed for testing.
- **Exit codes:** `0` all passed, `1` a check failed or a test browser was
  left running, `2` the run could not start (no build or no browser).

| Suite | Component | Checks | What it covers |
|---|---|---|---|
| `tom-wheel-editing` | TOM Wheel | 131 | Default wheel; selection by wheel, list and keyboard; in-place editing of hub, names, descriptions, facts and checklist; icon picker; add, delete (with Undo) and reorder at 3–12 components; label fitting, even segments, no overlaps; Reset; persistence after reload; invalid stored data |
| `tom-wheel-theme` | TOM Wheel | 69 | Theme colour control (HEX field and native picker); generated palettes for several base colours; hover and selected states; WCAG contrast of 13 text/icon pairs; geometry unchanged by theming; reset and persistence |
| `methodology-flow` | Methodology Flow | 150 | Default example; editing every main text field; points (Enter / Backspace); icons; dimension colours; selection; move, delete and Undo; 2–8 step and 3–12 dimension limits; responsive row, stacked and vertical layouts; placement, typography and node content; presets, custom colours, overrides and contrast warnings; persistence after reload; Reset; invalid, corrupt or unavailable storage; gallery navigation; no console errors |
| `methodology-flow-extra` | Methodology Flow | 31 | Subtitle, step and dimension descriptions, result text; insert step after; both "Add dimension" buttons; automatic centre count; Undo expiry; native colour picker and invalid HEX; "Reset appearance" keeps content; persistence of all of the above after refresh; editing at 390 px; no console errors |
| `ecosystem-map` | Ecosystem Map | 154 | Example data and normalised storage; clockwise, balanced side placement; connectors start on the centre ring and end on a port at their card; no text and, by default, no arrowheads on connectors (relationship and direction kept in data and accessible text; optional arrowheads); segmented ring with one segment per group, each connector leaving from its own segment; click / tap selection (highlighted group, connector, port and segment; others dimmed; switch, toggle off, clear by clicking an empty area or the centre; hover changes nothing) in display and editor modes; in-place editing (Enter / Backspace for items, required titles); reorder by buttons and Alt + arrows; delete with Undo; 1–12 groups and 0–20 items; JSON import validation (invalid JSON, limits, duplicate ids, unsafe links, unknown icons, colours, sides and connections, missing optional fields); maximum-length text at 1400, 800 and 390 px; inspector (side, connector visibility, style, arrows, label, group colour, hidden groups, icons, item link, tag and icon); display mode (no controls, hidden groups left out, safe links, collapse / expand, keyboard, accessible names); radial, columns and stack layouts; persistence, separate keys per example, invalid and corrupt storage; no console errors |
| `ecosystem-map-theme` | Ecosystem Map | 48 | Default theme; WCAG AA for 9 text pairs across 9 presets × dark/light schemes with geometry unchanged; light scheme; custom primary HEX and invalid HEX; secondary colour; card styles, corner radius, spacing, text size, heading weight; centre style and size (connectors re-attach); curved, elbow and straight connectors; uniform and progressive group colours; layout preference and fallback; colour overrides with automatic text contrast and warnings; persistence; Reset appearance keeps content; collapse threshold; item details for the selected group; no console errors |
| `process-architecture` | Process Architecture | 118 | Structure & levels view (numbered view tabs, kicker, title | view, four level rows with pills and arrows, pyramid widening downwards, **bold** key phrases, dashed scope band and shaded detail band with callouts, readable shapes and chips, shape → view navigation); full-architecture view (every group, process and activity, drill into a process); view tabs keyboard; structure editing (level label, name, description, scope callout, kicker) and validation (duplicate or invalid scope levels, partial level definitions, scope limit, no scopes); example hierarchy (2 value chains; management / core / support rows; core chevron flow; automatic numbering 1 / 3.2 / 3.2.1); drill-down L0 → L1 → L2 → L3, Up one level, breadcrumb, closing a group; expand / collapse of groups and process cards, pills jump to a process; keyboard (arrows within a level, Home / End, wrap-around, Esc up a level, value-chain tabs); empty states; display mode without controls; 800 and 390 px layouts (vertical value flow); editing every level in place (required titles); add / insert / reorder / delete with Undo for value chains, groups (per row), processes and activities; inspector (owner, status, tags, code, validated link, category, colour, icon); JSON import validation (invalid JSON, limits, ids unique across levels, unknown values, unsafe links); maximum-length text; persistence, reset, invalid and corrupt storage; no console errors |
| `process-architecture-theme` | Process Architecture | 39 | Default appearance; structure view shapes, callout chips and level text ≥ 4.5:1 in all 18 preset × scheme combinations; dashed scope outline; opening view option; WCAG AA for 9 theme pairs plus every rendered group label across 9 presets × dark/light with layout unchanged; light scheme; secondary colour; navigation all levels vs one level at a time; chevron vs block groups; expanded vs collapsed groups; flow vs timeline activities; card styles, corners, spacing, text size, heading weight; numbering on / off; colour overrides with automatic contrast and warnings; persistence; Reset appearance keeps content; no console errors |
| `value-chain-capabilities` | Value Chain & Capabilities | 114 | Opens in the Horizontal layout with two visible Horizontal / Vertical buttons beside the title (not in Appearance); example data (6 stages, 16 capabilities, uneven 3/4/2/3/3/1); row headers; interlocking chevrons; columns aligned under their stages and capability rows aligned across stages; column caps; progressive and custom stage colours; readable stage and card text; display-mode selection, dimming, Esc and arrow keys; Vertical layout (stages top to bottom with downward chevrons, capabilities beside each stage, its own composition); switching keeps the data, selection, edits and Undo in display and editor modes; in-place editing (required titles); add / insert / reorder / delete stages (capabilities move with their stage) with Undo; add / insert / reorder capabilities, move them to the previous / next / any stage, delete with Undo; Undo button and Ctrl+Z; stage and capability inspectors (short label, colour, icon, category, tags, details, validated links, code, owner, status); JSON import validation (invalid JSON, limits, ids unique across stages and capabilities, unknown icons, colours and statuses, unsafe links, missing optional fields) and Undo after import; empty stages; safe links in display mode; 12 stages and maximum-length text without overflow; 1400, 800 and 390 px in both layouts and modes (balanced wrapping, short labels); persistence, opening layout, invalid and corrupt storage, Reset with Undo; gallery navigation; no console errors |
| `value-chain-capabilities-theme` | Value Chain & Capabilities | 43 | Default light appearance; every stage, row header, card and heading text ≥ 4.5:1 across 9 presets × light/dark with geometry unchanged; appearance never changes the content; custom and invalid HEX; secondary colour (title rule); progressive vs uniform stage colours; light and unreadable custom stage colours (dark text, per-stage warning); chevron vs block stages; column-cap, accent, tinted and outline cards; corners, spacing, text size, heading weight; icons, stage and capability descriptions, card details, row headers, stage numbers; column width (wrapping) and vertical grid vs list; opening layout; colour overrides with automatic contrast and warnings; persistence; Reset appearance keeps content; no console errors |
| `responsibility-matrix` | Responsibility Matrix | 131 | Example data (8 roles in 3 groups, 6 processes, 19 activities) and normalised storage; a semantic table (caption, column, group, section and row headers); every cell shows exactly its assigned code, empty cells stay empty; chips show the code and are read by name; legend; summary; checks; readable text and chips, distinct code colours; display mode: role highlight from buttons or headers (column marked, others dimmed, share and breakdown note), "only activities with this role", process filter, search (activities and process names), combined filters, Clear filters, no-match message, Esc, arrow keys, filters kept across Edit / Display; editing: cell buttons with a shared code menu (keyboard, Esc, focus return, click outside), code letters, Delete, spreadsheet arrow keys; checks for missing / several accountable roles; Undo and Ctrl+Z; in-place names (required), references, title; add / insert / move / delete roles (assignments removed and restored by Undo), group headers; add / insert / move / delete processes and activities, move to another process; inspectors; rename codes (cells follow), duplicate codes refused, add / delete codes, meanings drive checks, section labels; JSON import validation (invalid JSON, limits, total limit, code rules, duplicate ids, unknown roles and codes, case-insensitive codes, defaults) and custom code schemes; 20 roles × 120 activities (sticky columns while scrolling, quick cell change, highlight); maximum-length text; 1400 / 800 / 390 px (scrolling table, activity cards with only the involved roles, role-focused cards, table option); persistence, invalid and corrupt storage, Reset; gallery navigation; no console errors |
| `responsibility-matrix-theme` | Responsibility Matrix | 34 | Light report default (white page, deep headers, light section rows, rule under the title); every text pair, chip, role note and highlighted chip ≥ 4.5:1 across 9 presets × light/dark, with the contrast report agreeing; layout and content unchanged by colours; custom and invalid HEX; secondary colour (rule and accountable codes); overrides with automatic readable text; custom code colours with contrast warnings; code shapes, grid lines, spacing, text size, heading weight; full vs short role headers; reference column, descriptions, legend, filters, summary and checks on / off; persistence; Reset appearance keeps content; no console errors |

## How it works

`run.mjs` starts a local server on a free port, which serves:

- the gallery build at `/`
- the suites at `/suites/<name>.html`
- a small wrapper page at `/__run/<name>`

It opens the wrapper in a headless browser with a fresh temporary profile, so
Local Storage starts empty. The wrapper loads the suite, which loads the
gallery in an iframe and runs its checks. When the suite writes
`SUMMARY x/y passed` into its `<pre id="out">`, the wrapper posts that text back
to the runner. The runner then closes the browser and prints the result.

**Closing the browser:** the runner stops every process whose command line
contains that suite's unique profile folder, not just the process it started.
Edge on Windows can relaunch itself under a new process ID, so stopping by
process ID alone would leave it running. The same cleanup runs when a suite
fails, times out, or the runner is interrupted (Ctrl+C) or crashes. At the end,
the runner reports how many test browser processes are still running (expected
`0`) and fails if any are.

Each suite is a self-contained HTML page with no build step. Open one in a
browser on the same origin as a gallery build to watch it run. For example,
serve `apps/gallery/dist` together with this folder, then open
`/suites/methodology-flow.html`.

## Adding a suite for a new component

1. Add `suites/<component>.html`. Load the gallery route in an iframe
   (`/index.html#/<slug>`), record results with
   `ok(name, condition, detail)`, and finish by writing
   `SUMMARY <passed>/<total> passed` followed by the `PASS` / `FAIL` lines into
   `<pre id="out">`. Copying an existing suite's helpers is the quickest start.
2. Run `npm test`. The runner picks up every `.html` file in `suites/`
   automatically.
