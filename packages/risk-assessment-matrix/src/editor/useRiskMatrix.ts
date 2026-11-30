import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadJson, newId, normalizeHex, removeKey, saveJson } from "@agile-infographics/core";
import {
  DEFAULT_RISK_LIMITS,
  nextReference,
  parseAppearance,
  parseRiskMatrix,
  resolveAppearance,
  scoreRange,
  suggestThresholds,
  type FieldRef,
  type Risk,
  type RiskMatrixAppearance,
  type RiskMatrixData,
  type RiskMatrixInput,
  type RiskMatrixLabels,
  type RiskMatrixLimits,
  type ScaleLevel,
  type ScoreMethod,
  type SeverityLevel,
} from "../renderer";
import { DEFAULT_RISKS } from "./default-risks";

/** Fields of a risk an editor can change. Ratings are positions on the scales (null = not rated). */
export type RiskPatch = Partial<Omit<Risk, "id">>;
export type LevelPatch = Partial<Omit<SeverityLevel, "id">>;
export type ScaleAxis = "impact" | "likelihood";

interface HistoryEntry {
  data: RiskMatrixData;
  label: string;
  key: string | null;
  at: number;
}

/** Typing in one field within this time counts as one change for Undo. */
const COALESCE_MS = 1500;
const MAX_HISTORY = 60;

const move = <T,>(list: readonly T[], from: number, to: number): T[] => {
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
};
const scaleKey = (axis: ScaleAxis) => (axis === "impact" ? "impactScale" : "likelihoodScale");

/** The first severity level always starts at the lowest possible score. */
function fixFirstLevel(d: RiskMatrixData): RiskMatrixData {
  const min = scoreRange(d).min;
  if (d.levels[0].min === min) return d;
  return { ...d, levels: d.levels.map((l, i) => (i === 0 ? { ...l, min } : l)) };
}

/**
 * Content state, validated edit actions, Undo and persistence for a Risk
 * Assessment Matrix. Content is saved under `storageKey`; anything read back is
 * validated with `parseRiskMatrix`.
 */
