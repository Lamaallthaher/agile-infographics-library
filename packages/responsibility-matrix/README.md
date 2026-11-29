# @agile-infographics/responsibility-matrix

**Responsibility Matrix (RACI)**: an editable React infographic showing who is
responsible, accountable, consulted and informed for each activity.

- Roles are the columns, activities are the rows, grouped under sections
  (usually processes), and each cell holds the code of that role's part.
- A light, report-style table by default, ready for consulting deliverables,
  operating models and governance frameworks; any colour theme and a dark
  scheme are available.
- **Content comes entirely from data.** The component has no built-in wording:
  roles, sections, activities, codes and even the column headers are yours.

Use it to show decision and delivery responsibilities in an operating model, a
governance framework, a project or programme, a process design or a service
hand-over. Use another component of the library for flows, hierarchies or
maps; this one is for "who does what".

This package is independent of every other component in the Agile Infographics
Library. Its only library dependency is `@agile-infographics/core`, installed
automatically. Everything a client needs is exported from this package,
including the theme generator (`generatePalette`, `THEME_PRESETS`).

> **Import only from `@agile-infographics/responsibility-matrix`.** Don't
> import `@agile-infographics/core` directly: a strict package manager (pnpm,
> Yarn PnP) won't let your code reach a dependency of a dependency.

## Install

```bash
npm install @agile-infographics/responsibility-matrix     # npm
pnpm add @agile-infographics/responsibility-matrix        # pnpm
```

- **Peer dependencies:** `react` and `react-dom` 19.
- **Bundler:** one that handles CSS imports (Vite, webpack, Next.js…). Styles
  load automatically.
- **Before the package is on a registry:** install the packed tarballs (see
  the repository README, "Distribution").

| Import path | Contents |
|---|---|
| `@agile-infographics/responsibility-matrix` | Everything: editor, renderer, data model, validation, filters, checks, theme |
| `@agile-infographics/responsibility-matrix/renderer` | Display only: `ResponsibilityMatrix`, data model, validation, filters, checks and theme. No editor code is bundled. |
| `@agile-infographics/responsibility-matrix/style.css` | The package's CSS. It loads automatically. |

## Display a matrix

```tsx
import { ResponsibilityMatrix, type ResponsibilityMatrixInput } from "@agile-infographics/responsibility-matrix/renderer";

const raci: ResponsibilityMatrixInput = {
  title: "Release management: responsibilities",
  referenceLabel: "Process ID",
  activityLabel: "Activity",
  sectionLabel: "Process",
  sectionsLabel: "Processes",
  roles: [
    { id: "owner", name: "Service Owner", shortName: "Owner", group: "Business" },
    { id: "rm", name: "Release Manager", shortName: "RM", group: "IT" },
    { id: "ops", name: "Operations", group: "IT" },
  ],
  sections: [
    {
      id: "plan", reference: "1.1", name: "Plan the release",
      activities: [
        { id: "scope", name: "Agree the release scope", assignments: { owner: "A", rm: "R", ops: "C" } },
        { id: "calendar", name: "Publish the release calendar", assignments: { rm: "A/R", ops: "I" } },
      ],
    },
  ],
};

<ResponsibilityMatrix data={raci} />
<ResponsibilityMatrix data={raci} appearance={{ showChecks: true, base: "#0f766e" }} maxHeight="70vh" />
```

| Prop | Purpose |
|---|---|
| `data` | The content. It is validated and completed with `normalizeResponsibilityMatrix()`; invalid data shows a clear message instead of the matrix. |
| `appearance` | Look and options (see below). Anything left out uses `DEFAULT_MATRIX_APPEARANCE`. |
| `theme` | Final colour overrides on top of the generated theme. |
| `limits` | Different limits (`DEFAULT_MATRIX_LIMITS`). |
| `filters`, `onFiltersChange` | Control the role highlight, section filter and search from outside (optional). |
| `maxHeight` | Any CSS length. The table scrolls inside this height and its column headers stay visible. Omit it for reports and printing. |
| `slots` | Render slots used by the editor. Without them the matrix is read-only. |

## Edit a matrix

```tsx
import { ResponsibilityMatrixEditor } from "@agile-infographics/responsibility-matrix";

<ResponsibilityMatrixEditor defaultData={raci} storageKey="project-f.raci" />
<ResponsibilityMatrixEditor defaultData={raci} storageKey="project-f.raci" readOnly />
```

