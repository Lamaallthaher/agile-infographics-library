import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { EditableText, generatePalette, readableOn } from "@agile-infographics/core";
import {
  countCapabilities,
  DEFAULT_VALUE_CHAIN_LIMITS,
  EMPTY_SELECTION,
  findCapability,
  paletteToValueChainTheme,
  resolveSelection,
  stageColors,
  ValueChainCapabilities,
  type FieldRef,
  type TextSlotProps,
  type ValueChainAppearance,
  type ValueChainData,
  type ValueChainInput,
  type ValueChainLayout,
  type ValueChainLimits,
  type ValueChainSelection,
  type ValueChainSlots,
} from "../renderer";
import { CapabilityInspector, StageInspector, ValueChainAppearancePanel, ValueChainDataPanel } from "./panels";
import { useValueChain, useValueChainAppearance } from "./useValueChain";
import "./value-chain-editor.css";

export interface ValueChainCapabilitiesEditorProps {
  /** Initial content (used until the user edits it, and by "Reset to default"). */
  defaultData: ValueChainInput;
  /** Local Storage key for the content; the appearance uses `${storageKey}.appearance`. */
  storageKey: string;
  defaultAppearance?: Partial<ValueChainAppearance>;
  limits?: ValueChainLimits;
  /** Display only: the stored content and appearance with no editing controls (for viewers who may not edit). */
  readOnly?: boolean;
  onChange?: (data: ValueChainData) => void;
  onAppearanceChange?: (appearance: ValueChainAppearance) => void;
  /** Called when the viewer switches between the Horizontal and Vertical layouts. */
  onLayoutChange?: (layout: ValueChainLayout) => void;
}

type Ctx = {
  actions: ReturnType<typeof useValueChain>["actions"];
  limits: ValueChainLimits;
  register: (key: string, el: HTMLTextAreaElement | null) => void;
};
const EditorCtx = createContext<Ctx | null>(null);

const fieldKey = (f: FieldRef) => ("id" in f ? `${f.kind}:${f.id}` : f.kind);

/** Accessible name, length limit and whether an empty value is restored, per field. */
function fieldInfo(field: FieldRef, L: ValueChainLimits["maxLength"]): { label: string; max: number; required: boolean } {
  switch (field.kind) {
    case "stageTitle":
      return { label: "Stage title", max: L.stageTitle, required: true };
    case "stageDescription":
      return { label: "Stage description", max: L.stageDescription, required: false };
    case "capabilityTitle":
      return { label: "Capability title", max: L.capabilityTitle, required: true };
    case "capabilityDescription":
      return { label: "Capability description", max: L.capabilityDescription, required: false };
    case "stagesLabel":
      return { label: "Stages row header", max: L.rowLabel, required: false };
    case "capabilitiesLabel":
      return { label: "Capabilities row header", max: L.rowLabel, required: false };
    case "kicker":
      return { label: "Kicker", max: L.kicker, required: false };
    case "title":
      return { label: "Infographic title", max: L.title, required: false };
    default:
      return { label: "Introduction", max: L.subtitle, required: false };
  }
}

/** The editable Text slot: a stable component, so fields never remount while typing. */
function EditorText({ field, value, className, placeholder, multiline }: TextSlotProps) {
  const ctx = useContext(EditorCtx)!;
  const { label, max, required } = fieldInfo(field, ctx.limits.maxLength);
  return (
    <EditableText
      inputRef={(el) => ctx.register(fieldKey(field), el)}
      className={className}
      value={value}
      label={label}
      placeholder={placeholder}
      multiline={multiline}
      required={required}
      maxLength={max}
      onChange={(v) => ctx.actions.setField(field, v)}
    />
  );
}

