import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadJson, newId, normalizeHex, removeKey, saveJson } from "@agile-infographics/core";
import {
  DEFAULT_MATRIX_LIMITS,
  findActivity,
  parseAppearance,
  parseResponsibilityMatrix,
  resolveAppearance,
  type Activity,
  type FieldRef,
  type ResponsibilityCode,
  type ResponsibilityMatrixAppearance,
  type ResponsibilityMatrixData,
  type ResponsibilityMatrixInput,
  type ResponsibilityMatrixLimits,
  type Role,
  type Section,
} from "../renderer";
import { DEFAULT_MATRIX } from "./default-matrix";

/** Structured role fields (the name is edited in place). */
export type RolePatch = Partial<Pick<Role, "shortName" | "description" | "group">>;
/** Structured section fields (name and reference are edited in place). */
export type SectionPatch = Partial<Pick<Section, "description" | "reference">>;
/** Structured activity fields (name, description and reference are also edited in place). */
export type ActivityPatch = Partial<Pick<Activity, "description" | "reference">>;
/** A code's fields; changing `id` renames the code in every cell that uses it. */
export type CodePatch = Partial<ResponsibilityCode>;
export type LabelsPatch = Partial<Pick<ResponsibilityMatrixData, "sectionLabel" | "sectionsLabel">>;

interface HistoryEntry {
  data: ResponsibilityMatrixData;
  label: string;
  key: string | null;
  at: number;
}

/** Typing in one field within this time counts as one change for Undo. */
const COALESCE_MS = 1500;
const MAX_HISTORY = 60;

const allIds = (d: ResponsibilityMatrixData) => [...d.roles.map((r) => r.id), ...d.sections.flatMap((s) => [s.id, ...s.activities.map((a) => a.id)])];
const fieldKey = (f: FieldRef) => ("id" in f ? `${f.kind}:${f.id}` : f.kind);
const move = <T,>(list: readonly T[], from: number, to: number): T[] => {
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
};

/**
 * Content state, validated edit actions, Undo and persistence for a
 * Responsibility Matrix. Content is saved under `storageKey`; anything read
 * back is validated with `parseResponsibilityMatrix`.
 */
