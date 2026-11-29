import type { ReactNode } from "react";

/**
 * Data model of the Responsibility Matrix (RACI) infographic.
 *
 *   Role       a column: a person, team or body that takes part in the work
 *   Section    a group of activities, usually a process ("1.1 Plan the year")
 *   Activity   a row: a piece of work inside a section
 *   Code       what a role does for an activity (R, A, C, I, A/R… configurable)
 *
 * Each activity maps role ids to code ids, so a cell holds at most one code and
 * nothing depends on column positions. The order of every list is its display
 * order. Plain, JSON-serialisable data with no built-in wording. Two shapes:
 * - `ResponsibilityMatrixInput`: what a client writes (optional fields may be left out).
 * - `ResponsibilityMatrixData`: the complete form after `normalizeResponsibilityMatrix()`.
 */

/**
 * The meaning of a code, used for the assignment checks (exactly one
 * accountable role per activity, at least one responsible role…). A code may
 * carry several meanings: "A/R" is one role that is both accountable and
 * responsible. Codes without a meaning (for example "S" for Support) are shown
 * but not checked.
 */
export type CodeMeaning = "responsible" | "accountable" | "consulted" | "informed";

export interface ResponsibilityCodeInput {
  /** Short text shown in the cells and used in the data, for example "R" or "A/R" (1–4 characters). */
  id: string;
  /** Full name, for example "Responsible": the legend and the accessible name of every cell. */
  label: string;
  /** What the code means in this organisation (shown in the legend's tooltip and to screen readers). */
  description?: string;
  means?: CodeMeaning[];
  /** Custom chip colour (#rrggbb); null = the theme colour for the code's main meaning. */
  color?: string | null;
}
export type ResponsibilityCode = Required<ResponsibilityCodeInput>;

export interface RoleInput {
  id: string;
  /** Full name, shown in the column header. */
  name: string;
  /** Shorter name for the role filter and narrow columns, for example "QA" for "Quality Assurance". */
  shortName?: string;
  description?: string;
  /** Department or group. Consecutive roles with the same group share a header above their columns. */
  group?: string;
}
export type Role = Required<RoleInput>;

/** Role id → code id. Roles left out (or mapped to "") have no part in the activity. */
export type Assignments = Record<string, string>;

export interface ActivityInput {
  id: string;
  name: string;
  description?: string;
  /** Reference shown in the first column (for example "1.1.3"); empty = the section's reference. */
  reference?: string;
  assignments?: Assignments;
}
export type Activity = Required<ActivityInput>;

export interface SectionInput {
  id: string;
  /** For example a process name: "Develop the annual plan". */
  name: string;
  /** For example a process number: "1.1". Shown before the name and in the activity rows. */
  reference?: string;
  description?: string;
  activities?: ActivityInput[];
}
export type Section = Required<Omit<SectionInput, "activities">> & { activities: Activity[] };

export interface ResponsibilityMatrixInput {
  version?: 1;
  /** Small uppercase line above the title. */
  kicker?: string;
  title?: string;
  /** Introductory sentence under the title. */
  subtitle?: string;
  /** Header of the reference column (default "Ref."). */
  referenceLabel?: string;
  /** Header of the activity column (default "Activity"). */
  activityLabel?: string;
  /** What a section is called, singular and plural (default "Section" / "Sections"; for example "Process" / "Processes"). */
  sectionLabel?: string;
  sectionsLabel?: string;
  /** The columns, in display order. */
  roles: RoleInput[];
  /** The codes that may appear in the cells; omitted = R, A, C, I and A/R (`DEFAULT_RESPONSIBILITY_CODES`). */
  codes?: ResponsibilityCodeInput[];
  /** The rows, grouped, in display order. */
  sections: SectionInput[];
}

export interface ResponsibilityMatrixData {
  version: 1;
  kicker: string;
  title: string;
  subtitle: string;
  referenceLabel: string;
  activityLabel: string;
  sectionLabel: string;
  sectionsLabel: string;
  roles: Role[];
  codes: ResponsibilityCode[];
  sections: Section[];
}

export interface ResponsibilityMatrixLimits {
  minRoles: number;
  maxRoles: number;
  minSections: number;
  maxSections: number;
  maxActivitiesPerSection: number;
  maxActivities: number;
  maxCodes: number;
  maxLength: {
    kicker: number;
    title: number;
    subtitle: number;
    columnLabel: number;
    roleName: number;
    shortName: number;
    roleDescription: number;
    group: number;
    sectionName: number;
    sectionDescription: number;
    reference: number;
    activityName: number;
    activityDescription: number;
    codeId: number;
    codeLabel: number;
    codeDescription: number;
  };
}

