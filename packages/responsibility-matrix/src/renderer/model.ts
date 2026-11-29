import { DEFAULT_PRIMARY, newId, normalizeHex } from "@agile-infographics/core";
import type {
  Activity,
  CodeMeaning,
  MatrixFilters,
  MatrixOverrideKey,
  MatrixOverrides,
  ResponsibilityCode,
  ResponsibilityMatrixAppearance,
  ResponsibilityMatrixData,
  ResponsibilityMatrixLimits,
  Role,
  Section,
} from "./types";

/**
 * Validation, normalisation, filtering and checks for the Responsibility
 * Matrix. Pure functions with no DOM access: used by the renderer (client
 * data), the editor (storage, JSON import) and by clients checking their data.
 */

export const DEFAULT_MATRIX_LIMITS: ResponsibilityMatrixLimits = {
  minRoles: 1,
  maxRoles: 20,
  minSections: 1,
  maxSections: 40,
  maxActivitiesPerSection: 40,
  maxActivities: 300,
  maxCodes: 10,
  maxLength: {
    kicker: 80,
    title: 140,
    subtitle: 360,
    columnLabel: 40,
    roleName: 80,
    shortName: 28,
    roleDescription: 280,
    group: 60,
    sectionName: 140,
    sectionDescription: 280,
    reference: 16,
    activityName: 200,
    activityDescription: 400,
    codeId: 4,
    codeLabel: 40,
    codeDescription: 200,
  },
};

/**
 * The standard RACI codes plus the combined "A/R" used when one role both does
 * the work and owns the outcome. "A/R" is not a fifth kind of responsibility:
 * it is a shorthand for a role holding A and R together, so the checks count it
 * as both. Pass your own `codes` to drop it or to use another scheme (RASCI, DACI…).
 */
export const DEFAULT_RESPONSIBILITY_CODES: readonly ResponsibilityCode[] = [
  { id: "R", label: "Responsible", description: "Does the work to complete the activity.", means: ["responsible"], color: null },
  { id: "A", label: "Accountable", description: "Owns the outcome and approves the work; one role per activity.", means: ["accountable"], color: null },
  { id: "C", label: "Consulted", description: "Gives input before or during the work (two-way).", means: ["consulted"], color: null },
  { id: "I", label: "Informed", description: "Is kept up to date on progress or decisions (one-way).", means: ["informed"], color: null },
  { id: "A/R", label: "Accountable & Responsible", description: "Owns the outcome and also does the work.", means: ["accountable", "responsible"], color: null },
];

export const CODE_MEANINGS: readonly CodeMeaning[] = ["responsible", "accountable", "consulted", "informed"];
export const DEFAULT_REFERENCE_LABEL = "Ref.";
export const DEFAULT_ACTIVITY_LABEL = "Activity";
export const DEFAULT_SECTION_LABEL = "Section";
export const DEFAULT_SECTIONS_LABEL = "Sections";
export const EMPTY_FILTERS: MatrixFilters = { roleId: null, onlyRole: false, sectionId: null, query: "" };

