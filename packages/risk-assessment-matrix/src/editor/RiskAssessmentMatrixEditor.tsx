import { createContext, memo, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { EditableText, generatePalette, readableOn } from "@agile-infographics/core";
import {
  DEFAULT_RISK_LIMITS,
  DEFAULT_SORT,
  EMPTY_FILTERS,
  paletteToRiskTheme,
  resolveFilters,
  RiskAssessmentMatrix,
  type FieldRef,
  type RiskFilters,
  type RiskMatrixAppearance,
  type RiskMatrixData,
  type RiskMatrixInput,
  type RiskMatrixLimits,
  type RiskMatrixSlots,
  type RiskSort,
  type TextSlotProps,
} from "../renderer";
import { LevelsPanel, RiskAppearancePanel, RiskDataPanel, RiskForm, ScalesPanel } from "./panels";
import { useRiskAppearance, useRiskMatrix } from "./useRiskMatrix";
import "./risk-assessment-matrix-editor.css";

export interface RiskAssessmentMatrixEditorProps {
  /** Initial content (used until the user edits it, and by "Reset to default"). */
  defaultData: RiskMatrixInput;
  /** Local Storage key for the content; the appearance uses `${storageKey}.appearance`. */
  storageKey: string;
  defaultAppearance?: Partial<RiskMatrixAppearance>;
  limits?: RiskMatrixLimits;
  /** Display only: the stored content and appearance with no editing controls (for viewers who may not edit). */
  readOnly?: boolean;
  /** Passed to the matrix: the register scrolls inside this height with its header kept visible. */
  maxHeight?: string;
  onChange?: (data: RiskMatrixData) => void;
  onAppearanceChange?: (appearance: RiskMatrixAppearance) => void;
}

type Ctx = { setField: (field: FieldRef, value: string) => void; limits: RiskMatrixLimits };
/** A stable ref, so the context never changes and memoised fields are not re-rendered by it. */
const EditorCtx = createContext<{ current: Ctx } | null>(null);

const FIELD_INFO: Record<FieldRef["kind"], { label: string; required: boolean }> = {
  kicker: { label: "Kicker", required: false },
  title: { label: "Matrix title", required: false },
  subtitle: { label: "Introduction", required: false },
};

/** The editable Text slot (title, introduction, kicker): stable and memoised, so a field never remounts while typing. */
const EditorText = memo(
  function EditorText({ field, value, className, placeholder, multiline }: TextSlotProps) {
    const ctx = useContext(EditorCtx)!.current;
    return (
      <EditableText
        className={className}
        value={value}
        label={FIELD_INFO[field.kind].label}
        placeholder={placeholder}
        multiline={multiline}
        required={FIELD_INFO[field.kind].required}
        maxLength={ctx.limits.maxLength[field.kind]}
        onChange={(v) => ctx.setField(field, v)}
      />
    );
  },
  (a, b) => a.value === b.value && a.className === b.className && a.placeholder === b.placeholder && a.multiline === b.multiline && a.field.kind === b.field.kind,
);

const PATH_D = {
  up: "M3.5 10 8 5.5l4.5 4.5",
  down: "M3.5 6 8 10.5 12.5 6",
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
 * The Risk Assessment Matrix with editing: select a risk and change any of its
 * fields in the details form (ratings re-score it immediately), add, reorder
 * and delete risks, edit the title in place, configure the scales, scoring
 * method and severity levels, import or export JSON, Undo any change and tune
 * the look in the Appearance panel. With `readOnly` it renders the stored
 * matrix with no editing controls; filters and selection work in both.
 */
export function RiskAssessmentMatrixEditor({ defaultData, storageKey, defaultAppearance, limits = DEFAULT_RISK_LIMITS, readOnly = false, maxHeight, onChange, onAppearanceChange }: RiskAssessmentMatrixEditorProps) {
  const { data, saved, actions, canUndo, undoLabel } = useRiskMatrix(defaultData, storageKey, limits, onChange);
  const look = useRiskAppearance(defaultAppearance, `${storageKey}.appearance`, onAppearanceChange);
  const { appearance } = look;
  const theme = useMemo(() => paletteToRiskTheme(generatePalette(appearance.base), { overrides: appearance.overrides }), [appearance.base, appearance.overrides]);

  // Filters, order and selection live here, so Edit / Display never resets them.
  const [rawFilters, setFilters] = useState<RiskFilters>(EMPTY_FILTERS);
  const filters = resolveFilters(data, rawFilters);
  const [sort, setSort] = useState<RiskSort>(DEFAULT_SORT);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [resetArmed, setResetArmed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pendingFocus) return;
    const el = rootRef.current?.querySelector<HTMLElement>(pendingFocus);
    // At the end of a list the button just used is disabled: keep focus in the same toolbar.
    const target = el && !(el as HTMLButtonElement).disabled ? el : el?.closest(".rae-tools")?.querySelector<HTMLElement>("button:not(:disabled)");
    target?.focus();
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) target.select();
    setPendingFocus(null);
  }, [pendingFocus, data]);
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

  const ctxRef = useRef<Ctx>(null as unknown as Ctx);
  ctxRef.current = { setField: actions.setField, limits };

  if (readOnly) {
    return (
      <div className="rae-readonly" data-component="risk-assessment-matrix">
        <RiskAssessmentMatrix data={data} appearance={appearance} limits={limits} filters={filters} onFiltersChange={setFilters} sort={sort} onSortChange={setSort} selectedId={selectedId} onSelect={setSelectedId} maxHeight={maxHeight} />
      </div>
    );
  }

  const { labels } = data;
  const riskWord = labels.risk.toLowerCase();
  const count = data.risks.length;

  function addRisk(afterId?: string | null) {
    const id = actions.addRisk(afterId);
    if (!id) return;
    // A new risk must be visible: drop the filters that would hide it.
    setFilters(EMPTY_FILTERS);
    setSelectedId(id);
    setAnnouncement(`${labels.risk} added. Fill in its details.`);
    setPendingFocus(`[data-risk-form="${id}"] .rae-field-grow textarea`);
  }
  function removeRisk(id: string) {
    const removed = actions.removeRisk(id);
    if (!removed) return;
    if (selectedId === id) setSelectedId(null);
    setToast(`Delete ${riskWord} “${removed.title || "Untitled"}”`);
    setAnnouncement(`${labels.risk} “${removed.title}” deleted. Undo is available.`);
  }
  function moveRisk(id: string, delta: number, action: string) {
    if (sort.key !== "order") setSort(DEFAULT_SORT);
    actions.moveRisk(id, delta);
    setPendingFocus(`[data-tools-for="${id}"] [data-action="${action}"]`);
    setAnnouncement(delta < 0 ? `${labels.risk} moved up.` : `${labels.risk} moved down.`);
  }
  function undo() {
    const label = actions.undo();
    setToast(null);
    setAnnouncement(label ? `Undone: ${label}.` : "Nothing to undo.");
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
    setSelectedId(null);
    setFilters(EMPTY_FILTERS);
    setSort(DEFAULT_SORT);
    setAnnouncement("Reset to the default content and appearance. Undo brings the content back.");
  }

  const ordered = sort.key === "order" && sort.dir === "asc";
  const slots: RiskMatrixSlots = {
    Text: EditorText,
    details: (risk) => <RiskForm key={risk.id} risk={risk} data={data} limits={limits} onChange={(patch) => actions.updateRisk(risk.id, patch)} />,
    riskToolbar: (r, i, n) => (
      <div className="rae-tools rae-row-tools" role="group" aria-label={`${labels.risk} actions`} data-tools-for={r.id}>
        <button type="button" data-action="up" aria-label={`Move ${riskWord} up`} title={ordered ? "Move up" : "Move up (shows the register in its own order)"} disabled={i <= 0} onClick={() => moveRisk(r.id, -1, "up")}>
          <Svg d={PATH_D.up} />
        </button>
        <button type="button" data-action="down" aria-label={`Move ${riskWord} down`} title={ordered ? "Move down" : "Move down (shows the register in its own order)"} disabled={i >= n - 1} onClick={() => moveRisk(r.id, 1, "down")}>
          <Svg d={PATH_D.down} />
        </button>
        <button type="button" data-action="insert" aria-label={`Add a ${riskWord} after this one`} title={`Add ${riskWord} after`} disabled={n >= limits.maxRisks} onClick={() => addRisk(r.id)}>
          <Svg d={PATH_D.plus} />
        </button>
        <button type="button" data-action="delete" className="is-danger" aria-label={`Delete ${riskWord} ${r.title}`} title={`Delete ${riskWord}`} onClick={() => removeRisk(r.id)}>
          <Svg d={PATH_D.trash} />
        </button>
      </div>
    ),
    addRisk: () => (
      <button type="button" className="rae-add" data-action="add-risk-end" disabled={count >= limits.maxRisks} onClick={() => addRisk(null)}>
        <Svg d={PATH_D.plus} /> Add {riskWord}
      </button>
    ),
  };

  const edVars = {
    "--ed-border": theme.border,
    "--ed-accent": theme.accent,
    "--ed-surface": theme.background,
    "--ed-surface-raised": theme.background,
    "--ed-text": theme.text,
    "--ed-text-muted": theme.textMuted,
    "--ed-focus": theme.focus,
    "--ed-selected-bg": theme.accent,
    "--ed-selected-fg": readableOn(theme.accent, "#ffffff", "#10202f", 3).fg,
    "--rae-bg": theme.surface,
    "--rae-panel": theme.background,
    "--rae-text": theme.text,
    "--rae-muted": theme.textMuted,
    "--rae-heading": theme.heading,
    "--rae-accent": theme.accent,
    "--rae-border": theme.border,
    "--rae-focus": theme.focus,
  } as CSSProperties;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !["TEXTAREA", "INPUT", "SELECT"].includes(t.tagName) && canUndo) {
      e.preventDefault();
      undo();
    }
  };

  return (
    <EditorCtx.Provider value={ctxRef}>
      <div ref={rootRef} className="ed-scope rae" style={edVars} data-component="risk-assessment-matrix" onKeyDown={onKeyDown}>
        <div className="rae-toolbar" role="toolbar" aria-label="Risk matrix">
          <span className="rae-count">
            <strong>{count}</strong> {count === 1 ? riskWord : labels.risks.toLowerCase()} · <strong>{data.impactScale.length}</strong> × <strong>{data.likelihoodScale.length}</strong> matrix · <strong>{data.levels.length}</strong> severity levels
          </span>
          <div className="rae-toolbar-end">
            <button type="button" className="rae-btn" data-action="add-risk" disabled={count >= limits.maxRisks} onClick={() => addRisk(null)}>
              <Svg d={PATH_D.plus} /> Add {riskWord}
            </button>
            <button type="button" className="rae-btn" data-action="undo" disabled={!canUndo} onClick={undo} title={undoLabel ? `Undo: ${undoLabel}` : "Nothing to undo"}>
              <Svg d={PATH_D.undo} /> Undo
              {undoLabel && <span className="rae-vh">: {undoLabel}</span>}
            </button>
            <span className={`rae-saved ${saved ? "" : "is-error"}`}>
              <Svg d={saved ? PATH_D.check : PATH_D.close} />
              {saved ? "Saved in this browser" : "Changes cannot be saved in this browser"}
            </span>
            <button type="button" className={`te-link ${resetArmed ? "is-armed" : ""}`} data-action="reset" onClick={reset}>
              {resetArmed ? "Click again to reset" : "Reset to default"}
            </button>
          </div>
        </div>
        {toast && (
          <div className="rae-toast">
            <span>{toast.replace(/^Delete/, "Deleted")}.</span>
            <button type="button" className="te-link" data-action="toast-undo" onClick={undo}>
              Undo
            </button>
          </div>
        )}
        <p className="rae-vh" role="status" aria-live="polite">
          {announcement}
        </p>

        <RiskAssessmentMatrix
          data={data}
          appearance={appearance}
          limits={limits}
          filters={filters}
          onFiltersChange={setFilters}
          sort={sort}
          onSortChange={setSort}
          selectedId={selectedId}
          onSelect={setSelectedId}
          maxHeight={maxHeight}
          slots={slots}
        />

        <LevelsPanel
          data={data}
          limits={limits}
          onLevel={actions.updateLevel}
          onAddLevel={() => {
            if (actions.addLevel()) setAnnouncement("Severity level added at the top.");
          }}
          onRemoveLevel={(id) => {
            const removed = actions.removeLevel(id);
            if (!removed) return;
            setFilters((f) => (f.levelId === id ? { ...f, levelId: null } : f));
            setToast(`Delete severity level “${removed.label || "Untitled"}”`);
            setAnnouncement(`Severity level “${removed.label}” deleted. Undo is available.`);
          }}
          onSpread={() => {
            setAnnouncement(actions.spreadThresholds() ? "Thresholds spread evenly." : "The thresholds are already spread evenly.");
          }}
        />
        <ScalesPanel
          data={data}
          limits={limits}
          onScaleLevel={actions.updateScaleLevel}
          onAddScaleLevel={(axis) => {
            if (actions.addScaleLevel(axis)) setAnnouncement(`${labels[axis]} level added at the top of the scale.`);
          }}
          onRemoveScaleLevel={(axis) => {
            const moved = actions.removeScaleLevel(axis);
            if (moved === null) return;
            setFilters((f) => ({ ...f, cell: null }));
            setAnnouncement(`Top ${labels[axis].toLowerCase()} level removed${moved ? `; ${moved} ${moved === 1 ? riskWord : labels.risks.toLowerCase()} moved down one level` : ""}. Undo is available.`);
          }}
          onMethod={(method) => {
            if (actions.setMethod(method)) setAnnouncement("Scoring changed; severity thresholds spread over the new range.");
          }}
          onLabels={actions.setLabels}
        />
        <RiskAppearancePanel appearance={appearance} theme={theme} data={data} onChange={look.set} onReset={look.reset} />
        <RiskDataPanel
          data={data}
          limits={limits}
          onImport={(next) => {
            actions.replace(next);
            setSelectedId(null);
            setFilters(EMPTY_FILTERS);
            setSort(DEFAULT_SORT);
            setToast(null);
            setAnnouncement(`Imported ${next.risks.length} ${next.labels.risks.toLowerCase()}.`);
          }}
        />
      </div>
    </EditorCtx.Provider>
  );
}
