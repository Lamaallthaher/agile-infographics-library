# @agile-infographics/value-chain-capabilities

**Value Chain & Capabilities**: an editable React infographic showing the stages
through which an organisation delivers value, and the capabilities each stage
requires.

- **Horizontal (default):** the stages run left to right as connected chevrons,
  led by a "Value chain" row header. Each stage's capabilities sit in a column
  beneath it, next to a tall "Capabilities" header. Cards are placed on a shared
  grid, so card N of every stage shares a row and uneven columns stay aligned.
- **Vertical:** the same data as a top-to-bottom chain of downward chevrons.
  Each stage's capabilities are grouped beside it, as a grid or a list. In
  narrow containers they hang beneath it on a spine in the stage colour.

Two buttons, **Horizontal** and **Vertical**, sit beside the infographic's title
and switch between the layouts at once. The data, the selection and the
editor's state stay as they are. A new instance always opens in Horizontal
unless it is configured otherwise.

- **Content comes entirely from data.** The component has no built-in wording.
  It can show a retail value chain, a public-service delivery model, an IT
  operating model or any other value chain.
- **Any number of stages** (1–12) and capabilities (0–24 per stage). Stages
  wrap onto balanced rows when the space runs out (for example 3 + 3, never
  5 + 1), and empty stages have a clear empty state.
- **Two experiences:** a display-only renderer, and an editor where everything
  is edited in place.

This package is independent of every other component in the Agile Infographics
Library. Its only library dependency is `@agile-infographics/core`, which is
installed automatically. It never imports or installs the TOM Wheel,
Methodology Flow, Ecosystem Map, Process Architecture or the gallery.
Everything a client needs is exported from this package, including the theme
generator (`generatePalette`, `THEME_PRESETS`) and the icon keys.

> **Import only from `@agile-infographics/value-chain-capabilities`.** Don't
> import `@agile-infographics/core` directly. It is a dependency of this
> package, not of your project, so a strict package manager (pnpm, Yarn PnP)
> won't let your code reach it.

## Install

```bash
npm install @agile-infographics/value-chain-capabilities     # npm
pnpm add @agile-infographics/value-chain-capabilities        # pnpm
```

- **Peer dependencies:** `react` and `react-dom` 19.
- **Bundler:** you need one that handles CSS imports (Vite, webpack, Next.js
  and so on). Styles load automatically.
- **Before the package is on a registry:** install the packed tarballs (see
  the repository README, "Distribution").

| Import path | Contents |
|---|---|
| `@agile-infographics/value-chain-capabilities` | Everything: editor, renderer, data model, validation, theme |
| `@agile-infographics/value-chain-capabilities/renderer` | Display only: `ValueChainCapabilities`, data model, validation and theme. No editor code is bundled. |
| `@agile-infographics/value-chain-capabilities/style.css` | The package's CSS. It loads automatically, so an explicit import is optional. |

## Display a value chain

```tsx
import { ValueChainCapabilities, type ValueChainInput } from "@agile-infographics/value-chain-capabilities/renderer";

const data: ValueChainInput = {
  title: "Customer service value chain",
  subtitle: "How we turn enquiries into resolved, satisfied customers.",
  stages: [
    {
      id: "listen",
      title: "Listen",
      icon: "chat",
      capabilities: [
        { id: "channels", title: "Omnichannel contact", description: "Phone, chat and email in one queue." },
        { id: "insight", title: "Voice of the customer", owner: "Insight team", status: "developing" },
      ],
    },
    { id: "resolve", title: "Resolve", icon: "checkCircle", capabilities: [{ id: "kb", title: "Knowledge management" }] },
    { id: "learn", title: "Learn & improve", icon: "trendChart", color: "#a3222c", capabilities: [] },
  ],
};

export function ValueChainPage() {
  return <ValueChainCapabilities data={data} appearance={{ base: "#0f766e" }} />;
}
```