export function useRiskMatrix(defaults: RiskMatrixInput, storageKey: string, limits: RiskMatrixLimits = DEFAULT_RISK_LIMITS, onChange?: (data: RiskMatrixData) => void) {
  const fallback = useMemo(() => parseRiskMatrix(defaults, limits) ?? (parseRiskMatrix(DEFAULT_RISKS, limits) as RiskMatrixData), [defaults, limits]);
  const [data, setData] = useState<RiskMatrixData>(() => loadJson(storageKey, (r) => parseRiskMatrix(r, limits), fallback));
  const [saved, setSaved] = useState(true);
  const ref = useRef(data);
  ref.current = data;
  const history = useRef<HistoryEntry[]>([]);
  const [undoLabel, setUndoLabel] = useState<string | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const first = useRef(true);

  useEffect(() => {
    setSaved(saveJson(storageKey, data));
    if (first.current) first.current = false;
    else changeRef.current?.(data);
  }, [storageKey, data]);

  /** Applies a change and records the previous content for Undo (typing in one field is grouped). */
  const update = useCallback((fn: (d: RiskMatrixData) => RiskMatrixData, label: string, key: string | null = null) => {
    const prev = ref.current;
    const next = fn(prev);
    if (next === prev) return false;
    const last = history.current[history.current.length - 1];
    const now = Date.now();
    if (!(key && last && last.key === key && now - last.at < COALESCE_MS)) {
      history.current = [...history.current, { data: prev, label, key, at: now }].slice(-MAX_HISTORY);
    } else last.at = now;
    setUndoLabel(history.current[history.current.length - 1]?.label ?? null);
    ref.current = next;
    setData(next);
    return true;
  }, []);

  const L = limits.maxLength;
  const mapRisk = (d: RiskMatrixData, id: string, fn: (r: Risk) => Risk): RiskMatrixData => {
    const i = d.risks.findIndex((r) => r.id === id);
    if (i < 0) return d;
    const risks = [...d.risks];
    risks[i] = fn(risks[i]);
    return { ...d, risks };
  };

  const actions = {
    /** Sets the value of an inline text field (title, subtitle, kicker). */
    setField(field: FieldRef, value: string) {
      return update((d) => ({ ...d, [field.kind]: value.slice(0, L[field.kind]) }), `Edit ${field.kind}`, field.kind);
    },

    /* ---- Risks ---- */
    /** Changes fields of a risk. Ratings outside the scales are ignored. */
    updateRisk(id: string, patch: RiskPatch) {
      const d = ref.current;
      const clean: RiskPatch = {};
      if (patch.reference !== undefined) clean.reference = patch.reference.trim().slice(0, L.reference);
      if (patch.title !== undefined) clean.title = patch.title.slice(0, L.riskTitle);
      if (patch.description !== undefined) clean.description = patch.description.slice(0, L.riskDescription);
      if (patch.category !== undefined) clean.category = patch.category.trim().slice(0, L.category);
      if (patch.owner !== undefined) clean.owner = patch.owner.trim().slice(0, L.owner);
      if (patch.impact !== undefined) {
        if (patch.impact !== null && (!Number.isInteger(patch.impact) || patch.impact < 1 || patch.impact > d.impactScale.length)) return false;
        clean.impact = patch.impact;
      }
      if (patch.likelihood !== undefined) {
        if (patch.likelihood !== null && (!Number.isInteger(patch.likelihood) || patch.likelihood < 1 || patch.likelihood > d.likelihoodScale.length)) return false;
        clean.likelihood = patch.likelihood;
      }
      if (patch.mitigation !== undefined) clean.mitigation = patch.mitigation.map((m) => m.slice(0, L.mitigation)).slice(0, limits.maxMitigations);
      const keys = Object.keys(clean);
      const rating = keys.length === 1 && (keys[0] === "impact" || keys[0] === "likelihood");
      return update((cur) => mapRisk(cur, id, (r) => ({ ...r, ...clean })), rating ? `Change ${keys[0]}` : "Edit risk", rating ? null : `risk:${id}:${keys.join()}`);
    },
    /** Adds a risk after `afterId` (or at the end), with the next reference. Returns its id, or null at the limit. */
    addRisk(afterId?: string | null): string | null {
      const d = ref.current;
      if (d.risks.length >= limits.maxRisks) return null;
      const id = newId("risk", d.risks.map((r) => r.id));
      const risk: Risk = { id, reference: nextReference(d.risks), title: `New ${d.labels.risk.toLowerCase()}`, description: "", category: "", owner: "", impact: null, likelihood: null, mitigation: [] };
      update((cur) => {
        const at = afterId ? cur.risks.findIndex((r) => r.id === afterId) + 1 : cur.risks.length;
        const index = at <= 0 ? cur.risks.length : at;
        return { ...cur, risks: [...cur.risks.slice(0, index), risk, ...cur.risks.slice(index)] };
      }, `Add ${d.labels.risk.toLowerCase()}`);
      return id;
    },
    removeRisk(id: string): Risk | null {
      const d = ref.current;
      const risk = d.risks.find((r) => r.id === id);
      if (!risk) return null;
      update((cur) => ({ ...cur, risks: cur.risks.filter((r) => r.id !== id) }), `Delete ${d.labels.risk.toLowerCase()} “${risk.title || "Untitled"}”`);
      return risk;
    },
    moveRisk(id: string, delta: number) {
      return update((cur) => {
        const from = cur.risks.findIndex((r) => r.id === id);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= cur.risks.length) return cur;
        return { ...cur, risks: move(cur.risks, from, to) };
      }, `Move ${ref.current.labels.risk.toLowerCase()}`);
    },

    /* ---- Scales and scoring ---- */
    updateScaleLevel(axis: ScaleAxis, index: number, patch: Partial<ScaleLevel>) {
      const key = scaleKey(axis);
      return update(
        (d) => {
          if (!d[key][index]) return d;
          const next = { ...d[key][index] };
          if (patch.label !== undefined) next.label = patch.label.slice(0, L.scaleLabel);
          if (patch.description !== undefined) next.description = patch.description.slice(0, L.scaleDescription);
          return { ...d, [key]: d[key].map((s, i) => (i === index ? next : s)) };
        },
        `Edit ${axis} scale`,
        `scale:${axis}:${index}:${Object.keys(patch).join()}`,
      );
    },
    /** Adds a level at the top of a scale. False at the limit. */
    addScaleLevel(axis: ScaleAxis) {
      const key = scaleKey(axis);
      if (ref.current[key].length >= limits.maxScaleLevels) return false;
      return update((d) => fixFirstLevel({ ...d, [key]: [...d[key], { label: `Level ${d[key].length + 1}`, description: "" }] }), `Add ${axis} level`);
    },
    /** Removes the top level of a scale; risks rated on it move down one level. Returns how many moved, or null at the minimum. */
    removeScaleLevel(axis: ScaleAxis): number | null {
      const key = scaleKey(axis);
      const d = ref.current;
      const n = d[key].length;
      if (n <= limits.minScaleLevels) return null;
      const moved = d.risks.filter((r) => r[axis] === n).length;
      update(
        (cur) =>
          fixFirstLevel({
            ...cur,
            [key]: cur[key].slice(0, -1),
            risks: cur.risks.map((r) => (r[axis] === n ? { ...r, [axis]: n - 1 } : r)),
          }),
        `Remove ${axis} level`,
      );
      return moved;
    },
    /** Changes how scores are calculated; the severity thresholds are spread again over the new score range. */
    setMethod(method: ScoreMethod) {
      return update((d) => {
        if (d.method === method) return d;
        const next = { ...d, method };
        const mins = suggestThresholds(next, d.levels.length);
        return { ...next, levels: d.levels.map((l, i) => ({ ...l, min: mins[i] })) };
      }, "Change scoring");
    },

    /* ---- Severity levels ---- */
    /** Edits a level. A `min` must be a whole number between its neighbours'; returns false otherwise. */
    updateLevel(id: string, patch: LevelPatch) {
      const d = ref.current;
      const i = d.levels.findIndex((l) => l.id === id);
      if (i < 0) return false;
      const next: SeverityLevel = { ...d.levels[i] };
      if (patch.min !== undefined && i > 0) {
        const lo = d.levels[i - 1].min;
        const hi = d.levels[i + 1]?.min ?? Infinity;
        if (!Number.isInteger(patch.min) || patch.min <= lo || patch.min >= hi) return false;
        next.min = patch.min;
      }
      if (patch.label !== undefined) next.label = patch.label.slice(0, L.levelLabel);
      if (patch.action !== undefined) next.action = patch.action.slice(0, L.action);
      if (patch.color !== undefined) next.color = patch.color ? normalizeHex(patch.color) : null;
      return update((cur) => ({ ...cur, levels: cur.levels.map((l) => (l.id === id ? next : l)) }), "Edit severity level", `level:${id}:${Object.keys(patch).join()}`);
    },
    /** Adds a most severe level, starting halfway between the current top level and the highest score. Returns its id, or null at the limit. */
    addLevel(): string | null {
      const d = ref.current;
      if (d.levels.length >= limits.maxLevels) return null;
      const id = newId("level", d.levels.map((l) => l.id));
      const top = d.levels[d.levels.length - 1].min;
      const min = Math.max(top + 1, Math.ceil((top + scoreRange(d).max) / 2));
      update((cur) => ({ ...cur, levels: [...cur.levels, { id, label: "New level", min, action: "", color: null }] }), "Add severity level");
      return id;
    },
    removeLevel(id: string): SeverityLevel | null {
      const d = ref.current;
      const level = d.levels.find((l) => l.id === id);
      if (!level || d.levels.length <= limits.minLevels) return null;
      update((cur) => fixFirstLevel({ ...cur, levels: cur.levels.filter((l) => l.id !== id) }), `Delete severity level “${level.label || "Untitled"}”`);
      return level;
    },
    /** Spreads the thresholds so each level covers about the same number of heatmap cells. */
    spreadThresholds() {
      return update((d) => {
        const mins = suggestThresholds(d, d.levels.length);
        if (mins.every((m, i) => d.levels[i].min === m)) return d;
        return { ...d, levels: d.levels.map((l, i) => ({ ...l, min: mins[i] })) };
      }, "Spread thresholds");
    },
    setLabels(patch: Partial<RiskMatrixLabels>) {
      const clean: Partial<RiskMatrixLabels> = {};
      for (const [k, v] of Object.entries(patch) as [keyof RiskMatrixLabels, string][]) if (v.trim()) clean[k] = v.slice(0, L.label);
      if (!Object.keys(clean).length) return false;
      return update((d) => ({ ...d, labels: { ...d.labels, ...clean } }), "Edit labels", `labels:${Object.keys(clean).join()}`);
    },

    replace(next: RiskMatrixData) {
      update(() => next, "Import");
    },
    /** Restores the default content. The previous content can be brought back with Undo. */
    reset() {
      removeKey(storageKey);
      if (!update(() => fallback, "Reset")) setSaved(saveJson(storageKey, fallback));
    },
    /** Reverts the last change. Returns its label, or null when there is nothing to undo. */
    undo(): string | null {
      const last = history.current.pop();
      if (!last) return null;
      setUndoLabel(history.current[history.current.length - 1]?.label ?? null);
      ref.current = last.data;
      setData(last.data);
      return last.label;
    },
  };

  return { data, saved, limits, actions, canUndo: undoLabel !== null, undoLabel };
}

/** Appearance (theme, typography, options), persisted under its own key. */
export function useRiskAppearance(defaults: Partial<RiskMatrixAppearance> | undefined, storageKey: string, onChange?: (appearance: RiskMatrixAppearance) => void) {
  const fallback = useMemo(() => resolveAppearance(defaults), [defaults]);
  const [appearance, setAppearance] = useState<RiskMatrixAppearance>(() => loadJson(storageKey, (r) => parseAppearance(r, fallback), fallback));
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const first = useRef(true);
  useEffect(() => {
    saveJson(storageKey, appearance);
    if (first.current) first.current = false;
    else changeRef.current?.(appearance);
  }, [storageKey, appearance]);

  return {
    appearance,
    set: (patch: Partial<RiskMatrixAppearance>) => setAppearance((a) => ({ ...a, ...patch })),
    reset: () => {
      removeKey(storageKey);
      setAppearance(fallback);
    },
  };
}
