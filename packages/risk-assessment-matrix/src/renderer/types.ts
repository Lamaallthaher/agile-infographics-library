import type { ReactNode } from "react";

/**
 * Data model of the Risk Assessment Matrix.
 *
 *   Scale     an axis of the matrix (impact, likelihood): an ordered list of
 *             levels, lowest first; a rating is a level's position (1 = lowest)
 *   Method    how a score is calculated from impact and likelihood
 *   Severity  score bands (Very low … Critical), each with a colour and the
 *             action it requires
 *   Risk      an entry of the register, rated on both scales
 *
 * Plain, JSON-serialisable data with no built-in business wording. Two shapes:
 * - `RiskMatrixInput`: what a client writes (optional fields may be left out).
 * - `RiskMatrixData`: the complete form after `normalizeRiskMatrix()`.
 */

export interface ScaleLevelInput {
  /** For example "Unlikely" or "Major". */
  label: string;
  /** What the level means (shown in the heatmap's tooltips and to screen readers). */
  description?: string;
}
export type ScaleLevel = Required<ScaleLevelInput>;

/** Score = impact × likelihood ("product", the usual) or impact + likelihood ("sum"). */
export type ScoreMethod = "product" | "sum";

export interface SeverityLevelInput {
  id: string;
  /** For example "High". */
  label: string;
  /**
   * The lowest score in this level; the level ends where the next one starts.
   * Levels are listed from least to most severe with increasing `min`. The
   * first level always starts at the lowest possible score.
   */
  min: number;
  /** The required response, for example "Escalate and agree a mitigation plan". */
  action?: string;
  /** Custom colour (#rrggbb); null = the default soft colour for its position (green → red). */
  color?: string | null;
}
export type SeverityLevel = Required<SeverityLevelInput>;

export interface RiskInput {
  id: string;
  /** Displayed identifier, for example "R-07". */
  reference?: string;
  title: string;
  description?: string;
  category?: string;
  owner?: string;
  /** Position on the impact scale (1 = lowest); null or omitted = not rated yet. A level label is also accepted. */
  impact?: number | string | null;
  /** Position on the likelihood scale (1 = lowest); null or omitted = not rated yet. */
  likelihood?: number | string | null;
  /** Mitigation actions: a list, or one text with one action per line. */
  mitigation?: string[] | string;
}

export interface Risk {
  id: string;
  reference: string;
  title: string;
  description: string;
  category: string;
  owner: string;
  impact: number | null;
  likelihood: number | null;
  mitigation: string[];
}

/** Wording of the column headers and field names, so the matrix can follow any organisation's vocabulary. */
export interface RiskMatrixLabels {
  reference: string;
  risk: string;
  risks: string;
  impact: string;
  likelihood: string;
  score: string;
  severity: string;
  category: string;
  owner: string;
  mitigation: string;
  action: string;
}

export interface RiskMatrixInput {
  version?: 1;
  /** Small uppercase line above the title. */
  kicker?: string;
  title?: string;
  /** Introductory sentence under the title. */
  subtitle?: string;
  labels?: Partial<RiskMatrixLabels>;
  /** Impact levels, lowest first (default: 5 levels). Plain strings are accepted as labels. */
  impactScale?: (ScaleLevelInput | string)[];
  /** Likelihood levels, lowest first (default: 5 levels). */
  likelihoodScale?: (ScaleLevelInput | string)[];
  method?: ScoreMethod;
  /** Severity levels, least severe first (default: Very low, Low, Medium, High, Critical). */
  levels?: SeverityLevelInput[];
  risks: RiskInput[];
}

export interface RiskMatrixData {
  version: 1;
  kicker: string;
  title: string;
  subtitle: string;
  labels: RiskMatrixLabels;
  impactScale: ScaleLevel[];
  likelihoodScale: ScaleLevel[];
  method: ScoreMethod;
  levels: SeverityLevel[];
  risks: Risk[];
}