const PATH_D = {
  left: "M10 3.5 5.5 8l4.5 4.5",
  right: "M6 3.5 10.5 8 6 12.5",
  up: "M3.5 10 8 5.5l4.5 4.5",
  down: "M3.5 6 8 10.5 12.5 6",
  toPrev: "M9.5 3.5 5 8l4.5 4.5M13 8H5",
  toNext: "M6.5 3.5 11 8l-4.5 4.5M3 8h8",
  plus: "M8 3.5v9M3.5 8h9",
  trash: "M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5",
  check: "M3.5 8.5 6.5 11.5 12.5 4.5",
  close: "M4.5 4.5l7 7M11.5 4.5l-7 7",
  undo: "M5.5 4 2.5 7l3 3M3 7h6.5a3.5 3.5 0 0 1 0 7H7",
};
const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d={d} />
  </svg>
);

/**
 * The Value Chain & Capabilities infographic with everything editable in
 * place: click any title or description to change it, use the small controls
 * on each stage and capability to reorder, insert, move between stages or
 * delete, select an item for its icon, colour, category, owner, status, tags,
 * details and links, Undo any change, and tune the look in the Appearance
 * panel. With `readOnly` it renders the stored infographic with no editing
 * controls; the Horizontal / Vertical switch works in both.
 */
