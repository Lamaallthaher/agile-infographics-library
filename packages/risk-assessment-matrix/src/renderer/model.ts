import { DEFAULT_PRIMARY, newId, normalizeHex } from "@agile-infographics/core";
import type {
  MatrixCell,
  Risk,
  RiskFilters,
  RiskMatrixAppearance,
  RiskMatrixData,
  RiskMatrixLabels,
  RiskMatrixLimits,
  RiskOverrideKey,
  RiskOverrides,
  RiskSort,
  ScaleLevel,
  ScoreMethod,
  SeverityLevel,
} from "./types";

/**
 * Validation, normalisation, scoring, filtering and summaries for the Risk
 * Assessment Matrix. Pure functions with no DOM access: used by the renderer
 * (client data), the editor (storage, JSON import) and by clients checking or
 * scoring their own data.
 */

export const DEFAULT_RISK_LIMITS: RiskMatrixLimits = {
  minScaleLevels: 2,
  maxScaleLevels: 10,
  minLevels: 2,
  maxLevels: 7,
  maxRisks: 200,
  maxMitigations: 12,
  maxLength: {
    kicker: 80,
    title: 140,
    subtitle: 360,
    label: 40,
    scaleLabel: 40,
    scaleDescription: 200,
    levelLabel: 40,
    action: 240,
    reference: 16,
    riskTitle: 200,
    riskDescription: 600,
    category: 60,
    owner: 80,
    mitigation: 240,
  },
};

export const DEFAULT_LABELS: RiskMatrixLabels = {
  reference: "ID",
  risk: "Risk",
  risks: "Risks",
  impact: "Impact",
  likelihood: "Likelihood",
  score: "Score",
  severity: "Severity",
  category: "Category",
  owner: "Owner",
  mitigation: "Mitigation",
  action: "Required action",
};

/** A common five-point impact scale (lowest first). */
export const DEFAULT_IMPACT_SCALE: readonly ScaleLevel[] = [
  { label: "Insignificant", description: "Negligible effect; absorbed by normal operations." },
  { label: "Minor", description: "Small, short-lived effect on cost, schedule, quality or service." },
  { label: "Moderate", description: "Noticeable effect that needs management attention to recover." },
  { label: "Major", description: "Serious effect on objectives, customers or compliance." },
  { label: "Severe", description: "Objectives cannot be met; lasting damage or regulatory action." },
];

/** A common five-point likelihood scale (lowest first). */
export const DEFAULT_LIKELIHOOD_SCALE: readonly ScaleLevel[] = [
  { label: "Rare", description: "Only in exceptional circumstances." },
  { label: "Unlikely", description: "Could happen, but not expected." },
  { label: "Possible", description: "Might happen at some point." },
  { label: "Likely", description: "Will probably happen." },
  { label: "Almost certain", description: "Expected to happen, or already happening." },
];

/** Five severity levels for a 5 × 5 product score (1–25). Colours default to soft green → red by position. */
export const DEFAULT_SEVERITY_LEVELS: readonly SeverityLevel[] = [
  { id: "very-low", label: "Very low", min: 1, action: "Accept: record the risk and review it at the next scheduled review.", color: null },
  { id: "low", label: "Low", min: 3, action: "Monitor: manage through routine controls and periodic review.", color: null },
  { id: "medium", label: "Medium", min: 6, action: "Manage: assign an owner, agree actions and deadlines, and track progress.", color: null },
  { id: "high", label: "High", min: 11, action: "Escalate: bring to senior management and agree a mitigation plan.", color: null },
  { id: "critical", label: "Critical", min: 17, action: "Act now: escalate immediately; consider pausing the activity until the risk is reduced.", color: null },
];

export const SCORE_METHODS: readonly { value: ScoreMethod; label: string; sign: string }[] = [
  { value: "product", label: "Impact × likelihood", sign: "×" },
  { value: "sum", label: "Impact + likelihood", sign: "+" },
];

export const EMPTY_FILTERS: RiskFilters = { query: "", category: null, owner: null, levelId: null, minScore: null, cell: null };
export const DEFAULT_SORT: RiskSort = { key: "order", dir: "asc" };