export interface RiskMatrixLimits {
  minScaleLevels: number;
  maxScaleLevels: number;
  minLevels: number;
  maxLevels: number;
  maxRisks: number;
  maxMitigations: number;
  maxLength: {
    kicker: number;
    title: number;
    subtitle: number;
    label: number;
    scaleLabel: number;
    scaleDescription: number;
    levelLabel: number;
    action: number;
    reference: number;
    riskTitle: number;
    riskDescription: number;
    category: number;
    owner: number;
    mitigation: number;
  };
}

/** A cell of the heatmap: a position on each scale. */
export interface MatrixCell {
  impact: number;
  likelihood: number;
}

/** What the viewer has narrowed the register to. Every part is optional and combinable. */
export interface RiskFilters {
  /** Text search over reference, title, description, category, owner and mitigation. */
  query: string;
  category: string | null;
  owner: string | null;
  /** Severity level id. */
  levelId: string | null;
  /** Only risks scoring at least this much. */
  minScore: number | null;
  /** One heatmap cell. */
  cell: MatrixCell | null;
}

export type SortKey = "order" | "reference" | "title" | "impact" | "likelihood" | "score";
export interface RiskSort {
  key: SortKey;
  dir: "asc" | "desc";
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export type Density = "compact" | "comfortable" | "spacious";
/** Heatmap and register side by side when there is room ("auto"), or always one above the other. */
export type MatrixLayout = "auto" | "stacked";
/** What each heatmap cell shows besides its colour. */
export type CellContent = "score" | "level" | "none";
/** On narrow screens: one card per risk, or the register table scrolled sideways. */
export type NarrowView = "cards" | "table";

export type RiskOverrideKey = "background" | "heading" | "text" | "accent";
export type RiskOverrides = Partial<Record<RiskOverrideKey, string>>;

export interface RiskMatrixAppearance {
  version: 1;
  /** Primary colour: accents, focus and selection (risk colours come from the severity levels). */
  base: string;
  preset: string | null;
  overrides: RiskOverrides;
  typography: { scale: number; titleWeight: number };
  density: Density;
  layout: MatrixLayout;
  narrowView: NarrowView;
  cellContent: CellContent;
  showHeatmap: boolean;
  showRegister: boolean;
  /** Number of risks in each heatmap cell. */
  showCounts: boolean;
  /** Total and distribution by severity. */
  showSummary: boolean;
  /** Severity levels with their score ranges and required actions. */
  showLevels: boolean;
  showFilters: boolean;
  showReference: boolean;
  showCategory: boolean;
  showOwner: boolean;
  /** Impact and likelihood columns in the register. */
  showRatings: boolean;
  /** Risk descriptions under the titles in the register. */
  showDescriptions: boolean;
}

/** Every colour of the frame; each field becomes a --ra-* CSS variable. Risk colours come from the severity levels. */
export interface RiskMatrixTheme {
  background: string;
  surface: string;
  heading: string;
  text: string;
  textMuted: string;
  border: string;
  gridLine: string;
  accent: string;
  accentText: string;
  focus: string;
  selected: string;
  selectedText: string;
  fontFamily: string;
}

/* ---------------------------------------------------------------------------
 * Render slots (editing). Without slots the matrix is read-only.
 * ------------------------------------------------------------------------- */

export type FieldRef = { kind: "title" | "subtitle" | "kicker" };

export interface TextSlotProps {
  field: FieldRef;
  value: string;
  className: string;
  as: "h2" | "h3" | "p" | "span" | "div";
  placeholder: string;
  multiline?: boolean;
}

export interface RiskMatrixSlots {
  Text?: (props: TextSlotProps) => ReactNode;
  /** Controls on a register row (move, add, delete…). */
  riskToolbar?: (risk: Risk, index: number, count: number) => ReactNode;
  /** "Add risk" control under the register. */
  addRisk?: () => ReactNode;
  /** Replaces the read-only details of the selected risk (the editor puts its form here). */
  details?: (risk: Risk) => ReactNode;
}