export function ValueChainCapabilitiesEditor({
  defaultData,
  storageKey,
  defaultAppearance,
  limits = DEFAULT_VALUE_CHAIN_LIMITS,
  readOnly = false,
  onChange,
  onAppearanceChange,
  onLayoutChange,
}: ValueChainCapabilitiesEditorProps) {
  const { data, saved, actions, canUndo, undoLabel } = useValueChain(defaultData, storageKey, limits, onChange);
  const look = useValueChainAppearance(defaultAppearance, `${storageKey}.appearance`, onAppearanceChange);
  const { appearance } = look;
  const theme = useMemo(
    () => paletteToValueChainTheme(generatePalette(appearance.base), { secondary: appearance.secondary, scheme: appearance.scheme, overrides: appearance.overrides }),
    [appearance.base, appearance.secondary, appearance.scheme, appearance.overrides],
  );

  // The layout and the selection live here, so switching layouts or Edit / Display never resets them.
  const [layout, setLayoutState] = useState<ValueChainLayout>(appearance.defaultLayout);
  const setLayout = (next: ValueChainLayout) => {
    setLayoutState(next);
    onLayoutChange?.(next);
  };
  const [rawSelection, setSelection] = useState<ValueChainSelection>(EMPTY_SELECTION);
  const selection = resolveSelection(data, rawSelection);
  const [toast, setToast] = useState<string | null>(null);
  const [resetArmed, setResetArmed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const fields = useRef(new Map<string, HTMLTextAreaElement>());
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [pendingButton, setPendingButton] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingFocus) return;
    const el = fields.current.get(pendingFocus);
    if (el) {
      el.focus();
      el.select();
    }
    setPendingFocus(null);
  }, [pendingFocus, data]);
  useEffect(() => {
    if (!pendingButton) return;
    const el = rootRef.current?.querySelector<HTMLButtonElement>(pendingButton);
    // At the end of a list the button just used is disabled: keep focus in the same toolbar.
    (el && !el.disabled ? el : el?.closest(".vcce-tools")?.querySelector<HTMLButtonElement>("button:not(:disabled)"))?.focus();
    setPendingButton(null);
  }, [pendingButton, data]);
  // The deletion toast goes away after a while, or as soon as another change is made.
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (toast && undoLabel !== toast) setToast(null);
  }, [undoLabel, toast]);
  useEffect(() => {
    if (!resetArmed) return;
    const t = window.setTimeout(() => setResetArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [resetArmed]);

  const ctx: Ctx = {
    actions,
    limits,
    register: (key, el) => {
      if (el) fields.current.set(key, el);
      else fields.current.delete(key);
    },
  };

  if (readOnly) {
    return (
      <div className="vcce-readonly" data-component="value-chain-capabilities">
        <ValueChainCapabilities data={data} appearance={appearance} limits={limits} layout={layout} onLayoutChange={setLayout} selection={rawSelection} onSelect={setSelection} />
      </div>
    );
  }

  const stages = data.stages;
  const colors = stageColors(stages, theme, appearance.stageColoring);

  function addStage(afterId?: string | null) {
    const id = actions.addStage(afterId);
    if (!id) return;
    setSelection({ stageId: id, capabilityId: null });
    setAnnouncement("Stage added.");
    setPendingFocus(`stageTitle:${id}`);
  }
  function addCapability(stageId: string, afterId?: string | null) {
    const id = actions.addCapability(stageId, afterId);
    if (!id) return;
    setSelection({ stageId, capabilityId: id });
    setAnnouncement("Capability added.");
    setPendingFocus(`capabilityTitle:${id}`);
  }
  function removeStage(id: string) {
    const removed = actions.removeStage(id);
    if (!removed) return;
    setSelection(EMPTY_SELECTION);
    const label = `Delete stage “${removed.title || "Untitled"}”`;
    setToast(label);
    setAnnouncement(`Stage “${removed.title}” deleted with ${removed.capabilities.length} capabilities. Undo is available.`);
  }
  function removeCapability(id: string) {
    const removed = actions.removeCapability(id);
    if (!removed) return;
    setSelection((s) => ({ stageId: s.stageId, capabilityId: null }));
    setToast(`Delete capability “${removed.title || "Untitled"}”`);
    setAnnouncement(`Capability “${removed.title}” deleted. Undo is available.`);
  }
  function undo() {
    const label = actions.undo();
    setToast(null);
    setAnnouncement(label ? `Undone: ${label}.` : "Nothing to undo.");
  }
  function moveStage(id: string, delta: number, action: string) {
    actions.moveStage(id, delta);
    setPendingButton(`[data-tools-for="${id}"] [data-action="${action}"]`);
    setAnnouncement(delta < 0 ? "Stage moved earlier." : "Stage moved later.");
  }
  function moveCapability(id: string, delta: number, action: string) {
    actions.moveCapability(id, delta);
    setPendingButton(`[data-capability="${id}"] [data-action="${action}"]`);
    setAnnouncement(delta < 0 ? "Capability moved up." : "Capability moved down.");
  }
  function moveCapabilityToStage(id: string, targetStageId: string, action?: string) {
    if (!actions.moveCapabilityToStage(id, targetStageId)) return;
    const target = stages.find((s) => s.id === targetStageId);
    setSelection({ stageId: targetStageId, capabilityId: id });
    if (action) setPendingButton(`[data-capability="${id}"] [data-action="${action}"]`);
    setAnnouncement(`Capability moved to “${target?.title ?? ""}”.`);
  }
  function reset() {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    actions.reset();
    look.reset();
    setResetArmed(false);
    setToast(null);
    setSelection(EMPTY_SELECTION);
    setAnnouncement("Reset to the default content and appearance. Undo brings the content back.");
  }

  const vertical = layout === "vertical";
  const slots: ValueChainSlots = {
    Text: EditorText,
    stageToolbar: (s, i, count) => (
      <div className="vcce-tools" role="group" aria-label={`Stage ${i + 1} actions`}>
        <button type="button" data-action="earlier" aria-label="Move stage earlier" title="Move earlier" disabled={i <= 0} onClick={() => moveStage(s.id, -1, "earlier")}>
          <Svg d={vertical ? PATH_D.up : PATH_D.left} />
        </button>
        <button type="button" data-action="later" aria-label="Move stage later" title="Move later" disabled={i >= count - 1} onClick={() => moveStage(s.id, 1, "later")}>
          <Svg d={vertical ? PATH_D.down : PATH_D.right} />
        </button>
        <button type="button" data-action="insert" aria-label="Add a stage after this one" title="Add stage after" disabled={count >= limits.maxStages} onClick={() => addStage(s.id)}>
          <Svg d={PATH_D.plus} />
        </button>
        <button
          type="button"
          data-action="delete"
          className="is-danger"
          aria-label={`Delete stage ${s.title}`}
          title={count <= limits.minStages ? "At least one stage is needed" : "Delete stage and its capabilities"}
          disabled={count <= limits.minStages}
          onClick={() => removeStage(s.id)}
        >
          <Svg d={PATH_D.trash} />
        </button>
      </div>
    ),
    capabilityToolbar: (s, c, index, stageIndex) => {
      const prev = stages[stageIndex - 1];
      const next = stages[stageIndex + 1];
      return (
        <div className="vcce-tools vcce-card-tools" role="group" aria-label="Capability actions">
          <button type="button" data-action="up" aria-label="Move capability up" title="Move up" disabled={index <= 0} onClick={() => moveCapability(c.id, -1, "up")}>
            <Svg d={PATH_D.up} />
          </button>
          <button type="button" data-action="down" aria-label="Move capability down" title="Move down" disabled={index >= s.capabilities.length - 1} onClick={() => moveCapability(c.id, 1, "down")}>
            <Svg d={PATH_D.down} />
          </button>
          <button
            type="button"
            data-action="to-prev"
            aria-label={prev ? `Move capability to the previous stage, ${prev.title}` : "Move capability to the previous stage"}
            title="Move to previous stage"
            disabled={!prev || prev.capabilities.length >= limits.maxCapabilities}
            onClick={() => prev && moveCapabilityToStage(c.id, prev.id, "to-prev")}
          >
            <Svg d={PATH_D.toPrev} />
          </button>
          <button
            type="button"
            data-action="to-next"
            aria-label={next ? `Move capability to the next stage, ${next.title}` : "Move capability to the next stage"}
            title="Move to next stage"
            disabled={!next || next.capabilities.length >= limits.maxCapabilities}
            onClick={() => next && moveCapabilityToStage(c.id, next.id, "to-next")}
          >
            <Svg d={PATH_D.toNext} />
          </button>
          <button type="button" data-action="insert" aria-label="Add a capability after this one" title="Add capability after" disabled={s.capabilities.length >= limits.maxCapabilities} onClick={() => addCapability(s.id, c.id)}>
            <Svg d={PATH_D.plus} />
          </button>
          <button type="button" data-action="delete" className="is-danger" aria-label={`Delete capability ${c.title}`} title="Delete capability" onClick={() => removeCapability(c.id)}>
            <Svg d={PATH_D.trash} />
          </button>
        </div>
      );
    },
    addCapability: (s) => (
      <button type="button" className="vcce-add" data-action="add-capability" data-stage-add={s.id} onClick={() => addCapability(s.id)}>
        <Svg d={PATH_D.plus} /> Add capability
        <span className="vcce-visually-hidden"> to {s.title}</span>
      </button>
    ),
  };

  const inspectedCap = selection.capabilityId ? findCapability(data, selection.capabilityId) : null;
  const inspectedStageIndex = selection.stageId ? stages.findIndex((s) => s.id === selection.stageId) : -1;

  const edVars = {
    "--ed-border": theme.surfaceBorder,
    "--ed-accent": theme.accent,
    "--ed-surface": theme.background,
    "--ed-surface-raised": theme.background,
    "--ed-text": theme.text,
    "--ed-text-muted": theme.textMuted,
    "--ed-focus": theme.focus,
    "--ed-selected-bg": theme.header,
    "--ed-selected-fg": readableOn(theme.header, "#ffffff", "#10202f", 3).fg,
    "--vcce-bg": theme.surface,
    "--vcce-panel": theme.background,
    "--vcce-text": theme.text,
    "--vcce-muted": theme.textMuted,
    "--vcce-heading": theme.cardTitle,
    "--vcce-accent": theme.accent,
    "--vcce-border": theme.surfaceBorder,
    "--vcce-focus": theme.focus,
  } as CSSProperties;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !["TEXTAREA", "INPUT", "SELECT"].includes(t.tagName) && canUndo) {
      e.preventDefault();
      undo();
    }
  };

  return (
    <EditorCtx.Provider value={ctx}>
      <div ref={rootRef} className="ed-scope vcce" style={edVars} data-component="value-chain-capabilities" data-scheme={appearance.scheme} onKeyDown={onKeyDown}>
        <div className="vcce-toolbar" role="toolbar" aria-label="Value chain">
          <span className="vcce-count">
            <strong>{stages.length}</strong> stage{stages.length === 1 ? "" : "s"} · <strong>{countCapabilities(data)}</strong> capabilities
          </span>
          <div className="vcce-toolbar-end">
            <button type="button" className="vcce-btn" data-action="add-stage" disabled={stages.length >= limits.maxStages} onClick={() => addStage(null)}>
              <Svg d={PATH_D.plus} /> Add stage
            </button>
            <button type="button" className="vcce-btn" data-action="undo" disabled={!canUndo} onClick={undo} title={undoLabel ? `Undo: ${undoLabel}` : "Nothing to undo"}>
              <Svg d={PATH_D.undo} /> Undo
              {undoLabel && <span className="vcce-visually-hidden">: {undoLabel}</span>}
            </button>
            <span className={`vcce-saved ${saved ? "" : "is-error"}`}>
              <Svg d={saved ? PATH_D.check : PATH_D.close} />
              {saved ? "Saved in this browser" : "Changes cannot be saved in this browser"}
            </span>
            <button type="button" className={`te-link ${resetArmed ? "is-armed" : ""}`} data-action="reset" onClick={reset}>
              {resetArmed ? "Click again to reset" : "Reset to default"}
            </button>
          </div>
        </div>
        {toast && (
          <div className="vcce-toast">
            <span>{toast.replace(/^Delete/, "Deleted")}.</span>
            <button type="button" className="te-link" data-action="toast-undo" onClick={undo}>
              Undo
            </button>
          </div>
        )}
        <p className="vcce-visually-hidden" role="status" aria-live="polite">
          {announcement}
        </p>

        <ValueChainCapabilities
          data={data}
          appearance={appearance}
          limits={limits}
          layout={layout}
          onLayoutChange={setLayout}
          selection={selection}
          onSelect={setSelection}
          slots={slots}
        />

        {inspectedCap ? (
          <CapabilityInspector
            capability={inspectedCap.capability}
            stage={inspectedCap.stage}
            stages={stages}
            limits={limits}
            onChange={(patch) => actions.updateCapability(inspectedCap.capability.id, patch)}
            onMoveToStage={(stageId) => moveCapabilityToStage(inspectedCap.capability.id, stageId)}
          />
        ) : inspectedStageIndex >= 0 ? (
          <StageInspector
            stage={stages[inspectedStageIndex]}
            index={inspectedStageIndex}
            count={stages.length}
            color={colors[inspectedStageIndex].bg}
            limits={limits}
            onChange={(patch) => actions.updateStage(stages[inspectedStageIndex].id, patch)}
            onAddCapability={() => addCapability(stages[inspectedStageIndex].id)}
          />
        ) : (
          <p className="vcce-hint-panel">Select a stage or a capability to edit its icon, colour, category, owner, status, tags, details and links.</p>
        )}
        <ValueChainAppearancePanel appearance={appearance} theme={theme} stages={stages} onChange={look.set} onReset={look.reset} />
        <ValueChainDataPanel
          data={data}
          limits={limits}
          onImport={(next) => {
            actions.replace(next);
            setSelection(EMPTY_SELECTION);
            setToast(null);
            setAnnouncement(`Imported ${next.stages.length} stages.`);
          }}
        />
      </div>
    </EditorCtx.Provider>
  );
}
