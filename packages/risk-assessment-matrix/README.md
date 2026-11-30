# @agile-infographics/risk-assessment-matrix

**Risk Assessment Matrix**: an editable React infographic combining a risk
register, an impact × likelihood heatmap and the details of each risk.

- **Register:** risks with an identifier, title, description, category, owner,
  ratings, score and mitigation actions; search, filters and sorting.
- **Heatmap:** one cell per impact × likelihood pair, coloured by severity,
  with the number of risks in each cell. Selecting a cell filters the register;
  selecting a risk highlights its cell.
- **Details:** the selected risk's assessment, the action its severity
  requires, its owner and its mitigation plan.
- **Summary:** the total and the distribution by severity, plus a key of the
  severity levels with their score ranges and required actions.
- A light, report-style look with soft risk colours (green → red), ready for
  presentations, reports and client deliverables.
- **Your framework, not ours.** Scale sizes and labels, the scoring method,
  severity thresholds, colours, actions and every column name come from the
  data. Nothing is hard-coded to one organisation.

This package is independent of every other component in the Agile Infographics
Library. Its only library dependency is `@agile-infographics/core`, installed
automatically. Everything a client needs is exported from this package,
including the theme generator (`generatePalette`, `THEME_PRESETS`).

> **Import only from `@agile-infographics/risk-assessment-matrix`.** Don't
> import `@agile-infographics/core` directly: a strict package manager (pnpm,
> Yarn PnP) won't let your code reach a dependency of a dependency.

## Install

```bash
npm install @agile-infographics/risk-assessment-matrix     # npm
pnpm add @agile-infographics/risk-assessment-matrix        # pnpm
```

- **Peer dependencies:** `react` and `react-dom` 19.
- **Bundler:** one that handles CSS imports (Vite, webpack, Next.js…). Styles
  load automatically.
- **Before the package is on a registry:** install the packed tarballs (see
  the repository README, "Distribution").

| Import path | Contents |
|---|---|
| `@agile-infographics/risk-assessment-matrix` | Everything: editor, renderer, data model, scoring, validation, filters, theme |
| `@agile-infographics/risk-assessment-matrix/renderer` | Display only: `RiskAssessmentMatrix`, data model, scoring, validation, filters and theme. No editor code is bundled. |
| `@agile-infographics/risk-assessment-matrix/style.css` | The package's CSS. It loads automatically. |

## Display a matrix

```tsx
import { RiskAssessmentMatrix, type RiskMatrixInput } from "@agile-infographics/risk-assessment-matrix/renderer";

const register: RiskMatrixInput = {
  title: "Data centre migration: risks",
  risks: [
    {
      id: "r1",
      reference: "DC-01",
      title: "Extended outage during the cut-over weekend",
      category: "Operations",
      owner: "Infrastructure Manager",
      impact: 5,            // position on the impact scale (1 = lowest)
      likelihood: 2,        // position on the likelihood scale
      mitigation: ["Rehearse the cut-over twice", "Agree a roll-back point"],
    },
    { id: "r2", reference: "DC-02", title: "Licences not transferable", impact: "Major", likelihood: "Possible" },
  ],
};

<RiskAssessmentMatrix data={register} />;
<RiskAssessmentMatrix data={register} appearance={{ layout: "stacked", showFilters: false }} maxHeight="60vh" />;
```

