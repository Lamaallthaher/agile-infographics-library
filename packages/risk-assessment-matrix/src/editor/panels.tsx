import { useEffect, useId, useState, type CSSProperties } from "react";
import { DEFAULT_PRIMARY, normalizeHex, rgbToHex, THEME_PRESETS, ThemeColorControl } from "@agile-infographics/core";
import {
  checkRiskContrast,
  DEFAULT_LABELS,
  levelColors,
  levelFor,
  levelRanges,
  normalizeRiskMatrix,
  RISK_OVERRIDE_KEYS,
  RISK_OVERRIDE_LABELS,
  riskScore,
  SCORE_METHODS,
  scoreRange,
  TITLE_WEIGHTS,
  TYPE_SCALES,
  type Risk,
  type RiskIssue,
  type RiskMatrixAppearance,
  type RiskMatrixData,
  type RiskMatrixLabels,
  type RiskMatrixLimits,
  type RiskMatrixTheme,
  type RiskOverrideKey,
  type ScaleLevel,
  type ScoreMethod,
} from "../renderer";
import type { LevelPatch, RiskPatch, ScaleAxis } from "./useRiskMatrix";

/** Any CSS colour we generate (#hex or rgba()) → #rrggbb for <input type="color">. */
function toHex(value: string): string {
  const n = normalizeHex(value);
  if (n) return n;
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) return "#000000";
  const [r, g, b] = m[1].split(",").map((x) => parseFloat(x) / 255);
  return rgbToHex({ r, g, b });
}

function Segmented<T extends string | number | boolean>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="rae-field">
      <span className="rae-field-label">{label}</span>
      <div className="rae-segmented" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const ON_OFF = [
  { value: true, label: "Show" },
  { value: false, label: "Hide" },
] as const;