/** What the viewer has narrowed the matrix to. Every part is optional and combinable. */
export interface MatrixFilters {
  /** Highlighted role: its column is emphasised and activities it has no part in are dimmed. */
  roleId: string | null;
  /** With a highlighted role: hide (instead of dim) the activities it has no part in. */
  onlyRole: boolean;
  /** One section only; null = all sections. */
  sectionId: string | null;
  /** Text search over activity and section names, descriptions and references. */
  query: string;
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export type ColorScheme = "light" | "dark";
export type Density = "compact" | "comfortable" | "spacious";
export type ChipShape = "pill" | "rounded" | "square";
/** Horizontal rules between rows only, or a full grid. */
export type GridLines = "rows" | "grid";
/** On narrow screens: one card per activity, or the table scrolled sideways. */
export type NarrowView = "cards" | "table";
/** Role column headers with the full name or the short name. */
export type RoleHeader = "full" | "short";

export type MatrixOverrideKey = "background" | "heading" | "text" | "header" | "section" | "highlight" | "accountable" | "responsible" | "consulted" | "informed";
export type MatrixOverrides = Partial<Record<MatrixOverrideKey, string>>;

export interface ResponsibilityMatrixAppearance {
  version: 1;
  base: string;
  preset: string | null;
  /** Title rule and the accountable code colour; null = derived from the primary. */
  secondary: string | null;
  scheme: ColorScheme;
  overrides: MatrixOverrides;
  typography: { scale: number; titleWeight: number };
  density: Density;
  chipShape: ChipShape;
  gridLines: GridLines;
  narrowView: NarrowView;
  roleHeader: RoleHeader;
  showReference: boolean;
  showDescriptions: boolean;
  showLegend: boolean;
  /** Totals and per-role counts. */
  showSummary: boolean;
  /** Assignment checks (missing or several accountable roles…). */
  showChecks: boolean;
  /** Role, process and search filters. */
  showFilters: boolean;
}

/** Every colour used by the component; each field becomes a --rm-* CSS variable. */
export interface ResponsibilityMatrixTheme {
  background: string;
  heading: string;
  subtitle: string;
  rule: string;
  surface: string;
  border: string;
  gridLine: string;
  text: string;
  textMuted: string;
  header: string;
  headerText: string;
  section: string;
  sectionText: string;
  highlight: string;
  highlightText: string;
  accent: string;
  focus: string;
  accountable: string;
  responsible: string;
  consulted: string;
  informed: string;
  fontFamily: string;
}

/* ---------------------------------------------------------------------------
 * Render slots (editing). Without slots the infographic is read-only.
 * ------------------------------------------------------------------------- */

export type FieldRef =
  | { kind: "title" | "subtitle" | "kicker" | "referenceLabel" | "activityLabel" }
  | { kind: "roleName"; id: string }
  | { kind: "sectionName" | "sectionReference"; id: string }
  | { kind: "activityName" | "activityDescription"; id: string };

export interface TextSlotProps {
  field: FieldRef;
  value: string;
  className: string;
  as: "h2" | "h3" | "p" | "span" | "div";
  placeholder: string;
  multiline?: boolean;
}

export interface CellSlotProps {
  activity: Activity;
  section: Section;
  role: Role;
  /** The current code id, or "". */
  value: string;
  /** The rendered chip for the current value (or nothing). */
  chip: ReactNode;
}

export interface ResponsibilityMatrixSlots {
  Text?: (props: TextSlotProps) => ReactNode;
  /** Replaces the content of a cell (the editor puts a code picker here). */
  cell?: (props: CellSlotProps) => ReactNode;
  /** Controls in a role column header (move, add, delete…). */
  roleToolbar?: (role: Role, index: number, count: number) => ReactNode;
  /** Controls on a section header row. */
  sectionToolbar?: (section: Section, index: number, count: number) => ReactNode;
  /** Controls on an activity row. */
  activityToolbar?: (activity: Activity, section: Section, index: number) => ReactNode;
  /** "Add activity" control at the end of a section. */
  addActivity?: (section: Section) => ReactNode;
  /** Called when the viewer clicks an activity or section row (the editor selects it for its inspector). */
  onPick?: (target: { kind: "role" | "section" | "activity"; id: string }) => void;
  /** Id of the item shown as selected (editor). */
  pickedId?: string | null;
}