- **In place:** the title, introduction, column headers, role names, section
  references and names, and activity names (and descriptions when shown).
- **Cells:** each cell is a button. Click it (or press <kbd>Enter</kbd>) for
  the code list, or type a code letter directly; <kbd>Delete</kbd> clears it
  and the arrow keys move between cells like a spreadsheet.
- **Structure:** add, insert, reorder and delete roles, sections and
  activities with the small controls on each; move an activity to another
  section from its inspector.
- **Inspectors:** a role's short name, group and description; a section's
  description; an activity's section, reference and description.
- **Codes and labels:** rename codes (every cell follows), change their labels,
  descriptions, meanings and colours, add or delete codes (Undo restores the
  cleared cells), and name your sections ("Process" / "Processes",
  "Workstream" / "Workstreams"…).
- **Appearance panel, JSON import / export, Undo** (button or <kbd>Ctrl</kbd> +
  <kbd>Z</kbd>, typing grouped per field), **Reset to default** (two clicks).
- **Storage:** content under `storageKey`, appearance under
  `${storageKey}.appearance`; anything read back is validated.
- `onChange(data)` and `onAppearanceChange(appearance)` let a host save
  elsewhere.

## Data model

```ts
interface ResponsibilityMatrixInput {
  version?: 1;
  kicker?: string; title?: string; subtitle?: string;
  referenceLabel?: string;   // default "Ref."
  activityLabel?: string;    // default "Activity"
  sectionLabel?: string;     // default "Section"  (e.g. "Process")
  sectionsLabel?: string;    // default "Sections" (e.g. "Processes")
  roles: RoleInput[];        // the columns, in display order
  codes?: ResponsibilityCodeInput[]; // omitted = R, A, C, I, A/R
  sections: SectionInput[];  // the row groups, in display order
}
interface RoleInput { id: string; name: string; shortName?: string; description?: string; group?: string }
interface SectionInput { id: string; name: string; reference?: string; description?: string; activities?: ActivityInput[] }
interface ActivityInput {
  id: string; name: string; description?: string;
  reference?: string;                  // empty = the section's reference
  assignments?: Record<string, string>; // role id → code id; roles left out have no part
}
interface ResponsibilityCodeInput {
  id: string;            // what the cell shows: 1–4 characters, e.g. "R", "A/R", "S"
  label: string;         // "Responsible": the legend and the accessible name of every cell
  description?: string;
  means?: ("responsible" | "accountable" | "consulted" | "informed")[];
  color?: string | null; // custom chip colour; null = the theme colour for its meaning
}
```

- **Order:** the order of every list is its display order, so there is no
  separate order field.
- **Stable ids:** assignments refer to roles by id, so roles can be reordered,
  renamed or removed without touching column positions. Ids are unique across
  roles, sections and activities.
- **One code per cell.** A role either has no part in an activity or exactly
  one code.

### Responsibility codes and A/R

The default codes are the standard R (Responsible), A (Accountable), C
(Consulted) and I (Informed), plus **A/R (Accountable & Responsible)**.

A/R is **not** a fifth kind of responsibility. It is a shorthand, common in
operating-model work, for one role holding A and R for the same activity. It is
modelled as a code whose `means` is `["accountable", "responsible"]`, so the
checks count it as both. Leave it out of `codes` if you don't use it, or define
any other scheme:

```ts
codes: [
  { id: "D", label: "Decides", means: ["accountable"] },
  { id: "P", label: "Performs", means: ["responsible"] },
  { id: "S", label: "Supports" },              // no meaning: shown, not checked
]
```

Codes are distinguished by their text as well as their colour, and every cell
is read by screen readers as the code's full label.

### Validation

`normalizeResponsibilityMatrix(raw)` returns `{ data, issues }`.

- **Errors (no data):** not an object, wrong `version`, roles or sections not
  lists or outside the limits, more than 40 activities in a section or 300 in
  total, codes not 1–4 characters, duplicate codes (case-insensitive).
- **Warnings (corrected):**
  - missing or duplicate ids → new ids
  - text too long → shortened
  - assignments to unknown roles or codes → removed
  - a code in another case (for example "a") → read as the defined code
  - unknown code meanings and invalid colours → removed
  - missing optional fields → defaults

`validateResponsibilityMatrix()` returns only the issues;
`parseResponsibilityMatrix()` returns only the data (or null).

