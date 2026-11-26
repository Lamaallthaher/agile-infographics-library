import { DEFAULT_PRIMARY, isIconKey, newId, normalizeHex, type IconKey } from "@agile-infographics/core";
import type {
  Capability,
  CapabilityStatus,
  Link,
  Metadata,
  Stage,
  ValueChainAppearance,
  ValueChainData,
  ValueChainLayout,
  ValueChainLimits,
  ValueChainOverrideKey,
  ValueChainOverrides,
  ValueChainSelection,
} from "./types";

/**
 * Validation, normalisation and helpers for the Value Chain & Capabilities
 * infographic. Pure functions with no DOM access: used by the renderer (client
 * data), the editor (storage, JSON import) and by clients checking their data.
 */

export const DEFAULT_VALUE_CHAIN_LIMITS: ValueChainLimits = {
  minStages: 1,
  maxStages: 12,
  maxCapabilities: 24,
  maxTags: 8,
  maxMetadata: 12,
  maxLinks: 5,
  maxLength: {
    kicker: 80,
    title: 120,
    subtitle: 320,
    rowLabel: 40,
    stageTitle: 80,
    shortLabel: 24,
    stageDescription: 280,
    capabilityTitle: 90,
    capabilityDescription: 400,
    code: 16,
    category: 40,
    owner: 80,
    tag: 24,
    metaKey: 40,
    metaValue: 160,
    linkLabel: 60,
    href: 500,
  },
};

export const CAPABILITY_STATUSES: readonly CapabilityStatus[] = ["", "established", "developing", "planned", "gap"];
export const STATUS_LABELS: Record<CapabilityStatus, string> = { "": "No status", established: "Established", developing: "In development", planned: "Planned", gap: "Gap" };
export const LAYOUTS: readonly ValueChainLayout[] = ["horizontal", "vertical"];
export const LAYOUT_LABELS: Record<ValueChainLayout, string> = { horizontal: "Horizontal", vertical: "Vertical" };
export const DEFAULT_STAGES_LABEL = "Value chain";
export const DEFAULT_CAPABILITIES_LABEL = "Capabilities";