export interface RiskIssue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export interface NormalizeResult {
  data: RiskMatrixData | null;
  issues: RiskIssue[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/* ---------------------------------------------------------------------------
 * Scoring
 * ------------------------------------------------------------------------- */

type Scoring = Pick<RiskMatrixData, "method" | "impactScale" | "likelihoodScale">;

export const scoreOf = (method: ScoreMethod, impact: number, likelihood: number) => (method === "sum" ? impact + likelihood : impact * likelihood);

/** The score of a risk, or null when it is not rated on both scales. */
export function riskScore(d: Pick<RiskMatrixData, "method">, risk: Pick<Risk, "impact" | "likelihood">): number | null {
  return risk.impact && risk.likelihood ? scoreOf(d.method, risk.impact, risk.likelihood) : null;
}

/** Lowest and highest possible score for the scales and method. */
export function scoreRange(d: Scoring): { min: number; max: number } {
  return { min: scoreOf(d.method, 1, 1), max: scoreOf(d.method, d.impactScale.length, d.likelihoodScale.length) };
}

/** Every distinct score a cell can have, ascending. */
export function possibleScores(d: Scoring): number[] {
  const set = new Set<number>();
  for (let i = 1; i <= d.impactScale.length; i++) for (let l = 1; l <= d.likelihoodScale.length; l++) set.add(scoreOf(d.method, i, l));
  return [...set].sort((a, b) => a - b);
}

/** The severity level of a score: the last level whose `min` it reaches (the first level for anything lower). */
export function levelFor(levels: readonly SeverityLevel[], score: number): SeverityLevel {
  let found = levels[0];
  for (const l of levels) if (score >= l.min) found = l;
  return found;
}

/** The level of a risk, or null when it is not rated. */
export function riskLevel(d: Pick<RiskMatrixData, "method" | "levels">, risk: Pick<Risk, "impact" | "likelihood">): SeverityLevel | null {
  const s = riskScore(d, risk);
  return s === null ? null : levelFor(d.levels, s);
}

/** The score range of each level, clipped to the possible scores; `reachable` is false when no cell can fall in it. */
export function levelRanges(d: Scoring & Pick<RiskMatrixData, "levels">): { id: string; from: number; to: number; reachable: boolean }[] {
  const range = scoreRange(d);
  const scores = possibleScores(d);
  return d.levels.map((l, i) => {
    const from = i === 0 ? range.min : l.min;
    const to = i < d.levels.length - 1 ? d.levels[i + 1].min - 1 : range.max;
    return { id: l.id, from, to: Math.min(to, range.max), reachable: scores.some((s) => s >= from && s <= to) };
  });
}

/**
 * Thresholds that spread the heatmap's cells evenly over `count` levels (each
 * level gets about the same number of cells). Returns the `min` of each level.
 */
export function suggestThresholds(d: Scoring, count: number): number[] {
  const all: number[] = [];
  for (let i = 1; i <= d.impactScale.length; i++) for (let l = 1; l <= d.likelihoodScale.length; l++) all.push(scoreOf(d.method, i, l));
  all.sort((a, b) => a - b);
  const distinct = [...new Set(all)];
  const mins = [all[0]];
  for (let j = 1; j < count; j++) {
    let v = all[Math.min(all.length - 1, Math.floor((j * all.length) / count))];
    if (v <= mins[j - 1]) v = distinct.find((s) => s > mins[j - 1]) ?? mins[j - 1] + 1;
    mins.push(v);
  }
  return mins;
}

/** Default soft colours by position: green, light green, yellow, light orange, red. */
export const SEVERITY_COLOR_STOPS = ["#b7dfbf", "#dcedb9", "#fbe7a1", "#fcca98", "#f3aca6"] as const;

/* ---------------------------------------------------------------------------
 * Normalisation
 * ------------------------------------------------------------------------- */

/**
 * Checks and completes client data: optional fields get defaults, ids are made
 * unique, long text is shortened, ratings outside the scales are left unrated.
 * Each correction is a warning; structural problems (wrong types, counts
 * outside the limits, severity levels out of order) are errors and return no data.
 */
export function normalizeRiskMatrix(raw: unknown, limits: RiskMatrixLimits = DEFAULT_RISK_LIMITS): NormalizeResult {
  const issues: RiskIssue[] = [];
  const L = limits.maxLength;
  const fail = (path: string, message: string): NormalizeResult => {
    issues.push({ level: "error", path, message });
    return { data: null, issues };
  };
  const warn = (path: string, message: string) => issues.push({ level: "warning", path, message });

  const text = (v: unknown, max: number, path: string, required = false): string => {
    if (v === undefined || v === null) {
      if (required) warn(path, "missing; left empty");
      return "";
    }
    if (typeof v !== "string" && typeof v !== "number") {
      warn(path, "is not text; ignored");
      return "";
    }
    const s = String(v);
    if (s.length > max) {
      warn(path, `longer than ${max} characters; shortened`);
      return s.slice(0, max);
    }
    return s;
  };
  const uniqueId = (v: unknown, prefix: string, path: string, ids: Set<string>): string => {
    let id = typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 64) : "";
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

  if (!isObj(raw)) return fail("", "the data must be an object");
  if (raw.version !== undefined && raw.version !== 1) return fail("version", `unsupported version ${String(raw.version)} (expected 1)`);
  if (!Array.isArray(raw.risks)) return fail("risks", "risks must be a list");
  if (raw.risks.length > limits.maxRisks) return fail("risks", `${raw.risks.length} risks; at most ${limits.maxRisks} are supported`);

  // ---- Scales ----
  const scale = (v: unknown, key: string, fallback: readonly ScaleLevel[]): ScaleLevel[] | NormalizeResult => {
    if (v === undefined || v === null) return fallback.map((s) => ({ ...s }));
    if (!Array.isArray(v)) return fail(key, "must be a list of levels");
    if (v.length < limits.minScaleLevels || v.length > limits.maxScaleLevels) return fail(key, `${v.length} levels; between ${limits.minScaleLevels} and ${limits.maxScaleLevels} are supported`);
    const out: ScaleLevel[] = [];
    for (let i = 0; i < v.length; i++) {
      const s = v[i];
      const p = `${key}[${i}]`;
      if (typeof s === "string") out.push({ label: text(s, L.scaleLabel, `${p}`), description: "" });
      else if (isObj(s)) out.push({ label: text(s.label, L.scaleLabel, `${p}.label`, true), description: text(s.description, L.scaleDescription, `${p}.description`) });
      else return fail(p, "each level must be text or an object with a label");
    }
    return out;
  };
  const impactScale = scale(raw.impactScale, "impactScale", DEFAULT_IMPACT_SCALE);
  if (!Array.isArray(impactScale)) return impactScale;
  const likelihoodScale = scale(raw.likelihoodScale, "likelihoodScale", DEFAULT_LIKELIHOOD_SCALE);
  if (!Array.isArray(likelihoodScale)) return likelihoodScale;

  let method: ScoreMethod = "product";
  if (raw.method !== undefined && raw.method !== null) {
    if (raw.method === "product" || raw.method === "sum") method = raw.method;
    else warn("method", `"${String(raw.method)}" is not a scoring method (product or sum); product is used`);
  }
  const range = scoreRange({ method, impactScale, likelihoodScale });

  // ---- Severity levels ----
  let levels: SeverityLevel[];
  if (raw.levels === undefined || raw.levels === null) {
    levels = DEFAULT_SEVERITY_LEVELS.map((l) => ({ ...l }));
    if (method !== "product" || impactScale.length !== 5 || likelihoodScale.length !== 5) {
      const mins = suggestThresholds({ method, impactScale, likelihoodScale }, levels.length);
      levels = levels.map((l, i) => ({ ...l, min: mins[i] }));
    }
  } else {
    if (!Array.isArray(raw.levels)) return fail("levels", "levels must be a list");
    if (raw.levels.length < limits.minLevels || raw.levels.length > limits.maxLevels) return fail("levels", `${raw.levels.length} severity levels; between ${limits.minLevels} and ${limits.maxLevels} are supported`);
    levels = [];
    const ids = new Set<string>();
    for (let i = 0; i < raw.levels.length; i++) {
      const l = raw.levels[i];
      const p = `levels[${i}]`;
      if (!isObj(l)) return fail(p, "each level must be an object");
      let min = typeof l.min === "number" ? l.min : typeof l.min === "string" && l.min.trim() ? Number(l.min) : NaN;
      if (i === 0) min = range.min;
      else {
        if (!Number.isInteger(min)) return fail(`${p}.min`, "must be a whole number (the lowest score in the level)");
        if (min <= levels[i - 1].min) return fail(`${p}.min`, `must be greater than the previous level's ${levels[i - 1].min}: list levels from least to most severe`);
        if (min > range.max) warn(`${p}.min`, `${min} is above the highest possible score (${range.max}); no risk can reach this level`);
      }
      let color: string | null = null;
      if (l.color !== undefined && l.color !== null && l.color !== "") {
        color = typeof l.color === "string" ? normalizeHex(l.color) : null;
        if (!color) warn(`${p}.color`, `"${String(l.color)}" is not a HEX colour; the default colour is used`);
      }
      levels.push({
        id: uniqueId(l.id, "level", `${p}.id`, ids),
        label: text(l.label, L.levelLabel, `${p}.label`, true),
        min,
        action: text(l.action, L.action, `${p}.action`),
        color,
      });
    }
  }

  // ---- Risks ----
  const ids = new Set<string>();
  const rating = (v: unknown, s: ScaleLevel[], path: string): number | null => {
    if (v === undefined || v === null || v === "" || v === 0) return null;
    let n = typeof v === "number" ? v : typeof v === "string" && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN;
    if (Number.isNaN(n) && typeof v === "string") {
      const i = s.findIndex((x) => x.label.trim().toLowerCase() === v.trim().toLowerCase());
      if (i >= 0) n = i + 1;
    }
    if (!Number.isInteger(n) || n < 1 || n > s.length) {
      warn(path, `"${String(v)}" is not a level from 1 to ${s.length}; left unrated`);
      return null;
    }
    return n;
  };
  const risks: Risk[] = [];
  for (let i = 0; i < raw.risks.length; i++) {
    const r = raw.risks[i];
    const p = `risks[${i}]`;
    if (!isObj(r)) return fail(p, "each risk must be an object");
    let mitigation: string[] = [];
    if (r.mitigation !== undefined && r.mitigation !== null) {
      const list = typeof r.mitigation === "string" ? r.mitigation.split(/\r?\n/) : Array.isArray(r.mitigation) ? r.mitigation : null;
      if (!list) warn(`${p}.mitigation`, "must be a list of actions or text; ignored");
      else {
        mitigation = list.map((m, j) => text(m, L.mitigation, `${p}.mitigation[${j}]`).trim()).filter(Boolean);
        if (mitigation.length > limits.maxMitigations) {
          warn(`${p}.mitigation`, `more than ${limits.maxMitigations} actions; the rest removed`);
          mitigation = mitigation.slice(0, limits.maxMitigations);
        }
      }
    }
    risks.push({
      id: uniqueId(r.id, "risk", `${p}.id`, ids),
      reference: text(r.reference, L.reference, `${p}.reference`).trim(),
      title: text(r.title, L.riskTitle, `${p}.title`, true),
      description: text(r.description, L.riskDescription, `${p}.description`),
      category: text(r.category, L.category, `${p}.category`).trim(),
      owner: text(r.owner, L.owner, `${p}.owner`).trim(),
      impact: rating(r.impact, impactScale, `${p}.impact`),
      likelihood: rating(r.likelihood, likelihoodScale, `${p}.likelihood`),
      mitigation,
    });
  }

  // ---- Labels ----
  const labels = { ...DEFAULT_LABELS };
  if (raw.labels !== undefined && raw.labels !== null) {
    if (!isObj(raw.labels)) warn("labels", "must be an object; ignored");
    else
      for (const key of Object.keys(DEFAULT_LABELS) as (keyof RiskMatrixLabels)[]) {
        const v = raw.labels[key];
        if (v !== undefined && v !== null) labels[key] = text(v, L.label, `labels.${key}`).trim() || DEFAULT_LABELS[key];
      }
  }

  return {
    data: {
      version: 1,
      kicker: text(raw.kicker, L.kicker, "kicker"),
      title: text(raw.title, L.title, "title"),
      subtitle: text(raw.subtitle, L.subtitle, "subtitle"),
      labels,
      impactScale,
      likelihoodScale,
      method,
      levels,
      risks,
    },
    issues,
  };
}

export function validateRiskMatrix(raw: unknown, limits: RiskMatrixLimits = DEFAULT_RISK_LIMITS): RiskIssue[] {
  return normalizeRiskMatrix(raw, limits).issues;
}

/** Normalised data, or null when the data has errors (used for Local Storage). */
export function parseRiskMatrix(raw: unknown, limits: RiskMatrixLimits = DEFAULT_RISK_LIMITS): RiskMatrixData | null {
  return normalizeRiskMatrix(raw, limits).data;
}

/* ---------------------------------------------------------------------------
 * Filters, sorting, summary
 * ------------------------------------------------------------------------- */

/** Distinct non-empty values of a field, in first-seen order. */
export function distinctValues(risks: readonly Risk[], field: "category" | "owner"): string[] {
  return [...new Set(risks.map((r) => r[field]).filter(Boolean))];
}

/** Makes filters consistent with the data: unknown values are dropped. */
export function resolveFilters(data: RiskMatrixData, f: Partial<RiskFilters> | null | undefined): RiskFilters {
  const cell = f?.cell && f.cell.impact >= 1 && f.cell.impact <= data.impactScale.length && f.cell.likelihood >= 1 && f.cell.likelihood <= data.likelihoodScale.length ? f.cell : null;
  return {
    query: typeof f?.query === "string" ? f.query : "",
    category: f?.category && data.risks.some((r) => r.category === f.category) ? f.category : null,
    owner: f?.owner && data.risks.some((r) => r.owner === f.owner) ? f.owner : null,
    levelId: f?.levelId && data.levels.some((l) => l.id === f.levelId) ? f.levelId : null,
    minScore: typeof f?.minScore === "number" && f.minScore > scoreRange(data).min ? f.minScore : null,
    cell,
  };
}

export const hasActiveFilters = (f: RiskFilters) => Boolean(f.query.trim() || f.category || f.owner || f.levelId || f.minScore !== null || f.cell);

/**
 * The risks that match the filters, in data order. With `ignoreCell` the cell
 * filter is left out (the heatmap's counts use this, so every cell still shows
 * what selecting it would give).
 */
export function filterRisks(data: RiskMatrixData, filters: RiskFilters, ignoreCell = false): Risk[] {
  const q = filters.query.trim().toLowerCase();
  return data.risks.filter((r) => {
    if (filters.category && r.category !== filters.category) return false;
    if (filters.owner && r.owner !== filters.owner) return false;
    if (!ignoreCell && filters.cell && (r.impact !== filters.cell.impact || r.likelihood !== filters.cell.likelihood)) return false;
    if (filters.levelId || filters.minScore !== null) {
      const score = riskScore(data, r);
      if (score === null) return false;
      if (filters.minScore !== null && score < filters.minScore) return false;
      if (filters.levelId && levelFor(data.levels, score).id !== filters.levelId) return false;
    }
    if (q && ![r.reference, r.title, r.description, r.category, r.owner, ...r.mitigation].some((v) => v.toLowerCase().includes(q))) return false;
    return true;
  });
}

const collator = typeof Intl !== "undefined" ? new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }) : null;
const compareText = (a: string, b: string) => (collator ? collator.compare(a, b) : a.localeCompare(b));