| Prop | Type | |
|---|---|---|
| `data` | `ValueChainInput` | The content. It is validated and completed with `normalizeValueChain()`. If it can't be used, an accessible error message is shown instead. |
| `appearance?` | `Partial<ValueChainAppearance>` | Look and options (see [Customisation](#customisation)). |
| `theme?` | `Partial<ValueChainTheme>` | Final colour overrides on top of the generated theme. |
| `limits?` | `ValueChainLimits` | Counts and field lengths. Default: `DEFAULT_VALUE_CHAIN_LIMITS`. |
| `layout?` / `onLayoutChange?` | `"horizontal" \| "vertical"` / `(layout) => void` | Controlled layout. Omit both to let the component manage it; it opens in `appearance.defaultLayout` (`"horizontal"`). |
| `showLayoutSwitch?` | `boolean` | Show the Horizontal / Vertical buttons (default `true`). |
| `selection?` / `onSelect?` | `{ stageId, capabilityId }` / `(selection) => void` | Controlled selection. Omit both to let the component manage it. |

What a viewer can do:
- **Switch layouts** with the two buttons beside the title. They are ordinary
  buttons with a pressed state, so they work with the keyboard and screen
  readers.
- **Select** a stage (click, tap, <kbd>Enter</kbd> or <kbd>Space</kbd>) to
  highlight it and its capabilities; the others are dimmed. Selecting a
  capability highlights that card. Selecting again, clicking an empty area or
  pressing <kbd>Esc</kbd> clears the selection.
- **Move around:** <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd>,
  <kbd>Home</kbd> and <kbd>End</kbd> move between stages, or between
  capabilities.
- **Open links:** external links open in a new tab with `noopener`.
- **Screen readers:** each stage's capabilities are a labelled list, stage
  buttons say "stage 2 of 6, 4 capabilities", and layout and selection changes
  are announced. When a short label replaces a long stage title on narrow
  screens, the full title is still read out.

## Editable infographic

```tsx
import { ValueChainCapabilitiesEditor, DEFAULT_VALUE_CHAIN } from "@agile-infographics/value-chain-capabilities";

<ValueChainCapabilitiesEditor
  defaultData={DEFAULT_VALUE_CHAIN}           // or your own ValueChainInput
  storageKey="client-x.value-chain"           // appearance: "client-x.value-chain.appearance"
  defaultAppearance={{ base: "#1f4670" }}
  onChange={(data) => saveSomewhere(data)}    // optional: also persist elsewhere
/>
```

- **In place:** click any title, description, row header, kicker or the
  introduction to edit it. Stage and capability titles can't be left empty.
- **Stages:** each stage has controls to move it earlier or later, add a stage
  after it, or delete it (with its capabilities). **Add stage** in the toolbar
  appends one. A stage's capabilities always move with it.
- **Capabilities:** each card has controls to move it up or down, move it to
  the previous or next stage, add a capability after it, or delete it. Each
  stage ends with an **Add capability** slot. The inspector's **Stage** field
  moves a capability to any stage.
- **Undo:** every change can be undone with **Undo** in the toolbar or
  <kbd>Ctrl</kbd> + <kbd>Z</kbd> outside a text field. That covers text, moves,
  deletions, imports and Reset. Typing in one field counts as one change, and
  deletions also show an Undo toast.
- **Inspector:** selecting an item opens its fields:
  - a **stage** has a short label (used on narrow screens), colour (or the
    theme colour), icon (or none), category, tags, details and links;
  - a **capability** has its stage, code, owner or responsible role, status
    (established, in development, planned, gap), icon, category, tags,
    details and links;
  - details are `Name: value` lines and links are `Label | URL` lines. Unsafe
    links are flagged and never saved.
- **Appearance panel** (see below), **JSON import / export** (validated, with
  every correction listed; Download JSON), and **Reset to default** (asks for
  a second click).
- **Read-only:** `readOnly` renders the stored infographic with no editing
  controls. The layout switch still works.
- **Persistence:** content and appearance are saved in Local Storage under
  `storageKey` and `${storageKey}.appearance`, and validated on load. Invalid
  or corrupt data falls back to `defaultData`. The current layout is not
  stored: a new instance opens in the appearance's opening layout.

## Data model

```ts
interface ValueChainInput {
  version?: 1;
  kicker?: string;              // small uppercase line above the title
  title?: string;
  subtitle?: string;            // introduction under the title
  stagesLabel?: string;         // row header, default "Value chain"
  capabilitiesLabel?: string;   // row header, default "Capabilities"
  stages: StageInput[];         // in display order, 1–12
}

interface StageInput {
  id: string;                   // unique across stages and capabilities
  title: string;
  description?: string;
  shortLabel?: string;          // shown instead of the title in tight columns
  icon?: IconKey | null;
  color?: string | null;        // #rrggbb; null = the theme colour for its position
  category?: string;
  tags?: string[];              // up to 8
  metadata?: Record<string, string>;   // up to 12 "details"
  links?: { label?: string; href: string }[];   // up to 5
  capabilities?: CapabilityInput[];    // 0–24
}

interface CapabilityInput {
  id: string;
  title: string;
  description?: string;
  code?: string;                // for example "C-04"
  icon?: IconKey | null;
  category?: string;
  owner?: string;               // owner or responsible role
  status?: "" | "established" | "developing" | "planned" | "gap";
  tags?: string[];
  metadata?: Record<string, string>;
  links?: { label?: string; href: string }[];
}
```

- **Order** is the order of the `stages` and `capabilities` arrays; there is no
  separate position field to keep in sync.
- **Validation:** `normalizeValueChain(data)` returns `{ data, issues }`.
  - **Errors** (no data): not an object, an unsupported version, stages or
    capabilities that are not lists, and counts outside the limits.
  - **Warnings** (corrected): missing or duplicate ids (made unique across
    stages and capabilities), text over its length limit, unknown icons and
    statuses, invalid colours, duplicate tags, non-text details, and links
    other than http(s), mailto, `/path` or `#anchor`.
- **Helpers:** `validateValueChain`, `parseValueChain` (null on errors),
  `findCapability`, `resolveSelection`, `countCapabilities` and
  `horizontalColumns` (the balanced wrapping rule).

## Customisation

```ts
interface ValueChainAppearance {
  version: 1;
  base: string;                          // primary colour → generated palette
  preset: string | null;
  secondary: string | null;              // title rule, accents, status chips; null = derived
  scheme: "light" | "dark";              // default "light"
  overrides: Partial<Record<"background" | "surface" | "heading" | "text" | "accent"
                          | "header" | "stageFrom" | "stageTo", string>>;
  typography: { scale: 0.9 | 1 | 1.1 | 1.2; titleWeight: 600 | 700 | 800 };
  stageColoring: "progressive" | "uniform";   // ramp from first to last stage colour, or one colour
  stageShape: "chevron" | "block";
  cardStyle: "column" | "accent" | "filled" | "outline";   // "column": first card capped in the stage colour
  radius: "square" | "soft" | "round";
  density: "compact" | "comfortable" | "spacious";
  showIcons: boolean;
  showStageDescriptions: boolean;        // under each chevron (Horizontal) / inside the stage (Vertical)
  showCapabilityDescriptions: boolean;
  showDetails: boolean;                  // owner, status, category, tags, details, links on cards
  showRowHeaders: boolean;
  showNumbers: boolean;                  // 01, 02, … on the stages
  defaultLayout: "horizontal" | "vertical";   // the layout a new instance opens in
  columnWidth: "narrow" | "standard" | "wide";   // Horizontal: minimum column width before wrapping
  verticalCards: "grid" | "list";        // Vertical: capabilities side by side, or one per line
}
```

- **Theme generation:** `paletteToValueChainTheme(generatePalette(base), { secondary, scheme, overrides })`
  maps the shared palette onto `--vcc-*` CSS variables.
  - Text you haven't overridden is re-checked for contrast.
  - Theme-generated stage colours are darkened just enough for white labels
    to reach 4.5:1 (`stageNodeColors`). A custom stage colour is kept as chosen
    and gets the more readable of white and dark text.
  - `checkValueChainContrast(theme, stages)` lists the key pairs, including
    every stage colour. The editor shows a warning when a pair falls below
    4.5:1.
- **Appearance never changes the data:** it is stored separately, and
  **Reset appearance** keeps the content.
- **Responsive:**
  - Horizontal measures its own width. All stages share one row while each
    column has room; otherwise they wrap onto balanced rows, and the row
    headers give way.
  - Container queries switch to short stage labels in tight columns and to
    the single-column Vertical arrangement in narrow containers.

## Using it without the other components

The package has these dependencies:
- `dependencies`: `@agile-infographics/core` only
- `peerDependencies`: `react` and `react-dom`

It was checked from packed tarballs in a client that installed only this
package, using:
- the npm default layout
- a strict, pnpm-like layout (`npm --install-strategy=linked`)

Results:
- Both layouts type-check and build the editor and the display-only entry.
- The display-only bundle contains no editor code.
- Neither bundle contains code from another component.

## Development

- **Preview:** run `npm run dev` at the repository root, then open
  http://localhost:5173/#/value-chain-capabilities. The page has an Edit /
  Display toggle, and both layouts are available in each.
- **Build:** run `npm run build -w @agile-infographics/value-chain-capabilities`
  (build core first).
- **Tests:** `npm test` runs the browser suites `value-chain-capabilities` and
  `value-chain-capabilities-theme` along with the other components' suites.