export interface MatrixIssue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export interface NormalizeResult {
  data: ResponsibilityMatrixData | null;
  issues: MatrixIssue[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Checks and completes client data: optional fields get defaults, ids are made
 * unique (roles, sections and activities share one namespace), long text is
 * shortened, assignments to unknown roles or codes are dropped. Each correction
 * is a warning; structural problems (wrong types, counts outside the limits,
 * unusable codes) are errors and return no data.
 */
export function normalizeResponsibilityMatrix(raw: unknown, limits: ResponsibilityMatrixLimits = DEFAULT_MATRIX_LIMITS): NormalizeResult {
  const issues: MatrixIssue[] = [];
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
  const uniqueId = (v: unknown, prefix: string, path: string): string => {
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
  if (!Array.isArray(raw.roles)) return fail("roles", "roles must be a list");
  if (raw.roles.length < limits.minRoles || raw.roles.length > limits.maxRoles) return fail("roles", `${raw.roles.length} roles; between ${limits.minRoles} and ${limits.maxRoles} are supported`);
  if (!Array.isArray(raw.sections)) return fail("sections", "sections must be a list");
  if (raw.sections.length < limits.minSections || raw.sections.length > limits.maxSections) {
    return fail("sections", `${raw.sections.length} sections; between ${limits.minSections} and ${limits.maxSections} are supported`);
  }

  // ---- Codes ----
  let codes: ResponsibilityCode[];
  if (raw.codes === undefined || raw.codes === null) {
    codes = DEFAULT_RESPONSIBILITY_CODES.map((c) => ({ ...c, means: [...c.means] }));
  } else {
    if (!Array.isArray(raw.codes)) return fail("codes", "codes must be a list");
    if (raw.codes.length < 1 || raw.codes.length > limits.maxCodes) return fail("codes", `${raw.codes.length} codes; between 1 and ${limits.maxCodes} are supported`);
    codes = [];
    const seen = new Set<string>();
    for (let i = 0; i < raw.codes.length; i++) {
      const c = raw.codes[i];
      const p = `codes[${i}]`;
      if (!isObj(c)) return fail(p, "each code must be an object");
      const id = typeof c.id === "string" ? c.id.trim() : "";
      if (!id || id.length > L.codeId || /\s/.test(id)) return fail(`${p}.id`, `a code must be 1–${L.codeId} characters without spaces`);
      if (seen.has(id.toUpperCase())) return fail(`${p}.id`, `duplicate code "${id}"`);
      seen.add(id.toUpperCase());
      let means: CodeMeaning[] = [];
      if (c.means !== undefined && c.means !== null) {
        if (!Array.isArray(c.means)) warn(`${p}.means`, "must be a list; ignored");
        else {
          means = [...new Set(c.means.filter((m): m is CodeMeaning => CODE_MEANINGS.includes(m as CodeMeaning)))];
          if (means.length !== c.means.length) warn(`${p}.means`, `only ${CODE_MEANINGS.join(", ")} are recognised; others removed`);
        }
      }
      let color: string | null = null;
      if (c.color !== undefined && c.color !== null && c.color !== "") {
        color = typeof c.color === "string" ? normalizeHex(c.color) : null;
        if (!color) warn(`${p}.color`, `"${String(c.color)}" is not a HEX colour; the theme colour is used`);
      }
      const label = text(c.label, L.codeLabel, `${p}.label`, true).trim() || id;
      codes.push({ id, label, description: text(c.description, L.codeDescription, `${p}.description`), means, color });
    }
  }
  const codeById = new Map(codes.map((c) => [c.id, c]));
  const codeByUpper = new Map(codes.map((c) => [c.id.toUpperCase(), c]));

  // ---- Roles ----
  const roles: Role[] = [];
  for (let i = 0; i < raw.roles.length; i++) {
    const r = raw.roles[i];
    const p = `roles[${i}]`;
    if (!isObj(r)) return fail(p, "each role must be an object");
    roles.push({
      id: uniqueId(r.id, "role", `${p}.id`),
      name: text(r.name, L.roleName, `${p}.name`, true),
      shortName: text(r.shortName, L.shortName, `${p}.shortName`).trim(),
      description: text(r.description, L.roleDescription, `${p}.description`),
      group: text(r.group, L.group, `${p}.group`).trim(),
    });
  }
  const roleIds = new Set(roles.map((r) => r.id));

  // ---- Sections and activities ----
  const sections: Section[] = [];
  let total = 0;
  for (let si = 0; si < raw.sections.length; si++) {
    const s = raw.sections[si];
    const sp = `sections[${si}]`;
    if (!isObj(s)) return fail(sp, "each section must be an object");
    let rawActs: unknown[] = [];
    if (s.activities !== undefined && s.activities !== null) {
      if (!Array.isArray(s.activities)) return fail(`${sp}.activities`, "activities must be a list");
      if (s.activities.length > limits.maxActivitiesPerSection) return fail(`${sp}.activities`, `${s.activities.length} activities; at most ${limits.maxActivitiesPerSection} per section are supported`);
      rawActs = s.activities;
    }
    total += rawActs.length;
    if (total > limits.maxActivities) return fail("sections", `more than ${limits.maxActivities} activities in total`);
    const id = uniqueId(s.id, "sec", `${sp}.id`);
    const activities: Activity[] = [];
    for (let ai = 0; ai < rawActs.length; ai++) {
      const a = rawActs[ai];
      const ap = `${sp}.activities[${ai}]`;
      if (!isObj(a)) return fail(ap, "each activity must be an object");
      const assignments: Record<string, string> = {};
      if (a.assignments !== undefined && a.assignments !== null) {
        if (!isObj(a.assignments)) warn(`${ap}.assignments`, "must be an object of role id → code; ignored");
        else {
          for (const [roleId, value] of Object.entries(a.assignments)) {
            if (value === "" || value === null || value === undefined) continue;
            if (!roleIds.has(roleId)) {
              warn(`${ap}.assignments.${roleId}`, `unknown role "${roleId}"; removed`);
              continue;
            }
            const code = typeof value === "string" ? (codeById.get(value.trim()) ?? codeByUpper.get(value.trim().toUpperCase())) : undefined;
            if (!code) {
              warn(`${ap}.assignments.${roleId}`, `unknown code "${String(value)}"; removed`);
              continue;
            }
            if (code.id !== value) warn(`${ap}.assignments.${roleId}`, `"${String(value)}" read as "${code.id}"`);
            assignments[roleId] = code.id;
          }
        }
      }
      activities.push({
        id: uniqueId(a.id, "act", `${ap}.id`),
        name: text(a.name, L.activityName, `${ap}.name`, true),
        description: text(a.description, L.activityDescription, `${ap}.description`),
        reference: text(a.reference, L.reference, `${ap}.reference`).trim(),
        assignments,
      });
    }
    sections.push({
      id,
      name: text(s.name, L.sectionName, `${sp}.name`, true),
      reference: text(s.reference, L.reference, `${sp}.reference`).trim(),
      description: text(s.description, L.sectionDescription, `${sp}.description`),
      activities,
    });
  }

  const label = (v: unknown, key: string, fb: string) => (v === undefined || v === null ? fb : text(v, L.columnLabel, key));
  return {
    data: {
      version: 1,
      kicker: text(raw.kicker, L.kicker, "kicker"),
      title: text(raw.title, L.title, "title"),
      subtitle: text(raw.subtitle, L.subtitle, "subtitle"),
      referenceLabel: label(raw.referenceLabel, "referenceLabel", DEFAULT_REFERENCE_LABEL),
      activityLabel: label(raw.activityLabel, "activityLabel", DEFAULT_ACTIVITY_LABEL),
      sectionLabel: label(raw.sectionLabel, "sectionLabel", DEFAULT_SECTION_LABEL).trim() || DEFAULT_SECTION_LABEL,
      sectionsLabel: label(raw.sectionsLabel, "sectionsLabel", DEFAULT_SECTIONS_LABEL).trim() || DEFAULT_SECTIONS_LABEL,
      roles,
      codes,
      sections,
    },
    issues,
  };
}

/**
 * Structural sharing: returns `next` with every role list, code list, section
 * and activity that is unchanged since `prev` replaced by the `prev` object, so
 * memoised rows can skip re-rendering. The content of `next` is not changed.
 */
export function shareMatrix(prev: ResponsibilityMatrixData | null, next: ResponsibilityMatrixData): ResponsibilityMatrixData {
  if (!prev) return next;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const prevActs = new Map(prev.sections.flatMap((s) => s.activities.map((a) => [a.id, a] as const)));
  const prevSecs = new Map(prev.sections.map((s) => [s.id, s]));
  const sections = next.sections.map((s) => {
    const activities = s.activities.map((a) => {
      const p = prevActs.get(a.id);
      return p && same(p, a) ? p : a;
    });
    const p = prevSecs.get(s.id);
    if (p && p.activities.length === activities.length && p.activities.every((a, i) => a === activities[i]) && p.name === s.name && p.reference === s.reference && p.description === s.description) return p;
    return { ...s, activities };
  });
  return {
    ...next,
    roles: same(prev.roles, next.roles) ? prev.roles : next.roles,
    codes: same(prev.codes, next.codes) ? prev.codes : next.codes,
    sections,
  };
}

export function validateResponsibilityMatrix(raw: unknown, limits: ResponsibilityMatrixLimits = DEFAULT_MATRIX_LIMITS): MatrixIssue[] {
  return normalizeResponsibilityMatrix(raw, limits).issues;
}

/** Normalised data, or null when the data has errors (used for Local Storage). */
export function parseResponsibilityMatrix(raw: unknown, limits: ResponsibilityMatrixLimits = DEFAULT_MATRIX_LIMITS): ResponsibilityMatrixData | null {
  return normalizeResponsibilityMatrix(raw, limits).data;
}

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

export function countActivities(data: Pick<ResponsibilityMatrixData, "sections">): number {
  return data.sections.reduce((n, s) => n + s.activities.length, 0);
}

export interface FoundActivity {
  section: Section;
  sectionIndex: number;
  activity: Activity;
  index: number;
}

export function findActivity(data: ResponsibilityMatrixData, id: string): FoundActivity | null {
  for (const [sectionIndex, section] of data.sections.entries()) {
    const index = section.activities.findIndex((a) => a.id === id);
    if (index >= 0) return { section, sectionIndex, activity: section.activities[index], index };
  }
  return null;
}

/** The reference shown for an activity: its own, else its section's. */
export const activityReference = (a: Activity, s: Section) => a.reference || s.reference;

/** Makes filters consistent with the data: unknown ids are dropped. */
export function resolveFilters(data: ResponsibilityMatrixData, f: Partial<MatrixFilters> | null | undefined): MatrixFilters {
  const roleId = f?.roleId && data.roles.some((r) => r.id === f.roleId) ? f.roleId : null;
  const sectionId = f?.sectionId && data.sections.some((s) => s.id === f.sectionId) ? f.sectionId : null;
  return { roleId, onlyRole: Boolean(roleId && f?.onlyRole), sectionId, query: typeof f?.query === "string" ? f.query : "" };
}

export const hasActiveFilters = (f: MatrixFilters) => Boolean(f.roleId || f.sectionId || f.query.trim());

/**
 * The sections and activities that remain visible. A section filter keeps that
 * section (even when empty); a search keeps activities whose name, description
 * or reference match, or every activity of a section whose name or reference
 * matches; "only this role" keeps activities the highlighted role takes part
 * in. Sections left without visible activities are hidden, except the one a
 * section filter asked for.
 */
export function filterMatrix(data: ResponsibilityMatrixData, filters: MatrixFilters): Section[] {
  const q = filters.query.trim().toLowerCase();
  const has = (...values: string[]) => values.some((v) => v.toLowerCase().includes(q));
  const out: Section[] = [];
  for (const s of data.sections) {
    if (filters.sectionId && s.id !== filters.sectionId) continue;
    const sectionMatch = q ? has(s.name, s.reference) : true;
    let acts = s.activities;
    if (q && !sectionMatch) acts = acts.filter((a) => has(a.name, a.description, activityReference(a, s)));
    if (filters.roleId && filters.onlyRole) acts = acts.filter((a) => Boolean(a.assignments[filters.roleId!]));
    if (acts.length === 0 && (q || filters.onlyRole) && filters.sectionId !== s.id) continue;
    out.push(acts === s.activities ? s : { ...s, activities: acts });
  }
  return out;
}

/* ---------------------------------------------------------------------------
 * Summary and checks
 * ------------------------------------------------------------------------- */

export interface MatrixSummary {
  sections: number;
  activities: number;
  roles: number;
  /** Code id → number of cells with that code. */
  codeCounts: Record<string, number>;
  /** Role id → number of activities the role takes part in. */
  roleActivities: Record<string, number>;
}

export function summarizeMatrix(data: ResponsibilityMatrixData): MatrixSummary {
  const codeCounts: Record<string, number> = Object.fromEntries(data.codes.map((c) => [c.id, 0]));
  const roleActivities: Record<string, number> = Object.fromEntries(data.roles.map((r) => [r.id, 0]));
  for (const s of data.sections) {
    for (const a of s.activities) {
      for (const [roleId, code] of Object.entries(a.assignments)) {
        if (code in codeCounts) codeCounts[code]++;
        if (roleId in roleActivities) roleActivities[roleId]++;
      }
    }
  }
  return { sections: data.sections.length, activities: countActivities(data), roles: data.roles.length, codeCounts, roleActivities };
}

/** Code id → number of activities in which the role holds that code. */
export function roleBreakdown(data: ResponsibilityMatrixData, roleId: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of data.sections) for (const a of s.activities) {
    const code = a.assignments[roleId];
    if (code) out[code] = (out[code] ?? 0) + 1;
  }
  return out;
}

export type MatrixCheckKind = "no-accountable" | "several-accountable" | "no-responsible" | "unassigned-activity" | "unused-role";

export interface MatrixCheck {
  kind: MatrixCheckKind;
  /** The activity or role concerned. */
  id: string;
  message: string;
}

export const CHECK_LABELS: Record<MatrixCheckKind, string> = {
  "no-accountable": "No accountable role",
  "several-accountable": "More than one accountable role",
  "no-responsible": "No responsible role",
  "unassigned-activity": "No roles assigned",
  "unused-role": "Role with no assignments",
};

/**
 * Consistency checks of the assignments. The accountable / responsible checks
 * use the codes' `means`, so they only run when the code set defines those
 * meanings (they are skipped for a scheme without them).
 */
export function checkMatrix(data: ResponsibilityMatrixData): MatrixCheck[] {
  const means = new Map(data.codes.map((c) => [c.id, new Set(c.means)]));
  const hasMeaning = (m: CodeMeaning) => data.codes.some((c) => c.means.includes(m));
  const checkA = hasMeaning("accountable");
  const checkR = hasMeaning("responsible");
  const checks: MatrixCheck[] = [];
  const used = new Set<string>();
  for (const s of data.sections) {
    for (const a of s.activities) {
      const codes = Object.entries(a.assignments);
      codes.forEach(([roleId]) => used.add(roleId));
      const name = `${activityReference(a, s) ? `${activityReference(a, s)} ` : ""}${a.name || "Untitled activity"}`;
      if (codes.length === 0) {
        checks.push({ kind: "unassigned-activity", id: a.id, message: `${name}: no roles assigned` });
        continue;
      }
      const count = (m: CodeMeaning) => codes.filter(([, c]) => means.get(c)?.has(m)).length;
      if (checkA) {
        const n = count("accountable");
        if (n === 0) checks.push({ kind: "no-accountable", id: a.id, message: `${name}: no accountable role` });
        else if (n > 1) checks.push({ kind: "several-accountable", id: a.id, message: `${name}: ${n} accountable roles (one is expected)` });
      }
      if (checkR && count("responsible") === 0) checks.push({ kind: "no-responsible", id: a.id, message: `${name}: no responsible role` });
    }
  }
  for (const r of data.roles) if (!used.has(r.id)) checks.push({ kind: "unused-role", id: r.id, message: `${r.name || "Untitled role"}: no assignments` });
  return checks;
}

/**
 * Header groups: consecutive roles that share a non-empty group, as spans.
 * Null when no role has a group.
 */
export function roleGroups(roles: readonly Role[]): { group: string; start: number; span: number }[] | null {
  if (!roles.some((r) => r.group)) return null;
  const out: { group: string; start: number; span: number }[] = [];
  roles.forEach((r, i) => {
    const last = out[out.length - 1];
    if (last && r.group && last.group === r.group) last.span++;
    else out.push({ group: r.group, start: i, span: 1 });
  });
  return out;
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export const MATRIX_OVERRIDE_KEYS: readonly MatrixOverrideKey[] = ["background", "heading", "text", "header", "section", "highlight", "accountable", "responsible", "consulted", "informed"];

export const MATRIX_OVERRIDE_LABELS: Record<MatrixOverrideKey, string> = {
  background: "Background",
  heading: "Headings",
  text: "Body text",
  header: "Column headers",
  section: "Section rows",
  highlight: "Highlighted role",
  accountable: "Accountable codes",
  responsible: "Responsible codes",
  consulted: "Consulted codes",
  informed: "Informed codes",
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

export const DEFAULT_MATRIX_APPEARANCE: ResponsibilityMatrixAppearance = {
  version: 1,
  base: DEFAULT_PRIMARY,
  preset: "navy",
  secondary: null,
  scheme: "light",
  overrides: {},
  typography: { scale: 1, titleWeight: 700 },
  density: "comfortable",
  chipShape: "pill",
  gridLines: "rows",
  narrowView: "cards",
  roleHeader: "full",
  showReference: true,
  showDescriptions: false,
  showLegend: true,
  showSummary: true,
  showChecks: false,
  showFilters: true,
};

/** Completes a partial appearance (client props) with defaults; invalid values fall back. */
export function resolveAppearance(input: Partial<ResponsibilityMatrixAppearance> | undefined, fallback: ResponsibilityMatrixAppearance = DEFAULT_MATRIX_APPEARANCE): ResponsibilityMatrixAppearance {
  return parseAppearance({ ...fallback, ...input, version: 1, typography: { ...fallback.typography, ...input?.typography } }, fallback) ?? fallback;
}

export function parseAppearance(raw: unknown, fallback: ResponsibilityMatrixAppearance = DEFAULT_MATRIX_APPEARANCE): ResponsibilityMatrixAppearance | null {
  if (!isObj(raw) || raw.version !== 1) return null;
  const base = typeof raw.base === "string" ? normalizeHex(raw.base) : null;
  if (!base) return null;
  const pick = <T extends string | number | boolean>(v: unknown, options: readonly T[], fb: T): T => (options.includes(v as T) ? (v as T) : fb);
  const bool = (v: unknown, fb: boolean) => pick(v, [true, false] as const, fb);
  const overrides: MatrixOverrides = {};
  if (isObj(raw.overrides)) {
    for (const key of MATRIX_OVERRIDE_KEYS) {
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
    density: pick(raw.density, ["compact", "comfortable", "spacious"] as const, fallback.density),
    chipShape: pick(raw.chipShape, ["pill", "rounded", "square"] as const, fallback.chipShape),
    gridLines: pick(raw.gridLines, ["rows", "grid"] as const, fallback.gridLines),
    narrowView: pick(raw.narrowView, ["cards", "table"] as const, fallback.narrowView),
    roleHeader: pick(raw.roleHeader, ["full", "short"] as const, fallback.roleHeader),
    showReference: bool(raw.showReference, fallback.showReference),
    showDescriptions: bool(raw.showDescriptions, fallback.showDescriptions),
    showLegend: bool(raw.showLegend, fallback.showLegend),
    showSummary: bool(raw.showSummary, fallback.showSummary),
    showChecks: bool(raw.showChecks, fallback.showChecks),
    showFilters: bool(raw.showFilters, fallback.showFilters),
  };
}