| Limit (`DEFAULT_MATRIX_LIMITS`) | Value |
|---|---|
| Roles | 1–20 |
| Sections | 1–40 |
| Activities | 40 per section, 300 in total |
| Codes | 1–10 |

## Filters, summary and checks

- **Role highlight:** the role buttons above the table, or a column header.
  Its column is marked, activities it has no part in are dimmed, and a note
  gives its share ("takes part in 10 of 19 activities: 1 Responsible, 6
  Consulted…"). **Only activities with this role** hides the others instead of
  dimming them.
- **Section filter** and **search** (activity names, descriptions and
  references, and section names and references). Filters combine; process
  headings always stay with their activities. **Clear filters** resets them.
- **Summary:** totals of sections, activities and roles, and how many
  activities are shown.
- **Checks** (`showChecks`): activities with no accountable role or more than
  one, activities with no responsible role, activities nobody is assigned to,
  and roles with no part. The accountable / responsible checks use the codes'
  meanings, so they are skipped for a scheme that has none.
- Pure helpers for your own use: `filterMatrix`, `summarizeMatrix`,
  `roleBreakdown`, `checkMatrix`, `roleGroups`.

## Responsive behaviour

- **Wide screens:** the full table.
- **Tablets and narrow windows:** the table keeps readable text and column
  widths and **scrolls sideways inside its frame** (never the page). The
  reference and activity columns stay pinned, and each section heading stays
  in view. With `maxHeight`, the column headers stay visible too.
- **Phones (under about 640 px):** display mode shows **one card per
  activity**, listing only the roles involved with their codes; a highlighted
  role is marked in every card, and "only activities with this role" gives a
  role-focused view. `narrowView: "table"` keeps the scrolling table instead.
  The editor always uses the table.
- **Print:** the whole matrix, without filters, with colours kept.

## Appearance

| Option | Values (default first) |
|---|---|
| `base`, `preset` | primary colour (navy `#1f4670`); presets Navy, Ocean, Teal, Emerald, Indigo, Plum, Crimson, Amber, Graphite |
| `secondary` | title rule and accountable codes; `null` = derived |
| `scheme` | `light`, `dark` |
| `overrides` | `background`, `heading`, `text`, `header`, `section`, `highlight`, `accountable`, `responsible`, `consulted`, `informed` |
| `typography` | `scale` 0.9 / 1 / 1.1 / 1.2; `titleWeight` 600 / 700 / 800 |
| `density` | `comfortable`, `compact`, `spacious` |
| `chipShape` | `pill`, `rounded`, `square` |
| `gridLines` | `rows`, `grid` |
| `roleHeader` | `full`, `short` (short names, narrower columns) |
| `narrowView` | `cards`, `table` |
| `showReference`, `showDescriptions`, `showLegend`, `showSummary`, `showChecks`, `showFilters` | `true`, `false`, `true`, `true`, `false`, `true` |

- Theme colours come from one primary colour through core's palette
  generator. Every text colour is checked for WCAG AA contrast; text on each
  code chip is chosen per chip. Overrides you set are kept, and the editor's
  contrast report lists any pair below 4.5:1 (including custom code colours).
- `paletteToMatrixTheme`, `codeColors`, `matrixThemeToCssVars` and
  `checkMatrixContrast` are exported for hosts that build their own theme.
- All styles are scoped to the component (`.rm-*` and `.rme-*` classes,
  `--rm-*` variables); nothing global is changed.

## Accessibility

- A real `<table>` with a caption, column headers (`scope="col"`), group
  headers, section headers (`scope="colgroup"`) and activity row headers
  (`scope="row"`), so screen readers announce role and activity for each cell.
- Codes are read by their full label; colour is never the only signal.
- The scrolling region is focusable and labelled. Role buttons use
  `aria-pressed` and arrow keys; <kbd>Esc</kbd> clears the highlight or the
  search. Changes are announced in a live region.
- In the editor every cell is a labelled button; the code list is a menu with
  arrow keys, <kbd>Esc</kbd> and focus return.

## Limitations

- One code per role per activity. A "supporting" role beside the responsible
  one needs its own code (for example `S`).
- Very large matrices take longer to open in the editor (about 3 s for 8 roles
  × 50 activities, about 11 s for 20 × 300 on a typical laptop), because each
  in-place text field measures its height once when it appears. Display mode
  and editing once open stay fast.
- Sections cannot be collapsed; use the section filter or search.