export function useResponsibilityMatrix(
  defaults: ResponsibilityMatrixInput,
  storageKey: string,
  limits: ResponsibilityMatrixLimits = DEFAULT_MATRIX_LIMITS,
  onChange?: (data: ResponsibilityMatrixData) => void,
) {
  const fallback = useMemo(() => parseResponsibilityMatrix(defaults, limits) ?? (parseResponsibilityMatrix(DEFAULT_MATRIX, limits) as ResponsibilityMatrixData), [defaults, limits]);
  const [data, setData] = useState<ResponsibilityMatrixData>(() => loadJson(storageKey, (r) => parseResponsibilityMatrix(r, limits), fallback));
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
  const update = useCallback((fn: (d: ResponsibilityMatrixData) => ResponsibilityMatrixData, label: string, key: string | null = null) => {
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
  const mapRole = (d: ResponsibilityMatrixData, id: string, fn: (r: Role) => Role): ResponsibilityMatrixData => {
    const i = d.roles.findIndex((r) => r.id === id);
    if (i < 0) return d;
    const roles = [...d.roles];
    roles[i] = fn(roles[i]);
    return { ...d, roles };
  };
  const mapSection = (d: ResponsibilityMatrixData, id: string, fn: (s: Section) => Section): ResponsibilityMatrixData => {
    const i = d.sections.findIndex((s) => s.id === id);
    if (i < 0) return d;
    const sections = [...d.sections];
    sections[i] = fn(sections[i]);
    return { ...d, sections };
  };
  const mapActivity = (d: ResponsibilityMatrixData, id: string, fn: (a: Activity) => Activity): ResponsibilityMatrixData => {
    const found = findActivity(d, id);
    if (!found) return d;
    return mapSection(d, found.section.id, (s) => ({ ...s, activities: s.activities.map((a) => (a.id === id ? fn(a) : a)) }));
  };
  const total = (d: ResponsibilityMatrixData) => d.sections.reduce((n, s) => n + s.activities.length, 0);

  const actions = {
    /** Sets the value of any inline text field. */
    setField(field: FieldRef, value: string) {
      const key = fieldKey(field);
      switch (field.kind) {
        case "roleName":
          return update((d) => mapRole(d, field.id, (r) => ({ ...r, name: value.slice(0, L.roleName) })), "Edit role name", key);
        case "sectionName":
          return update((d) => mapSection(d, field.id, (s) => ({ ...s, name: value.slice(0, L.sectionName) })), "Edit section name", key);
        case "sectionReference":
          return update((d) => mapSection(d, field.id, (s) => ({ ...s, reference: value.trim().slice(0, L.reference) })), "Edit section reference", key);
        case "activityName":
          return update((d) => mapActivity(d, field.id, (a) => ({ ...a, name: value.slice(0, L.activityName) })), "Edit activity", key);
        case "activityDescription":
          return update((d) => mapActivity(d, field.id, (a) => ({ ...a, description: value.slice(0, L.activityDescription) })), "Edit activity description", key);
        case "referenceLabel":
        case "activityLabel":
          return update((d) => ({ ...d, [field.kind]: value.slice(0, L.columnLabel) }), "Edit column header", key);
        default: {
          const kind = field.kind as "title" | "subtitle" | "kicker";
          return update((d) => ({ ...d, [kind]: value.slice(0, L[kind]) }), `Edit ${kind}`, key);
        }
      }
    },
    /** Sets (or with "" clears) the code of one role for one activity. */
    setCell(activityId: string, roleId: string, codeId: string) {
      return update(
        (d) => {
          if (!d.roles.some((r) => r.id === roleId)) return d;
          if (codeId && !d.codes.some((c) => c.id === codeId)) return d;
          return mapActivity(d, activityId, (a) => {
            if ((a.assignments[roleId] ?? "") === codeId) return a;
            const assignments = { ...a.assignments };
            if (codeId) assignments[roleId] = codeId;
            else delete assignments[roleId];
            return { ...a, assignments };
          });
        },
        codeId ? `Set ${codeId}` : "Clear assignment",
      );
    },

    /* ---- Roles ---- */
    updateRole(id: string, patch: RolePatch) {
      const clean: RolePatch = {};
      if (patch.shortName !== undefined) clean.shortName = patch.shortName.trim().slice(0, L.shortName);
      if (patch.description !== undefined) clean.description = patch.description.slice(0, L.roleDescription);
      if (patch.group !== undefined) clean.group = patch.group.trim().slice(0, L.group);
      return update((d) => mapRole(d, id, (r) => ({ ...r, ...clean })), "Edit role details", `role:${id}:${Object.keys(clean).join()}`);
    },
    /** Adds a role after `afterId` (or at the end). Returns its id, or null at the limit. */
    addRole(afterId?: string | null): string | null {
      const d = ref.current;
      if (d.roles.length >= limits.maxRoles) return null;
      const id = newId("role", allIds(d));
      const at = afterId ? d.roles.findIndex((r) => r.id === afterId) + 1 : d.roles.length;
      const group = afterId ? (d.roles.find((r) => r.id === afterId)?.group ?? "") : "";
      const role: Role = { id, name: "New role", shortName: "", description: "", group };
      update((cur) => ({ ...cur, roles: [...cur.roles.slice(0, at || cur.roles.length), role, ...cur.roles.slice(at || cur.roles.length)] }), "Add role");
      return id;
    },
    /** Deletes a role and its assignments. Returns it, or null when it is the last one. */
    removeRole(id: string): Role | null {
      const d = ref.current;
      const role = d.roles.find((r) => r.id === id);
      if (!role || d.roles.length <= limits.minRoles) return null;
      update(
        (cur) => ({
          ...cur,
          roles: cur.roles.filter((r) => r.id !== id),
          sections: cur.sections.map((s) => ({
            ...s,
            activities: s.activities.map((a) => {
              if (!(id in a.assignments)) return a;
              const assignments = { ...a.assignments };
              delete assignments[id];
              return { ...a, assignments };
            }),
          })),
        }),
        `Delete role “${role.name || "Untitled"}”`,
      );
      return role;
    },
    moveRole(id: string, delta: number) {
      return update((cur) => {
        const from = cur.roles.findIndex((r) => r.id === id);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= cur.roles.length) return cur;
        return { ...cur, roles: move(cur.roles, from, to) };
      }, "Move role");
    },

    /* ---- Sections ---- */
    updateSection(id: string, patch: SectionPatch) {
      const clean: SectionPatch = {};
      if (patch.description !== undefined) clean.description = patch.description.slice(0, L.sectionDescription);
      if (patch.reference !== undefined) clean.reference = patch.reference.trim().slice(0, L.reference);
      return update((d) => mapSection(d, id, (s) => ({ ...s, ...clean })), "Edit section details", `section:${id}:${Object.keys(clean).join()}`);
    },
    addSection(afterId?: string | null): string | null {
      const d = ref.current;
      if (d.sections.length >= limits.maxSections) return null;
      const id = newId("sec", allIds(d));
      const section: Section = { id, name: `New ${d.sectionLabel.toLowerCase()}`, reference: "", description: "", activities: [] };
      update((cur) => {
        const at = afterId ? cur.sections.findIndex((s) => s.id === afterId) + 1 : cur.sections.length;
        const index = at <= 0 ? cur.sections.length : at;
        return { ...cur, sections: [...cur.sections.slice(0, index), section, ...cur.sections.slice(index)] };
      }, `Add ${d.sectionLabel.toLowerCase()}`);
      return id;
    },
    /** Deletes a section with its activities. Returns it, or null when it is the last one. */
    removeSection(id: string): Section | null {
      const d = ref.current;
      const section = d.sections.find((s) => s.id === id);
      if (!section || d.sections.length <= limits.minSections) return null;
      update((cur) => ({ ...cur, sections: cur.sections.filter((s) => s.id !== id) }), `Delete ${d.sectionLabel.toLowerCase()} “${section.name || "Untitled"}”`);
      return section;
    },
    moveSection(id: string, delta: number) {
      return update((cur) => {
        const from = cur.sections.findIndex((s) => s.id === id);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= cur.sections.length) return cur;
        return { ...cur, sections: move(cur.sections, from, to) };
      }, `Move ${ref.current.sectionLabel.toLowerCase()}`);
    },

    /* ---- Activities ---- */
    updateActivity(id: string, patch: ActivityPatch) {
      const clean: ActivityPatch = {};
      if (patch.description !== undefined) clean.description = patch.description.slice(0, L.activityDescription);
      if (patch.reference !== undefined) clean.reference = patch.reference.trim().slice(0, L.reference);
      return update((d) => mapActivity(d, id, (a) => ({ ...a, ...clean })), "Edit activity details", `activity:${id}:${Object.keys(clean).join()}`);
    },
    /** Adds an activity to a section after `afterId` (or at the end). Returns its id, or null at a limit. */
    addActivity(sectionId: string, afterId?: string | null): string | null {
      const d = ref.current;
      const section = d.sections.find((s) => s.id === sectionId);
      if (!section || section.activities.length >= limits.maxActivitiesPerSection || total(d) >= limits.maxActivities) return null;
      const id = newId("act", allIds(d));
      const activity: Activity = { id, name: "New activity", description: "", reference: "", assignments: {} };
      update(
        (cur) =>
          mapSection(cur, sectionId, (s) => {
            const at = afterId ? s.activities.findIndex((a) => a.id === afterId) + 1 : s.activities.length;
            const index = at <= 0 ? s.activities.length : at;
            return { ...s, activities: [...s.activities.slice(0, index), activity, ...s.activities.slice(index)] };
          }),
        "Add activity",
      );
      return id;
    },
    removeActivity(id: string): Activity | null {
      const found = findActivity(ref.current, id);
      if (!found) return null;
      update((cur) => mapSection(cur, found.section.id, (s) => ({ ...s, activities: s.activities.filter((a) => a.id !== id) })), `Delete activity “${found.activity.name || "Untitled"}”`);
      return found.activity;
    },
    moveActivity(id: string, delta: number) {
      const found = findActivity(ref.current, id);
      if (!found) return false;
      return update(
        (cur) =>
          mapSection(cur, found.section.id, (s) => {
            const to = found.index + delta;
            if (to < 0 || to >= s.activities.length) return s;
            return { ...s, activities: move(s.activities, found.index, to) };
          }),
        "Move activity",
      );
    },
    /** Moves an activity (with its assignments) to the end of another section. False when the target is full. */
    moveActivityToSection(id: string, targetSectionId: string) {
      const d = ref.current;
      const found = findActivity(d, id);
      const target = d.sections.find((s) => s.id === targetSectionId);
      if (!found || !target || target.id === found.section.id || target.activities.length >= limits.maxActivitiesPerSection) return false;
      return update((cur) => {
        const without = mapSection(cur, found.section.id, (s) => ({ ...s, activities: s.activities.filter((a) => a.id !== id) }));
        return mapSection(without, targetSectionId, (s) => ({ ...s, activities: [...s.activities, found.activity] }));
      }, `Move activity to “${target.name || "Untitled"}”`);
    },

    /* ---- Codes and labels ---- */
    /** Edits a code. A new `id` is applied to every cell that used the old one; returns false when it is invalid or taken. */
    updateCode(id: string, patch: CodePatch) {
      const d = ref.current;
      const code = d.codes.find((c) => c.id === id);
      if (!code) return false;
      const next: ResponsibilityCode = { ...code };
      if (patch.id !== undefined) {
        const nid = patch.id.trim();
        if (!nid || nid.length > L.codeId || /\s/.test(nid) || d.codes.some((c) => c.id !== id && c.id.toUpperCase() === nid.toUpperCase())) return false;
        next.id = nid;
      }
      if (patch.label !== undefined) next.label = patch.label.slice(0, L.codeLabel);
      if (patch.description !== undefined) next.description = patch.description.slice(0, L.codeDescription);
      if (patch.means !== undefined) next.means = [...new Set(patch.means)];
      if (patch.color !== undefined) next.color = patch.color ? normalizeHex(patch.color) : null;
      return update(
        (cur) => ({
          ...cur,
          codes: cur.codes.map((c) => (c.id === id ? next : c)),
          sections:
            next.id === id
              ? cur.sections
              : cur.sections.map((s) => ({
                  ...s,
                  activities: s.activities.map((a) => ({ ...a, assignments: Object.fromEntries(Object.entries(a.assignments).map(([r, c]) => [r, c === id ? next.id : c])) })),
                })),
        }),
        "Edit code",
        `code:${id}:${Object.keys(patch).join()}`,
      );
    },
    /** Adds a code with the first free id of the form X, X2, X3… Returns its id, or null at the limit. */
    addCode(): string | null {
      const d = ref.current;
      if (d.codes.length >= limits.maxCodes) return null;
      const taken = new Set(d.codes.map((c) => c.id.toUpperCase()));
      let id = "S";
      for (let n = 2; taken.has(id.toUpperCase()); n++) id = `S${n}`;
      update((cur) => ({ ...cur, codes: [...cur.codes, { id, label: "Supports", description: "", means: [], color: null }] }), "Add code");
      return id;
    },
    /** Deletes a code and clears every cell that used it (Undo brings both back). Returns the number of cells cleared, or null. */
    removeCode(id: string): number | null {
      const d = ref.current;
      if (d.codes.length <= 1 || !d.codes.some((c) => c.id === id)) return null;
      let cleared = 0;
      for (const s of d.sections) for (const a of s.activities) for (const c of Object.values(a.assignments)) if (c === id) cleared++;
      update(
        (cur) => ({
          ...cur,
          codes: cur.codes.filter((c) => c.id !== id),
          sections: cur.sections.map((s) => ({ ...s, activities: s.activities.map((a) => ({ ...a, assignments: Object.fromEntries(Object.entries(a.assignments).filter(([, c]) => c !== id)) })) })),
        }),
        `Delete code “${id}”`,
      );
      return cleared;
    },
    setLabels(patch: LabelsPatch) {
      const clean: LabelsPatch = {};
      if (patch.sectionLabel !== undefined) clean.sectionLabel = patch.sectionLabel.slice(0, L.columnLabel);
      if (patch.sectionsLabel !== undefined) clean.sectionsLabel = patch.sectionsLabel.slice(0, L.columnLabel);
      return update((d) => ({ ...d, ...clean }), "Edit labels", `labels:${Object.keys(clean).join()}`);
    },

    replace(next: ResponsibilityMatrixData) {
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
export function useMatrixAppearance(defaults: Partial<ResponsibilityMatrixAppearance> | undefined, storageKey: string, onChange?: (appearance: ResponsibilityMatrixAppearance) => void) {
  const fallback = useMemo(() => resolveAppearance(defaults), [defaults]);
  const [appearance, setAppearance] = useState<ResponsibilityMatrixAppearance>(() => loadJson(storageKey, (r) => parseAppearance(r, fallback), fallback));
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
    set: (patch: Partial<ResponsibilityMatrixAppearance>) => setAppearance((a) => ({ ...a, ...patch })),
    reset: () => {
      removeKey(storageKey);
      setAppearance(fallback);
    },
  };
}
