import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadJson, newId, removeKey, saveJson } from "@agile-infographics/core";
import {
  DEFAULT_VALUE_CHAIN_LIMITS,
  findCapability,
  isSafeHref,
  parseAppearance,
  parseValueChain,
  resolveAppearance,
  type Capability,
  type FieldRef,
  type Link,
  type Metadata,
  type Stage,
  type ValueChainAppearance,
  type ValueChainData,
  type ValueChainInput,
  type ValueChainLimits,
} from "../renderer";
import { DEFAULT_VALUE_CHAIN } from "./default-value-chain";

/** Structured stage fields (title and description are edited in place). */
export type StagePatch = Partial<Pick<Stage, "shortLabel" | "icon" | "color" | "category" | "tags" | "metadata" | "links">>;
/** Structured capability fields (title and description are edited in place). */
export type CapabilityPatch = Partial<Pick<Capability, "code" | "icon" | "category" | "owner" | "status" | "tags" | "metadata" | "links">>;

interface HistoryEntry {
  data: ValueChainData;
  label: string;
  key: string | null;
  at: number;
}

/** Typing in one field within this time counts as one change for Undo. */
const COALESCE_MS = 1500;
const MAX_HISTORY = 60;

const allIds = (d: ValueChainData) => d.stages.flatMap((s) => [s.id, ...s.capabilities.map((c) => c.id)]);

const fieldKey = (f: FieldRef) => ("id" in f ? `${f.kind}:${f.id}` : f.kind);

/**
 * Content state, validated edit actions, Undo and persistence for a Value
 * Chain & Capabilities infographic. Content is saved under `storageKey`;
 * anything read back is validated with `parseValueChain`.
 */