/** Sorted copy. Unrated risks always come last; ties keep the data order. */
export function sortRisks(data: RiskMatrixData, risks: readonly Risk[], sort: RiskSort): Risk[] {
  if (sort.key === "order") return sort.dir === "asc" ? [...risks] : [...risks].reverse();
  const order = new Map(data.risks.map((r, i) => [r.id, i]));
  const value = (r: Risk): number | string | null => {
    switch (sort.key) {
      case "reference":
        return r.reference || null;
      case "title":
        return r.title || null;
      case "impact":
        return r.impact;
      case "likelihood":
        return r.likelihood;
      default:
        return riskScore(data, r);
    }
  };
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...risks].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va === null || vb === null) return va === vb ? order.get(a.id)! - order.get(b.id)! : va === null ? 1 : -1;
    const c = typeof va === "number" && typeof vb === "number" ? va - vb : compareText(String(va), String(vb));
    return c !== 0 ? c * sign : order.get(a.id)! - order.get(b.id)!;
  });
}

export const cellKey = (c: MatrixCell) => `${c.impact}:${c.likelihood}`;

export interface RiskSummary {
  total: number;
  rated: number;
  unrated: number;
  /** Level id → number of risks. */
  byLevel: Record<string, number>;
  /** `cellKey` → number of risks. */
  byCell: Record<string, number>;
  highestScore: number | null;
}