| Prop | Purpose |
|---|---|
| `data` | The content (`RiskMatrixInput`); validated and completed on every render. |
| `appearance` | Partial `RiskMatrixAppearance` (see [Appearance](#appearance)). |
| `theme` | Final colour overrides on top of the generated theme. |
| `limits` | `RiskMatrixLimits` (default `DEFAULT_RISK_LIMITS`). |
| `filters` / `onFiltersChange` | Control the filters yourself, or leave them to the component. |
| `sort` / `onSortChange` | Control the register order (`{ key, dir }`). |
| `selectedId` / `onSelect` | Control the selected risk (null = none). |
| `maxHeight` | The register scrolls inside this height with its header visible. |

Invalid data never crashes the page: the component shows a short message
naming the first error.

## Edit a matrix

```tsx
import { RiskAssessmentMatrixEditor } from "@agile-infographics/risk-assessment-matrix";

<RiskAssessmentMatrixEditor defaultData={register} storageKey="client-x.risks" onChange={(data) => save(data)} />;
<RiskAssessmentMatrixEditor defaultData={register} storageKey="client-x.risks" readOnly />;
```

- **Risks:** select a risk and edit any field in its details: reference,
  title, description, ratings (the score and severity update immediately),
  owner and category (with suggestions from the values already used) and
  mitigation (one action per line).
- **Register:** hover a row to move it up or down, insert a risk after it or
  delete it; "Add risk" at the top and the bottom. A new risk gets the next
  reference of your pattern (`R-07` → `R-08`) and starts unrated.
- **Title, kicker and introduction** are edited in place.
- **Severity levels and thresholds:** names, starting scores, colours and
  required actions; add or delete levels; "Spread thresholds evenly".
- **Scales and scoring:** impact and likelihood levels (2–10 each, with
  labels and meanings), the scoring method, and the wording of every label.
- **Appearance** panel, **JSON import / export** with validation, **Undo**
  (button or <kbd>Ctrl</kbd> + <kbd>Z</kbd>) and Reset.
- Content is saved in Local Storage under `storageKey`, the appearance under
  `${storageKey}.appearance`; both are validated when read back.
- `readOnly` renders the stored matrix with no editing controls. Filters,
  sorting and the selected risk are kept when switching between modes.

The building blocks are exported too: `useRiskMatrix` (state, validated
actions, Undo), `useRiskAppearance`, `RiskForm`, `LevelsPanel`, `ScalesPanel`,
`RiskAppearancePanel`, `RiskDataPanel`.

## Data model

```ts
interface RiskMatrixInput {
  kicker?: string; title?: string; subtitle?: string;
  labels?: Partial<RiskMatrixLabels>;          // column and field names
  impactScale?: (ScaleLevelInput | string)[];  // lowest first; default 5 levels
  likelihoodScale?: (ScaleLevelInput | string)[];
  method?: "product" | "sum";                  // default "product"
  levels?: SeverityLevelInput[];               // least severe first; default 5 levels
  risks: RiskInput[];
}
interface RiskInput {
  id: string; reference?: string; title: string; description?: string;
  category?: string; owner?: string;
  impact?: number | string | null;             // 1…n, or a level label; null = not rated
  likelihood?: number | string | null;
  mitigation?: string[] | string;              // a list, or one action per line
}
interface SeverityLevelInput { id: string; label: string; min: number; action?: string; color?: string | null }
```

- **Ratings** are positions on the scales (1 = lowest). A label such as
  `"Likely"` is accepted on import (case-insensitive). A risk rated on only
  one scale, or none, is **not rated**: it stays in the register, counts in
  the summary as "not rated" and has no cell.
- **Score** = impact × likelihood (`product`) or impact + likelihood (`sum`).
- **Severity** is the last level whose `min` the score reaches. The first
  level always starts at the lowest possible score, and each level ends where
  the next one begins. The default levels for 5 × 5 are Very low (1–2), Low
  (3–5), Medium (6–10), High (11–16) and Critical (17–25). For other scales
  or the sum method the defaults are spread evenly over the score range.
- **Colours:** a level without `color` gets a soft colour by position, from
  green to red, interpolated for any number of levels. Text on each colour is
  chosen for contrast.
- **Defaults:** impact Insignificant / Minor / Moderate / Major / Severe;
  likelihood Rare / Unlikely / Possible / Likely / Almost certain
  (`DEFAULT_IMPACT_SCALE`, `DEFAULT_LIKELIHOOD_SCALE`,
  `DEFAULT_SEVERITY_LEVELS`, `DEFAULT_LABELS`).
- **Limits** (`DEFAULT_RISK_LIMITS`): 2–10 levels per scale, 2–7 severity
  levels, 200 risks, 12 mitigation actions per risk, and maximum text lengths.

### Validation

`normalizeRiskMatrix(raw, limits?)` returns `{ data, issues }`:

- **Errors** (no data): not an object, `risks` not a list, too many risks, a
  scale with too few or too many levels, severity thresholds that are not
  whole numbers or do not increase.
- **Warnings** (data corrected): missing or duplicate ids (new ids assigned),
  text over the length limits (shortened), ratings outside the scales (left
  unrated), unknown scoring method (product used), invalid colours (default
  used), thresholds above the highest score (level unreachable).

`validateRiskMatrix()` returns only the issues; `parseRiskMatrix()` only the
data (or null).

### Scoring helpers

`scoreOf(method, impact, likelihood)`, `riskScore(data, risk)`,
`riskLevel(data, risk)`, `levelFor(levels, score)`, `scoreRange(data)`,
`possibleScores(data)`, `levelRanges(data)`, `suggestThresholds(data, count)`,
`summarizeRisks(data, risks?)`, `filterRisks(data, filters)`,
`sortRisks(data, risks, sort)`, `nextReference(risks)`.

## Interactions

- **Heatmap:** select a cell to show only its risks (again to clear). Arrow
  keys, <kbd>Home</kbd> and <kbd>End</kbd> move between cells (one cell is in
  the tab order).
- **Summary:** select a severity to show only its risks; matching heatmap
  cells stay bright, the others are dimmed.
- **Filters:** search (reference, title, description, category, owner,
  mitigation), category, owner, severity and minimum score. They combine with
  the cell filter; the heatmap counts always follow the other filters.
- **Register:** select a risk (its title is a button) to open its details;
  its heatmap cell is ringed. Sort by identifier, title, ratings or score.
- <kbd>Esc</kbd> closes the details, then clears the cell filter; in the
  search box it clears the search.

## Responsive behaviour

The component measures its own width (not the window), so it adapts wherever
it is placed.

- **Wide:** heatmap, details and severity levels in a side column beside the
  register.
- **Medium:** one column. The details open under the selected row.
- **Narrow register:** owner and category go under the title, and impact ×
  likelihood share one column, so text never breaks mid-word.
- **Phones (under 40em):** each risk becomes a card with its details inside.
  The heatmap shows numbers on its axes, with a key of the level names below.
  `narrowView: "table"` keeps the scrolling table instead.
- **Print:** filters and buttons are hidden; the heatmap and register print in
  one column with their colours.

## Appearance

`RiskMatrixAppearance` (defaults in `DEFAULT_RISK_APPEARANCE`):

| Option | Values |
|---|---|
| `base`, `preset` | Accent colour (focus, links, selection) from `generatePalette`; risk colours come from the severity levels |
| `overrides` | `background`, `heading`, `text`, `accent`; text that is not overridden is re-checked for contrast |
| `typography` | `scale` 0.9 / 1 / 1.1 / 1.2, `titleWeight` 600 / 700 / 800 |
| `density` | `compact`, `comfortable`, `spacious` |
| `layout` | `auto` (side by side when wide) or `stacked` |
| `narrowView` | `cards` or `table` |
| `cellContent` | `score`, `level` (severity name) or `none` |
| `showHeatmap`, `showRegister`, `showSummary`, `showLevels`, `showFilters`, `showCounts` | Sections |
| `showReference`, `showCategory`, `showOwner`, `showRatings`, `showDescriptions` | Register columns |

`paletteToRiskTheme(palette, { overrides })` maps a palette to the frame
colours; `levelColors(levels)` gives each level's fill, text and edge colours;
`checkRiskContrast(theme, levels)` lists every pair with its ratio (the editor
shows it as a report).

## Accessibility

- The register is a table with a caption, column headers (`aria-sort` on the
  sorted one) and a row header per risk. Each title is a button with
  `aria-expanded`.
- Every heatmap cell is a button whose name states both ratings with their
  labels, the score, the severity and the number of risks; `aria-pressed`
  marks the filtering cell.
- Severity is never shown by colour alone: scores carry the level name, and
  the level chips and key name every level.
- Text meets WCAG AA (4.5:1), including on custom severity colours (white or
  dark text is chosen per colour; unreadable custom colours are reported).
- Filter, selection and editing changes are announced in a live region; focus
  stays where you work (new risk → its title; moved risk → its button).

## Limitations

- Up to 200 risks, 10 × 10 scales and 7 severity levels.
- A risk has one rating (no separate inherent and residual ratings, no
  history over time).
- Severity is set by score thresholds; a level cannot be assigned to an
  individual cell.
- The theme is light by design; a dark background can be set as an override
  (text stays readable) but there is no separate dark scheme.