export interface ValueChainIssue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export interface NormalizeResult {
  data: ValueChainData | null;
  issues: ValueChainIssue[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Links allowed: http(s), mailto, absolute paths and #fragments (never javascript: and the like). */
export function isSafeHref(value: string): boolean {
  const v = value.trim();
  if (!v || /[\s\u0000-\u001f]/.test(v)) return false;
  return /^(https?:\/\/[^/]|mailto:[^/]|\/(?!\/)|#)/i.test(v);
}

/**
 * Checks and completes client data: optional fields get defaults, ids are made
 * unique across stages and capabilities, long text is shortened, unknown values
 * and unsafe links are dropped. Each correction is a warning; structural
 * problems (wrong types, counts outside the limits) are errors and return no data.
 */
export function normalizeValueChain(raw: unknown, limits: ValueChainLimits = DEFAULT_VALUE_CHAIN_LIMITS): NormalizeResult {
  const issues: ValueChainIssue[] = [];
  const L = limits.maxLength;
  const fail = (path: string, message: string): NormalizeResult => {
    issues.push({ level: "error", path, message });
    return { data: null, issues };
  };
  const warn = (path: string, message: string) => issues.push({ level: "warning", path, message });
  const ids = new Set<string>();

  const text = (v: unknown, max: number, path: string, required = false): string => {
    if (v === undefined || v === null) {
      if (required) warn(path, "missing; left empty");
      return "";
    }
    if (typeof v !== "string") {
      warn(path, "is not text; ignored");
      return "";
    }
    if (v.length > max) {
      warn(path, `longer than ${max} characters; shortened`);
      return v.slice(0, max);
    }
    return v;
  };
  const uniqueId = (v: unknown, prefix: string, path: string): string => {
    let id = typeof v === "string" ? v.trim().slice(0, 64) : "";
    if (!id) {
      id = newId(prefix, ids);
      warn(path, `missing id; "${id}" assigned`);
    } else if (ids.has(id)) {
      const next = newId(prefix, ids);
      warn(path, `duplicate id "${id}"; "${next}" assigned`);
      id = next;
    }
    ids.add(id);
    return id;
  };
  const icon = (v: unknown, path: string): IconKey | null => {
    if (v === undefined || v === null || v === "") return null;
    if (isIconKey(v)) return v;
    warn(path, `unknown icon "${String(v)}"; removed`);
    return null;
  };
  const tags = (v: unknown, path: string): string[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      warn(path, "tags must be a list; ignored");
      return [];
    }
    let out = [...new Set(v.filter((t): t is string => typeof t === "string" && t.trim() !== "").map((t) => t.trim().slice(0, L.tag)))];
    if (out.length > limits.maxTags) {
      warn(path, `more than ${limits.maxTags} tags; the rest were removed`);
      out = out.slice(0, limits.maxTags);
    }
    return out;
  };
  const metadata = (v: unknown, path: string): Metadata => {
    if (v === undefined || v === null) return {};
    if (!isObj(v)) {
      warn(path, "details must be an object of text values; ignored");
      return {};
    }
    const out: Metadata = {};
    for (const [k, val] of Object.entries(v)) {
      const key = k.trim().slice(0, L.metaKey);
      if (!key) continue;
      if (typeof val !== "string" && typeof val !== "number" && typeof val !== "boolean") {
        warn(`${path}.${k}`, "is not text; ignored");
        continue;
      }
      if (Object.keys(out).length >= limits.maxMetadata) {
        warn(path, `more than ${limits.maxMetadata} details; the rest were removed`);
        break;
      }
      out[key] = String(val).slice(0, L.metaValue);
    }
    return out;
  };
  const links = (v: unknown, path: string): Link[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      warn(path, "links must be a list; ignored");
      return [];
    }
    const out: Link[] = [];
    v.forEach((l, i) => {
      const lp = `${path}[${i}]`;
      const href = isObj(l) && typeof l.href === "string" ? l.href.trim().slice(0, L.href) : "";
      if (!href || !isSafeHref(href)) return void warn(`${lp}.href`, "only http(s), mailto, /path and #fragment links are allowed; removed");
      if (out.length >= limits.maxLinks) return void warn(path, `more than ${limits.maxLinks} links; the rest were removed`);
      out.push({ label: text((l as Obj).label, L.linkLabel, `${lp}.label`).trim(), href });
    });
    return out;
  };

  if (!isObj(raw)) return fail("", "the data must be an object");
  if (raw.version !== undefined && raw.version !== 1) return fail("version", `unsupported version ${String(raw.version)} (expected 1)`);
  if (!Array.isArray(raw.stages)) return fail("stages", "stages must be a list");
  if (raw.stages.length < limits.minStages || raw.stages.length > limits.maxStages) {
    return fail("stages", `${raw.stages.length} stages; between ${limits.minStages} and ${limits.maxStages} are supported`);
  }

  const stages: Stage[] = [];
  for (let si = 0; si < raw.stages.length; si++) {
    const s = raw.stages[si];
    const sp = `stages[${si}]`;
    if (!isObj(s)) return fail(sp, "each stage must be an object");
    let rawCaps: unknown[] = [];
    if (s.capabilities !== undefined && s.capabilities !== null) {
      if (!Array.isArray(s.capabilities)) return fail(`${sp}.capabilities`, "capabilities must be a list");
      if (s.capabilities.length > limits.maxCapabilities) return fail(`${sp}.capabilities`, `${s.capabilities.length} capabilities; at most ${limits.maxCapabilities} per stage are supported`);
      rawCaps = s.capabilities;
    }
    const id = uniqueId(s.id, "st", `${sp}.id`);
    let color: string | null = null;
    if (s.color !== undefined && s.color !== null && s.color !== "") {
      color = typeof s.color === "string" ? normalizeHex(s.color) : null;
      if (!color) warn(`${sp}.color`, `"${String(s.color)}" is not a HEX colour; the theme colour is used`);
    }
    const capabilities: Capability[] = [];
    for (let ci = 0; ci < rawCaps.length; ci++) {
      const c = rawCaps[ci];
      const cp = `${sp}.capabilities[${ci}]`;
      if (!isObj(c)) return fail(cp, "each capability must be an object");
      let status: CapabilityStatus = "";
      if (c.status !== undefined && c.status !== null && c.status !== "") {
        if (CAPABILITY_STATUSES.includes(c.status as CapabilityStatus)) status = c.status as CapabilityStatus;
        else warn(`${cp}.status`, `unknown status "${String(c.status)}"; removed`);
      }
      capabilities.push({
        id: uniqueId(c.id, "cap", `${cp}.id`),
        title: text(c.title, L.capabilityTitle, `${cp}.title`, true),
        description: text(c.description, L.capabilityDescription, `${cp}.description`),
        code: text(c.code, L.code, `${cp}.code`).trim(),
        icon: icon(c.icon, `${cp}.icon`),
        category: text(c.category, L.category, `${cp}.category`).trim(),
        owner: text(c.owner, L.owner, `${cp}.owner`).trim(),
        status,
        tags: tags(c.tags, `${cp}.tags`),
        metadata: metadata(c.metadata, `${cp}.metadata`),
        links: links(c.links, `${cp}.links`),
      });
    }
    stages.push({
      id,
      title: text(s.title, L.stageTitle, `${sp}.title`, true),
      description: text(s.description, L.stageDescription, `${sp}.description`),
      shortLabel: text(s.shortLabel, L.shortLabel, `${sp}.shortLabel`).trim(),
      icon: icon(s.icon, `${sp}.icon`),
      color,
      category: text(s.category, L.category, `${sp}.category`).trim(),
      tags: tags(s.tags, `${sp}.tags`),
      metadata: metadata(s.metadata, `${sp}.metadata`),
      links: links(s.links, `${sp}.links`),
      capabilities,
    });
  }

  const label = (v: unknown, key: string, fb: string) => (v === undefined || v === null ? fb : text(v, L.rowLabel, key));
  return {
    data: {
      version: 1,
      kicker: text(raw.kicker, L.kicker, "kicker"),
      title: text(raw.title, L.title, "title"),
      subtitle: text(raw.subtitle, L.subtitle, "subtitle"),
      stagesLabel: label(raw.stagesLabel, "stagesLabel", DEFAULT_STAGES_LABEL),
      capabilitiesLabel: label(raw.capabilitiesLabel, "capabilitiesLabel", DEFAULT_CAPABILITIES_LABEL),
      stages,
    },
    issues,
  };
}

export function validateValueChain(raw: unknown, limits: ValueChainLimits = DEFAULT_VALUE_CHAIN_LIMITS): ValueChainIssue[] {
  return normalizeValueChain(raw, limits).issues;
}

/** Normalised data, or null when the data has errors (used for Local Storage). */
export function parseValueChain(raw: unknown, limits: ValueChainLimits = DEFAULT_VALUE_CHAIN_LIMITS): ValueChainData | null {
  return normalizeValueChain(raw, limits).data;
}

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

export const EMPTY_SELECTION: ValueChainSelection = { stageId: null, capabilityId: null };

export interface FoundCapability {
  stage: Stage;
  stageIndex: number;
  capability: Capability;
  index: number;
}

export function findCapability(data: ValueChainData, id: string): FoundCapability | null {
  for (const [stageIndex, stage] of data.stages.entries()) {
    const index = stage.capabilities.findIndex((c) => c.id === id);
    if (index >= 0) return { stage, stageIndex, capability: stage.capabilities[index], index };
  }
  return null;
}

/** Makes a selection consistent with the data: unknown ids are dropped; a capability selects its stage. */
export function resolveSelection(data: ValueChainData, sel: Partial<ValueChainSelection> | null | undefined): ValueChainSelection {
  const cap = sel?.capabilityId ? findCapability(data, sel.capabilityId) : null;
  if (cap) return { stageId: cap.stage.id, capabilityId: cap.capability.id };
  const stage = data.stages.find((s) => s.id === sel?.stageId);
  return { stageId: stage?.id ?? null, capabilityId: null };
}

export function countCapabilities(data: ValueChainData): number {
  return data.stages.reduce((n, s) => n + s.capabilities.length, 0);
}

/**
 * Columns per row of the horizontal layout. All stages share one row while
 * each column stays at least `minColumn` wide; otherwise the stages wrap onto
 * balanced rows (5 stages on 3 columns → 3 + 2, never 4 + 1).
 */
export function horizontalColumns(stageCount: number, available: number, minColumn: number): number {
  if (stageCount <= 1) return 1;
  const fit = Math.max(1, Math.floor(available / minColumn));
  if (fit >= stageCount) return stageCount;
  const rows = Math.ceil(stageCount / fit);
  return Math.ceil(stageCount / rows);
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export const VALUE_CHAIN_OVERRIDE_KEYS: readonly ValueChainOverrideKey[] = ["background", "surface", "heading", "text", "accent", "header", "stageFrom", "stageTo"];

export const VALUE_CHAIN_OVERRIDE_LABELS: Record<ValueChainOverrideKey, string> = {
  background: "Background",
  surface: "Capability cards",
  heading: "Headings",
  text: "Body text",
  accent: "Accent",
  header: "Row headers",
  stageFrom: "First stage",
  stageTo: "Last stage",
};

export const TYPE_SCALES = [
  { value: 0.9, label: "S" },
  { value: 1, label: "M" },
  { value: 1.1, label: "L" },
  { value: 1.2, label: "XL" },
] as const;

export const TITLE_WEIGHTS = [
  { value: 600, label: "Semibold" },
  { value: 700, label: "Bold" },
  { value: 800, label: "Heavy" },
] as const;

/** Minimum column width (em) per `columnWidth` option. */
export const COLUMN_WIDTHS = { narrow: 9, standard: 10.5, wide: 13 } as const;

export const DEFAULT_VALUE_CHAIN_APPEARANCE: ValueChainAppearance = {
  version: 1,
  base: DEFAULT_PRIMARY,
  preset: "navy",
  secondary: null,
  scheme: "light",
  overrides: {},
  typography: { scale: 1, titleWeight: 700 },
  stageColoring: "progressive",
  stageShape: "chevron",
  cardStyle: "column",
  radius: "soft",
  density: "comfortable",
  showIcons: true,
  showStageDescriptions: false,
  showCapabilityDescriptions: true,
  showDetails: true,
  showRowHeaders: true,
  showNumbers: false,
  defaultLayout: "horizontal",
  columnWidth: "standard",
  verticalCards: "grid",
};

/** Completes a partial appearance (client props) with defaults; invalid values fall back. */
export function resolveAppearance(input: Partial<ValueChainAppearance> | undefined, fallback: ValueChainAppearance = DEFAULT_VALUE_CHAIN_APPEARANCE): ValueChainAppearance {
  return parseAppearance({ ...fallback, ...input, version: 1, typography: { ...fallback.typography, ...input?.typography } }, fallback) ?? fallback;
}

export function parseAppearance(raw: unknown, fallback: ValueChainAppearance = DEFAULT_VALUE_CHAIN_APPEARANCE): ValueChainAppearance | null {
  if (!isObj(raw) || raw.version !== 1) return null;
  const base = typeof raw.base === "string" ? normalizeHex(raw.base) : null;
  if (!base) return null;
  const pick = <T extends string | number | boolean>(v: unknown, options: readonly T[], fb: T): T => (options.includes(v as T) ? (v as T) : fb);
  const bool = (v: unknown, fb: boolean) => pick(v, [true, false] as const, fb);
  const overrides: ValueChainOverrides = {};
  if (isObj(raw.overrides)) {
    for (const key of VALUE_CHAIN_OVERRIDE_KEYS) {
      const v = raw.overrides[key];
      const n = typeof v === "string" ? normalizeHex(v) : null;
      if (n) overrides[key] = n;
    }
  }
  const t = isObj(raw.typography) ? raw.typography : {};
  return {
    version: 1,
    base,
    preset: typeof raw.preset === "string" ? raw.preset : null,
    secondary: typeof raw.secondary === "string" ? normalizeHex(raw.secondary) : null,
    scheme: pick(raw.scheme, ["light", "dark"] as const, fallback.scheme),
    overrides,
    typography: {
      scale: pick(t.scale, TYPE_SCALES.map((s) => s.value), fallback.typography.scale),
      titleWeight: pick(t.titleWeight, TITLE_WEIGHTS.map((w) => w.value), fallback.typography.titleWeight),
    },
    stageColoring: pick(raw.stageColoring, ["progressive", "uniform"] as const, fallback.stageColoring),
    stageShape: pick(raw.stageShape, ["chevron", "block"] as const, fallback.stageShape),
    cardStyle: pick(raw.cardStyle, ["column", "accent", "filled", "outline"] as const, fallback.cardStyle),
    radius: pick(raw.radius, ["square", "soft", "round"] as const, fallback.radius),
    density: pick(raw.density, ["compact", "comfortable", "spacious"] as const, fallback.density),
    showIcons: bool(raw.showIcons, fallback.showIcons),
    showStageDescriptions: bool(raw.showStageDescriptions, fallback.showStageDescriptions),
    showCapabilityDescriptions: bool(raw.showCapabilityDescriptions, fallback.showCapabilityDescriptions),
    showDetails: bool(raw.showDetails, fallback.showDetails),
    showRowHeaders: bool(raw.showRowHeaders, fallback.showRowHeaders),
    showNumbers: bool(raw.showNumbers, fallback.showNumbers),
    defaultLayout: pick(raw.defaultLayout, LAYOUTS, fallback.defaultLayout),
    columnWidth: pick(raw.columnWidth, ["narrow", "standard", "wide"] as const, fallback.columnWidth),
    verticalCards: pick(raw.verticalCards, ["grid", "list"] as const, fallback.verticalCards),
  };
}