/** A text input committed as you type; `validate` blocks committing invalid text. */
function TextInput({
  label,
  value,
  max,
  placeholder,
  onCommit,
  validate,
  multiline = false,
  rows = 2,
  list,
  type = "text",
  disabled = false,
}: {
  label: string;
  value: string;
  max?: number;
  placeholder?: string;
  onCommit: (v: string) => void;
  validate?: (v: string) => string | null;
  multiline?: boolean;
  rows?: number;
  list?: string;
  type?: "text" | "number";
  disabled?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  // Follow outside changes (another risk selected, Undo, import) but never rewrite what is being typed.
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);
  const error = validate ? validate(draft) : null;
  const props = {
    id,
    className: `rae-input ${error ? "is-invalid" : ""}`,
    maxLength: max,
    placeholder,
    value: draft,
    disabled,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-err` : undefined,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      if (!validate || !validate(e.target.value)) onCommit(e.target.value);
    },
  };
  return (
    <div className="rae-field">
      <label className="rae-field-label" htmlFor={id}>
        {label}
      </label>
      {multiline ? <textarea rows={rows} {...props} /> : <input type={type} list={list} {...props} />}
      {error && (
        <p id={`${id}-err`} className="te-hint te-hint-error">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Risk form (shown in the details of the selected risk)
 * ------------------------------------------------------------------------- */

export interface RiskFormProps {
  risk: Risk;
  data: RiskMatrixData;
  limits: RiskMatrixLimits;
  onChange: (patch: RiskPatch) => void;
}

/** Every field of a risk, with suggestions for categories and owners already in use and a live score. */
export function RiskForm({ risk: r, data, limits, onChange }: RiskFormProps) {
  const id = useId();
  const L = limits.maxLength;
  const { labels } = data;
  const score = riskScore(data, r);
  const level = score === null ? null : levelFor(data.levels, score);
  const colors = levelColors(data.levels);
  const categories = [...new Set(data.risks.map((x) => x.category).filter(Boolean))];
  const owners = [...new Set(data.risks.map((x) => x.owner).filter(Boolean))];
  const rating = (axis: "impact" | "likelihood", scale: ScaleLevel[]) => (
    <div className="rae-field">
      <label className="rae-field-label" htmlFor={`${id}-${axis}`}>
        {labels[axis]}
      </label>
      <select id={`${id}-${axis}`} className="rae-input" data-rating-select={axis} value={r[axis] ?? ""} onChange={(e) => onChange({ [axis]: e.target.value ? Number(e.target.value) : null })}>
        <option value="">Not rated</option>
        {scale.map((s, i) => (
          <option key={i} value={i + 1}>
            {i + 1} · {s.label || "Untitled"}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <div className="rae-form" data-risk-form={r.id} key={r.id}>
      <div className="rae-form-row">
        <TextInput label={labels.reference} value={r.reference} max={L.reference} placeholder="R-01" onCommit={(reference) => onChange({ reference })} />
        <div className="rae-field rae-field-grow">
          <TextInput label={`${labels.risk} (required)`} value={r.title} max={L.riskTitle} onCommit={(title) => onChange({ title })} validate={(v) => (v.trim() ? null : "Required.")} multiline />
        </div>
      </div>
      <TextInput label="Description" value={r.description} max={L.riskDescription} placeholder="Cause, event and consequence" onCommit={(description) => onChange({ description })} multiline rows={3} />
      <div className="rae-form-row">
        {rating("impact", data.impactScale)}
        {rating("likelihood", data.likelihoodScale)}
        <div className="rae-field">
          <span className="rae-field-label">{labels.score}</span>
          <p className="rae-score" data-score-preview={score ?? ""}>
            {score === null || !level ? (
              <span className="rae-muted">Rate both to score</span>
            ) : (
              <span className="ra-score" style={{ "--lv-bg": colors[level.id].bg, "--lv-fg": colors[level.id].fg, "--lv-strong": colors[level.id].strong } as CSSProperties}>
                <strong>{score}</strong>
                <span className="ra-score-label">{level.label}</span>
              </span>
            )}
          </p>
        </div>
      </div>
      {level?.action && (
        <p className="rae-action">
          <span className="rae-field-label">{labels.action}</span> {level.action}
        </p>
      )}
      <div className="rae-form-row">
        <TextInput label={labels.owner} value={r.owner} max={L.owner} list={`${id}-owners`} placeholder="Who manages the risk" onCommit={(owner) => onChange({ owner })} />
        <TextInput label={labels.category} value={r.category} max={L.category} list={`${id}-cats`} placeholder="For example: Technology" onCommit={(category) => onChange({ category })} />
      </div>
      <datalist id={`${id}-owners`}>
        {owners.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <datalist id={`${id}-cats`}>
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <TextInput
        label={`${labels.mitigation} (one action per line)`}
        value={r.mitigation.join("\n")}
        placeholder="One action per line"
        onCommit={(v) => onChange({ mitigation: v.split(/\r?\n/).map((m) => m.trim()).filter(Boolean) })}
        validate={(v) => (v.split(/\r?\n/).filter((m) => m.trim()).length > limits.maxMitigations ? `At most ${limits.maxMitigations} actions.` : null)}
        multiline
        rows={3}
      />
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Scales, scoring and labels
 * ------------------------------------------------------------------------- */

export interface ScalesPanelProps {
  data: RiskMatrixData;
  limits: RiskMatrixLimits;
  onScaleLevel: (axis: ScaleAxis, index: number, patch: Partial<ScaleLevel>) => void;
  onAddScaleLevel: (axis: ScaleAxis) => void;
  onRemoveScaleLevel: (axis: ScaleAxis) => void;
  onMethod: (method: ScoreMethod) => void;
  onLabels: (patch: Partial<RiskMatrixLabels>) => void;
}

const LABEL_NAMES: Record<keyof RiskMatrixLabels, string> = {
  reference: "Identifier column",
  risk: "One risk",
  risks: "Several risks",
  impact: "Impact axis",
  likelihood: "Likelihood axis",
  score: "Score",
  severity: "Severity",
  category: "Category",
  owner: "Owner",
  mitigation: "Mitigation",
  action: "Required action",
};

export function ScalesPanel({ data, limits, onScaleLevel, onAddScaleLevel, onRemoveScaleLevel, onMethod, onLabels }: ScalesPanelProps) {
  const L = limits.maxLength;
  const range = scoreRange(data);
  const scale = (axis: ScaleAxis, levels: ScaleLevel[]) => (
    <div className="rae-scale" data-scale={axis}>
      <p className="rae-field-label">
        {data.labels[axis]} scale ({levels.length} levels, lowest first)
      </p>
      <ol className="rae-scale-list">
        {levels.map((s, i) => (
          // Keyed by position: the level is identified by its place on the scale.
          <li key={i} data-scale-level={i + 1}>
            <span className="rae-scale-num" aria-hidden="true">
              {i + 1}
            </span>
            <TextInput label={`${data.labels[axis]} level ${i + 1}`} value={s.label} max={L.scaleLabel} onCommit={(label) => onScaleLevel(axis, i, { label })} validate={(v) => (v.trim() ? null : "Required.")} />
            <TextInput label="Meaning (optional)" value={s.description} max={L.scaleDescription} onCommit={(description) => onScaleLevel(axis, i, { description })} />
          </li>
        ))}
      </ol>
      <div className="rae-inline">
        <button type="button" className="rae-btn" data-action={`add-${axis}-level`} disabled={levels.length >= limits.maxScaleLevels} onClick={() => onAddScaleLevel(axis)}>
          Add a level at the top
        </button>
        <button type="button" className="rae-btn" data-action={`remove-${axis}-level`} disabled={levels.length <= limits.minScaleLevels} onClick={() => onRemoveScaleLevel(axis)}>
          Remove the top level
        </button>
      </div>
    </div>
  );
  return (
    <details className="rae-panel rae-details" data-panel="scales">
      <summary>Scales and scoring</summary>
      <p className="te-hint">
        The heatmap has one row per {data.labels.impact.toLowerCase()} level and one column per {data.labels.likelihood.toLowerCase()} level. Risks rated on a removed level move down one level (Undo brings them back).
      </p>
      <Segmented label="Score" value={data.method} options={SCORE_METHODS.map((m) => ({ value: m.value, label: m.label }))} onChange={onMethod} />
      <p className="rae-muted" data-score-range="">
        Scores range from {range.min} to {range.max}. Changing the method spreads the severity thresholds over the new range.
      </p>
      <div className="rae-grid rae-grid-wide">
        {scale("impact", data.impactScale)}
        {scale("likelihood", data.likelihoodScale)}
      </div>
      <details className="rae-details" data-section="labels">
        <summary>Wording</summary>
        <p className="te-hint">Column headers and field names, so the matrix can use your organisation's terms.</p>
        <div className="rae-grid rae-grid-top">
          {(Object.keys(DEFAULT_LABELS) as (keyof RiskMatrixLabels)[]).map((k) => (
            <TextInput key={k} label={LABEL_NAMES[k]} value={data.labels[k]} max={L.label} placeholder={DEFAULT_LABELS[k]} onCommit={(v) => onLabels({ [k]: v })} validate={(v) => (v.trim() ? null : "Required.")} />
          ))}
        </div>
      </details>
    </details>
  );
}

/* ---------------------------------------------------------------------------
 * Severity levels
 * ------------------------------------------------------------------------- */

export interface LevelsPanelProps {
  data: RiskMatrixData;
  limits: RiskMatrixLimits;
  onLevel: (id: string, patch: LevelPatch) => boolean;
  onAddLevel: () => void;
  onRemoveLevel: (id: string) => void;
  onSpread: () => void;
}

export function LevelsPanel({ data, limits, onLevel, onAddLevel, onRemoveLevel, onSpread }: LevelsPanelProps) {
  const L = limits.maxLength;
  const ranges = levelRanges(data);
  const colors = levelColors(data.levels);
  const range = scoreRange(data);
  return (
    <details className="rae-panel rae-details" data-panel="levels">
      <summary>Severity levels and thresholds</summary>
      <p className="te-hint">
        Least severe first. Each level starts at its threshold score and ends where the next begins (scores {range.min}–{range.max}). The required action is shown with every risk in the level.
      </p>
      <ul className="rae-levels">
        {data.levels.map((l, i) => {
          const r = ranges[i];
          const lo = i > 0 ? data.levels[i - 1].min : null;
          const hi = data.levels[i + 1]?.min ?? null;
          return (
            // Keyed by position: editing a level must not remount its fields.
            <li key={i} className="rae-level" data-level-row={l.id}>
              <span className="rae-level-swatch" style={{ background: colors[l.id].bg, boxShadow: `inset 0 0 0 1px ${colors[l.id].strong}` }} aria-hidden="true" />
              <TextInput label="Level" value={l.label} max={L.levelLabel} onCommit={(label) => onLevel(l.id, { label })} validate={(v) => (v.trim() ? null : "Required.")} />
              <TextInput
                label="From score"
                type="number"
                value={String(l.min)}
                disabled={i === 0}
                onCommit={(v) => onLevel(l.id, { min: Number(v) })}
                validate={(v) => {
                  if (i === 0) return null;
                  const n = Number(v);
                  if (!v.trim() || !Number.isInteger(n)) return "A whole number.";
                  if (lo !== null && n <= lo) return `Above ${lo}.`;
                  if (hi !== null && n >= hi) return `Below ${hi}.`;
                  return null;
                }}
              />
              <p className="rae-level-range" data-range={l.id}>
                {r.reachable ? (r.from === r.to ? `Score ${r.from}` : `Scores ${r.from}–${r.to}`) : <span className="rae-warn">Not reachable</span>}
              </p>
              <div className="rae-field rae-level-wide">
                <TextInput label="Required action" value={l.action} max={L.action} onCommit={(action) => onLevel(l.id, { action })} multiline />
              </div>
              <div className="rae-field">
                <span className="rae-field-label">Colour</span>
                <div className="rae-inline">
                  <label className="rae-color" title={`${l.label} colour`}>
                    <span className="rae-swatch" style={{ background: colors[l.id].bg }} />
                    <input type="color" aria-label={`${l.label || "Level"} colour`} value={toHex(colors[l.id].bg)} onChange={(e) => onLevel(l.id, { color: e.target.value })} />
                  </label>
                  {l.color ? (
                    <button type="button" className="te-link" onClick={() => onLevel(l.id, { color: null })}>
                      Default
                    </button>
                  ) : (
                    <span className="rae-muted">default</span>
                  )}
                  <button type="button" className="te-link rae-danger" data-action="remove-level" disabled={data.levels.length <= limits.minLevels} onClick={() => onRemoveLevel(l.id)}>
                    Delete
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="rae-inline">
        <button type="button" className="rae-btn" data-action="add-level" disabled={data.levels.length >= limits.maxLevels} onClick={onAddLevel}>
          Add a more severe level
        </button>
        <button type="button" className="rae-btn" data-action="spread-thresholds" onClick={onSpread} title="Each level then covers about the same number of heatmap cells">
          Spread thresholds evenly
        </button>
      </div>
    </details>
  );
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export interface RiskAppearancePanelProps {
  appearance: RiskMatrixAppearance;
  theme: RiskMatrixTheme;
  /** Current severity levels, so the contrast report covers every risk colour. */
  data: RiskMatrixData;
  onChange: (patch: Partial<RiskMatrixAppearance>) => void;
  onReset: () => void;
}

export function RiskAppearancePanel({ appearance: a, theme, data, onChange, onReset }: RiskAppearancePanelProps) {
  const id = useId();
  const failing = checkRiskContrast(theme, data.levels).filter((c) => !c.passes);
  const overrides = a.overrides;
  const setOverride = (key: RiskOverrideKey, value: string | null) => {
    const next = { ...overrides };
    if (value) next[key] = value;
    else delete next[key];
    onChange({ overrides: next });
  };
  return (
    <section className="rae-panel" aria-labelledby={`${id}-h`} data-panel="appearance">
      <div className="rae-panel-head">
        <h3 id={`${id}-h`}>Appearance</h3>
        <button type="button" className="te-link" data-action="reset-appearance" onClick={onReset}>
          Reset appearance
        </button>
      </div>
      <div className="rae-grid">
        <div className="rae-field rae-field-wide">
          <span className="rae-field-label">Accent presets</span>
          <div className="rae-segmented" role="group" aria-label="Accent presets">
            {THEME_PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={a.preset === p.id} onClick={() => onChange({ base: p.base, preset: p.id })}>
                <span className="rae-dot" style={{ background: p.base }} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="rae-field">
          <ThemeColorControl
            value={a.base}
            isDefault={a.base === DEFAULT_PRIMARY}
            onChange={(hex) => onChange({ base: hex, preset: THEME_PRESETS.find((p) => p.base === hex)?.id ?? null })}
            onReset={() => onChange({ base: DEFAULT_PRIMARY, preset: "navy" })}
          />
          <p className="te-hint">Accent colour: links, focus and the selected risk. Risk colours are set per severity level.</p>
        </div>
        <Segmented
          label="Layout"
          value={a.layout}
          options={[
            { value: "auto", label: "Side by side when wide" },
            { value: "stacked", label: "Stacked" },
          ]}
          onChange={(layout) => onChange({ layout })}
        />
        <Segmented
          label="Heatmap cells show"
          value={a.cellContent}
          options={[
            { value: "score", label: "Score" },
            { value: "level", label: "Severity" },
            { value: "none", label: "Colour only" },
          ]}
          onChange={(cellContent) => onChange({ cellContent })}
        />
        <Segmented
          label="On narrow screens"
          value={a.narrowView}
          options={[
            { value: "cards", label: "Risk cards" },
            { value: "table", label: "Scrolling table" },
          ]}
          onChange={(narrowView) => onChange({ narrowView })}
        />
        <Segmented
          label="Spacing"
          value={a.density}
          options={[
            { value: "compact", label: "Compact" },
            { value: "comfortable", label: "Comfortable" },
            { value: "spacious", label: "Spacious" },
          ]}
          onChange={(density) => onChange({ density })}
        />
        <Segmented label="Text size" value={a.typography.scale} options={TYPE_SCALES} onChange={(scale) => onChange({ typography: { ...a.typography, scale } })} />
        <Segmented label="Heading weight" value={a.typography.titleWeight} options={TITLE_WEIGHTS} onChange={(titleWeight) => onChange({ typography: { ...a.typography, titleWeight } })} />
      </div>
      <details className="rae-details" data-section="content-options">
        <summary>Sections and columns</summary>
        <div className="rae-grid rae-grid-top">
          <Segmented label="Heatmap" value={a.showHeatmap} options={ON_OFF} onChange={(showHeatmap) => onChange({ showHeatmap })} />
          <Segmented label="Register" value={a.showRegister} options={ON_OFF} onChange={(showRegister) => onChange({ showRegister })} />
          <Segmented label="Summary" value={a.showSummary} options={ON_OFF} onChange={(showSummary) => onChange({ showSummary })} />
          <Segmented label="Severity levels and actions" value={a.showLevels} options={ON_OFF} onChange={(showLevels) => onChange({ showLevels })} />
          <Segmented label="Filters" value={a.showFilters} options={ON_OFF} onChange={(showFilters) => onChange({ showFilters })} />
          <Segmented label="Risk counts in cells" value={a.showCounts} options={ON_OFF} onChange={(showCounts) => onChange({ showCounts })} />
          <Segmented label="Identifier column" value={a.showReference} options={ON_OFF} onChange={(showReference) => onChange({ showReference })} />
          <Segmented label="Category column" value={a.showCategory} options={ON_OFF} onChange={(showCategory) => onChange({ showCategory })} />
          <Segmented label="Owner column" value={a.showOwner} options={ON_OFF} onChange={(showOwner) => onChange({ showOwner })} />
          <Segmented label="Impact and likelihood columns" value={a.showRatings} options={ON_OFF} onChange={(showRatings) => onChange({ showRatings })} />
          <Segmented label="Descriptions in the register" value={a.showDescriptions} options={ON_OFF} onChange={(showDescriptions) => onChange({ showDescriptions })} />
        </div>
      </details>
      <details className="rae-details" data-section="colours">
        <summary>
          Advanced colours
          {Object.keys(overrides).length > 0 && <span className="rae-badge">{Object.keys(overrides).length} customised</span>}
        </summary>
        <p className="te-hint">Override frame colours. Text you do not override is re-checked automatically for readability. Risk colours are set under Severity levels.</p>
        <div className="rae-overrides">
          {RISK_OVERRIDE_KEYS.map((key) => {
            const custom = overrides[key];
            const current = toHex(custom ?? theme[key]);
            return (
              <div key={key} className={`rae-override ${custom ? "is-custom" : ""}`} data-override={key}>
                <label className="rae-color">
                  <span className="rae-swatch" style={{ background: current }} />
                  <input type="color" aria-label={`${RISK_OVERRIDE_LABELS[key]} colour`} value={current} onChange={(e) => setOverride(key, e.target.value)} />
                </label>
                <span className="rae-override-name">{RISK_OVERRIDE_LABELS[key]}</span>
                {custom ? (
                  <button type="button" className="te-link" onClick={() => setOverride(key, null)} aria-label={`Use automatic ${RISK_OVERRIDE_LABELS[key]} colour`}>
                    Auto
                  </button>
                ) : (
                  <span className="rae-muted">auto</span>
                )}
              </div>
            );
          })}
        </div>
      </details>
      <div className={`rae-report ${failing.length ? "has-warnings" : ""}`} role="status" data-contrast-report="">
        {failing.length === 0 ? (
          <span>✓ All text and risk colours meet WCAG AA contrast (4.5:1).</span>
        ) : (
          <>
            <span>⚠ Some text may be hard to read:</span>
            <ul>
              {failing.map((c) => (
                <li key={c.name}>
                  {c.name}: {c.ratio.toFixed(1)}:1 (needs {c.min}:1)
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * JSON import / export
 * ------------------------------------------------------------------------- */

export interface RiskDataPanelProps {
  data: RiskMatrixData;
  limits: RiskMatrixLimits;
  onImport: (data: RiskMatrixData) => void;
}

export function RiskDataPanel({ data, limits, onImport }: RiskDataPanelProps) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; issues: RiskIssue[] } | null>(null);
  const json = JSON.stringify(data, null, 2);

  function apply() {
    let raw: unknown;
    try {
      raw = JSON.parse(draft);
    } catch (e) {
      setResult({ ok: false, message: `Not valid JSON: ${(e as Error).message}`, issues: [] });
      return;
    }
    const { data: next, issues } = normalizeRiskMatrix(raw, limits);
    if (!next) {
      setResult({ ok: false, message: "The data was not imported:", issues: issues.filter((i) => i.level === "error") });
      return;
    }
    onImport(next);
    const warnings = issues.filter((i) => i.level === "warning");
    const n = next.risks.length;
    setResult({
      ok: true,
      message: `Imported ${n} ${n === 1 ? next.labels.risk.toLowerCase() : next.labels.risks.toLowerCase()} on a ${next.impactScale.length} × ${next.likelihoodScale.length} matrix with ${next.levels.length} severity levels${warnings.length ? ` and ${warnings.length} correction${warnings.length === 1 ? "" : "s"}:` : "."}`,
      issues: warnings,
    });
    setDraft("");
  }

  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "risk-assessment-matrix.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <details className="rae-panel rae-details" data-panel="data">
      <summary>Data (JSON import / export)</summary>
      <div className="rae-grid rae-grid-wide">
        <div className="rae-field">
          <label className="rae-field-label" htmlFor={`${id}-export`}>
            Current content
          </label>
          <textarea id={`${id}-export`} className="rae-code-area" readOnly rows={10} value={json} />
          <div className="rae-inline">
            <button type="button" className="rae-btn" data-action="download" onClick={download}>
              Download JSON
            </button>
          </div>
        </div>
        <div className="rae-field">
          <label className="rae-field-label" htmlFor={`${id}-import`}>
            Import (replaces the current content; Undo brings it back)
          </label>
          <textarea
            id={`${id}-import`}
            className="rae-code-area"
            rows={10}
            spellCheck={false}
            placeholder='{ "risks": [ { "id": "…", "title": "…", "impact": 4, "likelihood": 3, "owner": "…" } ] }'
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="rae-inline">
            <button type="button" className="rae-btn" data-action="import" onClick={apply} disabled={!draft.trim()}>
              Validate and import
            </button>
          </div>
        </div>
      </div>
      <div className={`rae-report ${result ? (result.ok ? "is-ok" : "has-warnings") : ""}`} role="status" aria-live="polite">
        {result && (
          <>
            <p>{result.message}</p>
            {result.issues.length > 0 && (
              <ul>
                {result.issues.slice(0, 12).map((i, n) => (
                  <li key={n}>
                    {i.path && <code>{i.path}</code>} {i.message}
                  </li>
                ))}
                {result.issues.length > 12 && <li>… and {result.issues.length - 12} more</li>}
              </ul>
            )}
          </>
        )}
      </div>
    </details>
  );
}
