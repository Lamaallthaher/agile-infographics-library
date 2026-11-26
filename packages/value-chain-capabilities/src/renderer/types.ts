import type { ReactNode } from "react";
import type { IconKey } from "@agile-infographics/core";

/**
 * Data model of the Value Chain & Capabilities infographic.
 *
 *   Stage        a step of the value chain, shown left to right (or top to bottom)
 *   Capability   something the organisation must be able to do to deliver a stage
 *
 * Each stage holds its own capabilities, so they move with it when stages are
 * reordered. Plain, JSON-serialisable data with no built-in wording. Two shapes:
 * - `ValueChainInput`: what a client writes (optional fields may be left out).
 * - `ValueChainData`: the complete form after `normalizeValueChain()`.
 */

/** Maturity or delivery status of a capability. "" = no status shown. */
export type CapabilityStatus = "" | "established" | "developing" | "planned" | "gap";

/** A labelled link (http(s), mailto, an absolute path or a #fragment; other values are dropped). */
export interface LinkInput {
  label?: string;
  href: string;
}
export type Link = Required<LinkInput>;

/** Free key/value details shown on the card and in the inspector (for example "Maturity": "3"). */
export type Metadata = Record<string, string>;

export interface CapabilityInput {
  id: string;
  title: string;
  description?: string;
  /** Short reference code, for example "C-04". */
  code?: string;
  icon?: IconKey | null;
  category?: string;
  /** Owner or responsible role. */
  owner?: string;
  status?: CapabilityStatus;
  tags?: string[];
  metadata?: Metadata;
  links?: LinkInput[];
}

export interface StageInput {
  id: string;
  title: string;
  description?: string;
  /** Shorter title used where space is tight (narrow screens, inspector lists). */
  shortLabel?: string;
  icon?: IconKey | null;
  /** Custom colour (#rrggbb); null = the theme's colour for the stage's position. */
  color?: string | null;
  category?: string;
  tags?: string[];
  metadata?: Metadata;
  links?: LinkInput[];
  capabilities?: CapabilityInput[];
}

export interface ValueChainInput {
  version?: 1;
  /** Small uppercase line above the title. */
  kicker?: string;
  title?: string;
  /** Introductory sentence under the title. */
  subtitle?: string;
  /** Row header of the stages (default "Value chain"). */
  stagesLabel?: string;
  /** Row header of the capabilities (default "Capabilities"). */
  capabilitiesLabel?: string;
  /** In display order (left to right, or top to bottom). */
  stages: StageInput[];
}

/* ---- Complete forms ---- */
export type Capability = Required<Omit<CapabilityInput, "links">> & { links: Link[] };
export type Stage = Required<Omit<StageInput, "links" | "capabilities">> & { links: Link[]; capabilities: Capability[] };

export interface ValueChainData {
  version: 1;
  kicker: string;
  title: string;
  subtitle: string;
  stagesLabel: string;
  capabilitiesLabel: string;
  stages: Stage[];
}

export interface ValueChainLimits {
  minStages: number;
  maxStages: number;
  maxCapabilities: number;
  maxTags: number;
  maxMetadata: number;
  maxLinks: number;
  maxLength: {
    kicker: number;
    title: number;
    subtitle: number;
    rowLabel: number;
    stageTitle: number;
    shortLabel: number;
    stageDescription: number;
    capabilityTitle: number;
    capabilityDescription: number;
    code: number;
    category: number;
    owner: number;
    tag: number;
    metaKey: number;
    metaValue: number;
    linkLabel: number;
    href: number;
  };
}

/** The two arrangements of the same data. */
export type ValueChainLayout = "horizontal" | "vertical";

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export type ColorScheme = "light" | "dark";
/** "progressive": stages follow a ramp from the first to the last stage colour; "uniform": all use the first. */
export type StageColoring = "progressive" | "uniform";
export type StageShape = "chevron" | "block";
/**
 * "column": the first card of each column is capped in the stage colour (as in a
 * printed value chain); "accent": every card; "filled": tinted cards; "outline": bordered cards.
 */
export type CardStyle = "column" | "accent" | "filled" | "outline";
export type CornerRadius = "square" | "soft" | "round";
export type Density = "compact" | "comfortable" | "spacious";
/** Minimum width of a horizontal column before the stages wrap onto another row. */
export type ColumnWidth = "narrow" | "standard" | "wide";
/** How the capabilities of a stage are arranged in the vertical layout. */
export type VerticalCards = "grid" | "list";

export type ValueChainOverrideKey = "background" | "surface" | "heading" | "text" | "accent" | "stageFrom" | "stageTo" | "header";
export type ValueChainOverrides = Partial<Record<ValueChainOverrideKey, string>>;

export interface ValueChainAppearance {
  version: 1;
  base: string;
  preset: string | null;
  /** Accent rule, status chips and the last stage of the ramp; null = derived from the primary. */
  secondary: string | null;
  scheme: ColorScheme;
  overrides: ValueChainOverrides;
  typography: { scale: number; titleWeight: number };
  stageColoring: StageColoring;
  stageShape: StageShape;
  cardStyle: CardStyle;
  radius: CornerRadius;
  density: Density;
  showIcons: boolean;
  showStageDescriptions: boolean;
  showCapabilityDescriptions: boolean;
  /** Owner, status, category, tags, details and links on the cards. */
  showDetails: boolean;
  /** "Value chain" / "Capabilities" row headers. */
  showRowHeaders: boolean;
  showNumbers: boolean;
  /** The layout a new instance opens in. */
  defaultLayout: ValueChainLayout;
  columnWidth: ColumnWidth;
  verticalCards: VerticalCards;
}

/** Every colour used by the component; each field becomes a --vcc-* CSS variable. */
export interface ValueChainTheme {
  background: string;
  heading: string;
  subtitle: string;
  rule: string;
  surface: string;
  surfaceBorder: string;
  cardTitle: string;
  text: string;
  textMuted: string;
  accent: string;
  header: string;
  headerText: string;
  stageFrom: string;
  stageTo: string;
  empty: string;
  selected: string;
  focus: string;
  fontFamily: string;
}

/* ---------------------------------------------------------------------------
 * Render slots (editing). Without slots the infographic is read-only.
 * ------------------------------------------------------------------------- */

export type FieldRef =
  | { kind: "title" | "subtitle" | "kicker" | "stagesLabel" | "capabilitiesLabel" }
  | { kind: "stageTitle" | "stageDescription"; id: string }
  | { kind: "capabilityTitle" | "capabilityDescription"; id: string };

export interface TextSlotProps {
  field: FieldRef;
  value: string;
  className: string;
  as: "h2" | "h3" | "h4" | "p" | "span" | "div";
  placeholder: string;
  multiline?: boolean;
}

export interface ValueChainSlots {
  Text?: (props: TextSlotProps) => ReactNode;
  /** Controls on a stage (move, add after, delete…). */
  stageToolbar?: (stage: Stage, index: number, count: number) => ReactNode;
  /** Controls on a capability (move within / between stages, add after, delete…). */
  capabilityToolbar?: (stage: Stage, capability: Capability, index: number, stageIndex: number) => ReactNode;
  /** "Add capability" control at the end of a stage's capabilities. */
  addCapability?: (stage: Stage) => ReactNode;
}

/** What is selected: a stage, or a capability (with its stage). */
export interface ValueChainSelection {
  stageId: string | null;
  capabilityId: string | null;
}