export function summarizeRisks(data: RiskMatrixData, risks: readonly Risk[] = data.risks): RiskSummary {
  const byLevel: Record<string, number> = Object.fromEntries(data.levels.map((l) => [l.id, 0]));
  const byCell: Record<string, number> = {};
  let unrated = 0;
  let highestScore: number | null = null;
  for (const r of risks) {
    const score = riskScore(data, r);
    if (score === null) {
      unrated++;
      continue;
    }
    byLevel[levelFor(data.levels, score).id]++;
    const k = cellKey({ impact: r.impact!, likelihood: r.likelihood! });
    byCell[k] = (byCell[k] ?? 0) + 1;
    if (highestScore === null || score > highestScore) highestScore = score;
  }
  return { total: risks.length, rated: risks.length - unrated, unrated, byLevel, byCell, highestScore };
}

/**
 * A reference for a new risk following the existing pattern: the highest
 * number among references with the last risk's prefix, plus one, with the same
 * zero padding ("R-07" → "R-08"). Empty when the references have no number.
 */
export function nextReference(risks: readonly Pick<Risk, "reference">[]): string {
  const last = [...risks].reverse().find((r) => /\d+$/.test(r.reference));
  if (!last) return "";
  const [, prefix, digits] = last.reference.match(/^(.*?)(\d+)$/)!;
  let max = 0;
  for (const r of risks) {
    const m = r.reference.match(/^(.*?)(\d+)$/);
    if (m && m[1] === prefix) max = Math.max(max, Number(m[2]));
  }
  return `${prefix}${String(max + 1).padStart(digits.length, "0")}`;
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export const RISK_OVERRIDE_KEYS: readonly RiskOverrideKey[] = ["background", "heading", "text", "accent"];

export const RISK_OVERRIDE_LABELS: Record<RiskOverrideKey, string> = {
  background: "Background",
  heading: "Headings",
  text: "Body text",
  accent: "Accent and selection",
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

export const DEFAULT_RISK_APPEARANCE: RiskMatrixAppearance = {
  version: 1,
  base: DEFAULT_PRIMARY,
  preset: "navy",
  overrides: {},
  typography: { scale: 1, titleWeight: 700 },
  density: "comfortable",
  layout: "auto",
  narrowView: "cards",
  cellContent: "score",
  showHeatmap: true,
  showRegister: true,
  showCounts: true,
  showSummary: true,
  showLevels: true,
  showFilters: true,
  showReference: true,
  showCategory: true,
  showOwner: true,
  showRatings: true,
  showDescriptions: false,
};

/** Completes a partial appearance (client props) with defaults; invalid values fall back. */
export function resolveAppearance(input: Partial<RiskMatrixAppearance> | undefined, fallback: RiskMatrixAppearance = DEFAULT_RISK_APPEARANCE): RiskMatrixAppearance {
  return parseAppearance({ ...fallback, ...input, version: 1, typography: { ...fallback.typography, ...input?.typography } }, fallback) ?? fallback;
}

export function parseAppearance(raw: unknown, fallback: RiskMatrixAppearance = DEFAULT_RISK_APPEARANCE): RiskMatrixAppearance | null {
  if (!isObj(raw) || raw.version !== 1) return null;
  const base = typeof raw.base === "string" ? normalizeHex(raw.base) : null;
  if (!base) return null;
  const pick = <T extends string | number | boolean>(v: unknown, options: readonly T[], fb: T): T => (options.includes(v as T) ? (v as T) : fb);
  const bool = (v: unknown, fb: boolean) => pick(v, [true, false] as const, fb);
  const overrides: RiskOverrides = {};
  if (isObj(raw.overrides)) {
    for (const key of RISK_OVERRIDE_KEYS) {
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
    overrides,
    typography: {
      scale: pick(t.scale, TYPE_SCALES.map((s) => s.value), fallback.typography.scale),
      titleWeight: pick(t.titleWeight, TITLE_WEIGHTS.map((w) => w.value), fallback.typography.titleWeight),
    },
    density: pick(raw.density, ["compact", "comfortable", "spacious"] as const, fallback.density),
    layout: pick(raw.layout, ["auto", "stacked"] as const, fallback.layout),
    narrowView: pick(raw.narrowView, ["cards", "table"] as const, fallback.narrowView),
    cellContent: pick(raw.cellContent, ["score", "level", "none"] as const, fallback.cellContent),
    showHeatmap: bool(raw.showHeatmap, fallback.showHeatmap),
    showRegister: bool(raw.showRegister, fallback.showRegister),
    showCounts: bool(raw.showCounts, fallback.showCounts),
    showSummary: bool(raw.showSummary, fallback.showSummary),
    showLevels: bool(raw.showLevels, fallback.showLevels),
    showFilters: bool(raw.showFilters, fallback.showFilters),
    showReference: bool(raw.showReference, fallback.showReference),
    showCategory: bool(raw.showCategory, fallback.showCategory),
    showOwner: bool(raw.showOwner, fallback.showOwner),
    showRatings: bool(raw.showRatings, fallback.showRatings),
    showDescriptions: bool(raw.showDescriptions, fallback.showDescriptions),
  };
}