export function useValueChain(defaults: ValueChainInput, storageKey: string, limits: ValueChainLimits = DEFAULT_VALUE_CHAIN_LIMITS, onChange?: (data: ValueChainData) => void) {
  const fallback = useMemo(() => parseValueChain(defaults, limits) ?? (parseValueChain(DEFAULT_VALUE_CHAIN, limits) as ValueChainData), [defaults, limits]);
  const [data, setData] = useState<ValueChainData>(() => loadJson(storageKey, (r) => parseValueChain(r, limits), fallback));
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
  const update = useCallback((fn: (d: ValueChainData) => ValueChainData, label: string, key: string | null = null) => {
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
  const cleanTags = (tags: string[]) => [...new Set(tags.map((t) => t.trim().slice(0, L.tag)).filter(Boolean))].slice(0, limits.maxTags);
  const cleanMeta = (m: Metadata) =>
    Object.fromEntries(
      Object.entries(m)
        .map(([k, v]) => [k.trim().slice(0, L.metaKey), String(v).trim().slice(0, L.metaValue)])
        .filter(([k]) => k)
        .slice(0, limits.maxMetadata),
    );
  const cleanLinks = (links: Link[]) =>
    links
      .map((l) => ({ label: l.label.trim().slice(0, L.linkLabel), href: l.href.trim().slice(0, L.href) }))
      .filter((l) => isSafeHref(l.href))
      .slice(0, limits.maxLinks);

  const mapStage = (d: ValueChainData, id: string, fn: (s: Stage) => Stage): ValueChainData => {
    const i = d.stages.findIndex((s) => s.id === id);
    if (i < 0) return d;
    const stages = [...d.stages];
    stages[i] = fn(stages[i]);
    return { ...d, stages };
  };
  const mapCapability = (d: ValueChainData, id: string, fn: (c: Capability) => Capability): ValueChainData => {
    const found = findCapability(d, id);
    if (!found) return d;
    return mapStage(d, found.stage.id, (s) => ({ ...s, capabilities: s.capabilities.map((c) => (c.id === id ? fn(c) : c)) }));
  };

  const actions = {
    /** Sets the value of any inline text field. */
    setField(field: FieldRef, value: string) {
      const key = fieldKey(field);
      switch (field.kind) {
        case "stageTitle":
          return update((d) => mapStage(d, field.id, (s) => ({ ...s, title: value.slice(0, L.stageTitle) })), "Edit stage title", key);
        case "stageDescription":
          return update((d) => mapStage(d, field.id, (s) => ({ ...s, description: value.slice(0, L.stageDescription) })), "Edit stage description", key);
        case "capabilityTitle":
          return update((d) => mapCapability(d, field.id, (c) => ({ ...c, title: value.slice(0, L.capabilityTitle) })), "Edit capability title", key);
        case "capabilityDescription":
          return update((d) => mapCapability(d, field.id, (c) => ({ ...c, description: value.slice(0, L.capabilityDescription) })), "Edit capability description", key);
        case "stagesLabel":
        case "capabilitiesLabel":
          return update((d) => ({ ...d, [field.kind]: value.slice(0, L.rowLabel) }), "Edit row header", key);
        default: {
          const kind = field.kind as "title" | "subtitle" | "kicker";
          return update((d) => ({ ...d, [kind]: value.slice(0, L[kind]) }), `Edit ${kind}`, key);
        }
      }
    },
    updateStage(id: string, patch: StagePatch) {
      const clean: StagePatch = { ...patch };
      if (clean.shortLabel !== undefined) clean.shortLabel = clean.shortLabel.slice(0, L.shortLabel);
      if (clean.category !== undefined) clean.category = clean.category.slice(0, L.category);
      if (clean.tags) clean.tags = cleanTags(clean.tags);
      if (clean.metadata) clean.metadata = cleanMeta(clean.metadata);
      if (clean.links) clean.links = cleanLinks(clean.links);
      return update((d) => mapStage(d, id, (s) => ({ ...s, ...clean })), "Edit stage details", `stage:${id}:${Object.keys(clean).join()}`);
    },
    updateCapability(id: string, patch: CapabilityPatch) {
      const clean: CapabilityPatch = { ...patch };
      if (clean.code !== undefined) clean.code = clean.code.slice(0, L.code);
      if (clean.category !== undefined) clean.category = clean.category.slice(0, L.category);
      if (clean.owner !== undefined) clean.owner = clean.owner.slice(0, L.owner);
      if (clean.tags) clean.tags = cleanTags(clean.tags);
      if (clean.metadata) clean.metadata = cleanMeta(clean.metadata);
      if (clean.links) clean.links = cleanLinks(clean.links);
      return update((d) => mapCapability(d, id, (c) => ({ ...c, ...clean })), "Edit capability details", `cap:${id}:${Object.keys(clean).join()}`);
    },
    /** Adds a stage after `afterId` (or at the end). Returns its id, or null at the limit. */
    addStage(afterId?: string | null): string | null {
      const d = ref.current;
      if (d.stages.length >= limits.maxStages) return null;
      const id = newId("st", allIds(d));
      const stage: Stage = { id, title: "New stage", description: "", shortLabel: "", icon: null, color: null, category: "", tags: [], metadata: {}, links: [], capabilities: [] };
      update((cur) => {
        const at = afterId ? cur.stages.findIndex((s) => s.id === afterId) + 1 : cur.stages.length;
        const index = at <= 0 ? cur.stages.length : at;
        return { ...cur, stages: [...cur.stages.slice(0, index), stage, ...cur.stages.slice(index)] };
      }, "Add stage");
      return id;
    },
    /** Deletes a stage with its capabilities. Returns it, or null when it is the last one. */
    removeStage(id: string): Stage | null {
      const d = ref.current;
      const stage = d.stages.find((s) => s.id === id);
      if (!stage || d.stages.length <= limits.minStages) return null;
      update((cur) => ({ ...cur, stages: cur.stages.filter((s) => s.id !== id) }), `Delete stage “${stage.title || "Untitled"}”`);
      return stage;
    },
    /** Moves a stage; its capabilities move with it. */
    moveStage(id: string, delta: number) {
      return update((cur) => {
        const from = cur.stages.findIndex((s) => s.id === id);
        const to = from + delta;
        if (from < 0 || to < 0 || to >= cur.stages.length) return cur;
        const stages = [...cur.stages];
        const [moving] = stages.splice(from, 1);
        stages.splice(to, 0, moving);
        return { ...cur, stages };
      }, "Move stage");
    },
    /** Adds a capability to a stage after `afterId` (or at the end). Returns its id, or null at the limit. */
    addCapability(stageId: string, afterId?: string | null): string | null {
      const d = ref.current;
      const stage = d.stages.find((s) => s.id === stageId);
      if (!stage || stage.capabilities.length >= limits.maxCapabilities) return null;
      const id = newId("cap", allIds(d));
      const cap: Capability = { id, title: "New capability", description: "", code: "", icon: null, category: "", owner: "", status: "", tags: [], metadata: {}, links: [] };
      update(
        (cur) =>
          mapStage(cur, stageId, (s) => {
            const at = afterId ? s.capabilities.findIndex((c) => c.id === afterId) + 1 : s.capabilities.length;
            const index = at <= 0 ? s.capabilities.length : at;
            return { ...s, capabilities: [...s.capabilities.slice(0, index), cap, ...s.capabilities.slice(index)] };
          }),
        "Add capability",
      );
      return id;
    },
    removeCapability(id: string): Capability | null {
      const found = findCapability(ref.current, id);
      if (!found) return null;
      update((cur) => mapStage(cur, found.stage.id, (s) => ({ ...s, capabilities: s.capabilities.filter((c) => c.id !== id) })), `Delete capability “${found.capability.title || "Untitled"}”`);
      return found.capability;
    },
    /** Moves a capability up or down within its stage. */
    moveCapability(id: string, delta: number) {
      const found = findCapability(ref.current, id);
      if (!found) return false;
      return update(
        (cur) =>
          mapStage(cur, found.stage.id, (s) => {
            const to = found.index + delta;
            if (to < 0 || to >= s.capabilities.length) return s;
            const capabilities = [...s.capabilities];
            const [moving] = capabilities.splice(found.index, 1);
            capabilities.splice(to, 0, moving);
            return { ...s, capabilities };
          }),
        "Move capability",
      );
    },
    /** Moves a capability to another stage (at the end, or at `index`). False when the target is full. */
    moveCapabilityToStage(id: string, targetStageId: string, index?: number) {
      const d = ref.current;
      const found = findCapability(d, id);
      const target = d.stages.find((s) => s.id === targetStageId);
      if (!found || !target || target.id === found.stage.id || target.capabilities.length >= limits.maxCapabilities) return false;
      return update((cur) => {
        const without = mapStage(cur, found.stage.id, (s) => ({ ...s, capabilities: s.capabilities.filter((c) => c.id !== id) }));
        return mapStage(without, targetStageId, (s) => {
          const at = index === undefined ? s.capabilities.length : Math.max(0, Math.min(index, s.capabilities.length));
          return { ...s, capabilities: [...s.capabilities.slice(0, at), found.capability, ...s.capabilities.slice(at)] };
        });
      }, `Move capability to “${target.title || "Untitled"}”`);
    },
    replace(next: ValueChainData) {
      update(() => next, "Import");
    },
    /** Restores the default content. The previous content can be brought back with Undo. */
    reset() {
      removeKey(storageKey);
      // Already the default content: nothing to undo, but it must be stored again.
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

/** Appearance (theme, typography, layout options), persisted under its own key. */
export function useValueChainAppearance(defaults: Partial<ValueChainAppearance> | undefined, storageKey: string, onChange?: (appearance: ValueChainAppearance) => void) {
  const fallback = useMemo(() => resolveAppearance(defaults), [defaults]);
  const [appearance, setAppearance] = useState<ValueChainAppearance>(() => loadJson(storageKey, (r) => parseAppearance(r, fallback), fallback));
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
    set: (patch: Partial<ValueChainAppearance>) => setAppearance((a) => ({ ...a, ...patch })),
    reset: () => {
      removeKey(storageKey);
      setAppearance(fallback);
    },
  };
}
