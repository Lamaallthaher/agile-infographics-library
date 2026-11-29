import { useEffect, useId, useState } from "react";
import { DEFAULT_PRIMARY, normalizeHex, rgbToHex, THEME_PRESETS, ThemeColorControl } from "@agile-infographics/core";
import {
  CODE_MEANINGS,
  checkMatrixContrast,
  codeColor,
  MATRIX_OVERRIDE_KEYS,
  MATRIX_OVERRIDE_LABELS,
  normalizeResponsibilityMatrix,
  TITLE_WEIGHTS,
  TYPE_SCALES,
  type Activity,
  type CodeMeaning,
  type MatrixIssue,
  type MatrixOverrideKey,
  type ResponsibilityCode,
  type ResponsibilityMatrixAppearance,
  type ResponsibilityMatrixData,
  type ResponsibilityMatrixLimits,
  type ResponsibilityMatrixTheme,
  type Role,
  type Section,
} from "../renderer";
import type { ActivityPatch, CodePatch, LabelsPatch, RolePatch, SectionPatch } from "./useResponsibilityMatrix";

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
    <div className="rme-field">
      <span className="rme-field-label">{label}</span>
      <div className="rme-segmented" role="group" aria-label={label}>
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
function TextInput({ label, value, max, placeholder, onCommit, validate, multiline = false }: { label: string; value: string; max: number; placeholder?: string; onCommit: (v: string) => void; validate?: (v: string) => string | null; multiline?: boolean }) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  // Follow outside changes (another item selected, Undo, import) but never rewrite what is being typed.
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);
  const error = validate ? validate(draft) : null;
  const props = {
    id,
    className: `rme-input ${error ? "is-invalid" : ""}`,
    maxLength: max,
    placeholder,
    value: draft,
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
    <div className="rme-field">
      <label className="rme-field-label" htmlFor={id}>
        {label}
      </label>
      {multiline ? <textarea rows={2} {...props} /> : <input type="text" {...props} />}
      {error && (
        <p id={`${id}-err`} className="te-hint te-hint-error">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export interface MatrixAppearancePanelProps {
  appearance: ResponsibilityMatrixAppearance;
  theme: ResponsibilityMatrixTheme;
  /** Current codes, so the contrast report covers every chip colour. */
  codes: readonly ResponsibilityCode[];
  onChange: (patch: Partial<ResponsibilityMatrixAppearance>) => void;
  onReset: () => void;
}

export function MatrixAppearancePanel({ appearance: a, theme, codes, onChange, onReset }: MatrixAppearancePanelProps) {
  const id = useId();
  const failing = checkMatrixContrast(theme, codes).filter((c) => !c.passes);
  const overrides = a.overrides;
  const setOverride = (key: MatrixOverrideKey, value: string | null) => {
    const next = { ...overrides };
    if (value) next[key] = value;
    else delete next[key];
    onChange({ overrides: next });
  };
  const secondaryValue = toHex(a.secondary ?? theme.rule);

  return (
    <section className="rme-panel" aria-labelledby={`${id}-h`} data-panel="appearance">
      <div className="rme-panel-head">
        <h3 id={`${id}-h`}>Appearance</h3>
        <button type="button" className="te-link" data-action="reset-appearance" onClick={onReset}>
          Reset appearance
        </button>
      </div>
      <div className="rme-grid">
        <div className="rme-field rme-field-wide">
          <span className="rme-field-label">Theme presets</span>
          <div className="rme-segmented" role="group" aria-label="Theme presets">
            {THEME_PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={a.preset === p.id} onClick={() => onChange({ base: p.base, preset: p.id })}>
                <span className="rme-dot" style={{ background: p.base }} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="rme-field">
          <ThemeColorControl
            value={a.base}
            isDefault={a.base === DEFAULT_PRIMARY}
            onChange={(hex) => onChange({ base: hex, preset: THEME_PRESETS.find((p) => p.base === hex)?.id ?? null })}
            onReset={() => onChange({ base: DEFAULT_PRIMARY, preset: "navy" })}
          />
          <p className="te-hint">Primary colour: the column headers, the responsible codes and the tints are generated from it.</p>
        </div>
        <div className="rme-field">
          <span className="rme-field-label">Secondary colour</span>
          <div className="rme-inline">
            <label className="rme-color" title="Secondary colour">
              <span className="rme-swatch" style={{ background: secondaryValue }} />
              <input type="color" aria-label="Secondary colour" value={secondaryValue} onChange={(e) => onChange({ secondary: e.target.value })} />
            </label>
            {a.secondary ? (
              <button type="button" className="te-link" onClick={() => onChange({ secondary: null })}>
                Automatic
              </button>
            ) : (
              <span className="rme-muted">automatic</span>
            )}
          </div>
          <p className="te-hint">The title rule and the accountable codes.</p>
        </div>
        <Segmented label="Colour scheme" value={a.scheme} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} onChange={(scheme) => onChange({ scheme })} />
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
        <Segmented
          label="Code shape"
          value={a.chipShape}
          options={[
            { value: "pill", label: "Pill" },
            { value: "rounded", label: "Rounded" },
            { value: "square", label: "Square" },
          ]}
          onChange={(chipShape) => onChange({ chipShape })}
        />
        <Segmented
          label="Lines"
          value={a.gridLines}
          options={[
            { value: "rows", label: "Rows" },
            { value: "grid", label: "Grid" },
          ]}
          onChange={(gridLines) => onChange({ gridLines })}
        />
        <Segmented
          label="Role headers"
          value={a.roleHeader}
          options={[
            { value: "full", label: "Full names" },
            { value: "short", label: "Short names" },
          ]}
          onChange={(roleHeader) => onChange({ roleHeader })}
        />
        <Segmented
          label="On narrow screens"
          value={a.narrowView}
          options={[
            { value: "cards", label: "Activity cards" },
            { value: "table", label: "Scrolling table" },
          ]}
          onChange={(narrowView) => onChange({ narrowView })}
        />
        <Segmented label="Text size" value={a.typography.scale} options={TYPE_SCALES} onChange={(scale) => onChange({ typography: { ...a.typography, scale } })} />
        <Segmented label="Heading weight" value={a.typography.titleWeight} options={TITLE_WEIGHTS} onChange={(titleWeight) => onChange({ typography: { ...a.typography, titleWeight } })} />
      </div>
      <details className="rme-details" data-section="content-options">
        <summary>Content options</summary>
        <div className="rme-grid rme-grid-top">
          <Segmented label="Reference column" value={a.showReference} options={ON_OFF} onChange={(showReference) => onChange({ showReference })} />
          <Segmented label="Descriptions" value={a.showDescriptions} options={ON_OFF} onChange={(showDescriptions) => onChange({ showDescriptions })} />
          <Segmented label="Legend" value={a.showLegend} options={ON_OFF} onChange={(showLegend) => onChange({ showLegend })} />
          <Segmented label="Filters" value={a.showFilters} options={ON_OFF} onChange={(showFilters) => onChange({ showFilters })} />
          <Segmented label="Summary" value={a.showSummary} options={ON_OFF} onChange={(showSummary) => onChange({ showSummary })} />
          <Segmented label="Assignment checks" value={a.showChecks} options={ON_OFF} onChange={(showChecks) => onChange({ showChecks })} />
        </div>
      </details>
      <details className="rme-details" data-section="colours">
        <summary>
          Advanced colours
          {Object.keys(overrides).length > 0 && <span className="rme-badge">{Object.keys(overrides).length} customised</span>}
        </summary>
        <p className="te-hint">Override individual colours. Text you do not override is re-checked automatically for readability. A single code's colour is set under Codes.</p>
        <div className="rme-overrides">
          {MATRIX_OVERRIDE_KEYS.map((key) => {
            const custom = overrides[key];
            const current = toHex(custom ?? theme[key]);
            return (
              <div key={key} className={`rme-override ${custom ? "is-custom" : ""}`} data-override={key}>
                <label className="rme-color">
                  <span className="rme-swatch" style={{ background: current }} />
                  <input type="color" aria-label={`${MATRIX_OVERRIDE_LABELS[key]} colour`} value={current} onChange={(e) => setOverride(key, e.target.value)} />
                </label>
                <span className="rme-override-name">{MATRIX_OVERRIDE_LABELS[key]}</span>
                {custom ? (
                  <button type="button" className="te-link" onClick={() => setOverride(key, null)} aria-label={`Use automatic ${MATRIX_OVERRIDE_LABELS[key]} colour`}>
                    Auto
                  </button>
                ) : (
                  <span className="rme-muted">auto</span>
                )}
              </div>
            );
          })}
        </div>
      </details>
      <div className={`rme-report ${failing.length ? "has-warnings" : ""}`} role="status" data-contrast-report="">
        {failing.length === 0 ? (
          <span>✓ All text and codes meet WCAG AA contrast (4.5:1).</span>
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
 * Inspectors
 * ------------------------------------------------------------------------- */

export interface RoleInspectorProps {
  role: Role;
  index: number;
  count: number;
  /** Number of activities the role takes part in. */
  activities: number;
  limits: ResponsibilityMatrixLimits;
  onChange: (patch: RolePatch) => void;
}

export function RoleInspector({ role, index, count, activities, limits, onChange }: RoleInspectorProps) {
  const id = useId();
  const L = limits.maxLength;
  return (
    <section className="rme-panel" aria-labelledby={`${id}-h`} data-inspector={role.id} data-inspector-kind="role">
      <div className="rme-panel-head">
        <h3 id={`${id}-h`}>
          <span className="rme-muted">
            Role {index + 1} of {count}
          </span>{" "}
          <span className="rme-name">{role.name || "Untitled"}</span>
        </h3>
        <span className="rme-muted">
          Takes part in {activities} {activities === 1 ? "activity" : "activities"}. The name is edited in the column header.
        </span>
      </div>
      <div className="rme-grid" key={role.id}>
        <TextInput label="Short name (filters, narrow columns)" value={role.shortName} max={L.shortName} placeholder="For example: QA" onCommit={(shortName) => onChange({ shortName })} />
        <TextInput label="Group or department (optional)" value={role.group} max={L.group} placeholder="For example: Governance" onCommit={(group) => onChange({ group })} />
        <TextInput label="Description (optional)" value={role.description} max={L.roleDescription} placeholder="What this role is" onCommit={(description) => onChange({ description })} multiline />
      </div>
    </section>
  );
}

export interface SectionInspectorProps {
  section: Section;
  index: number;
  count: number;
  /** "Process", "Section"… */
  noun: string;
  limits: ResponsibilityMatrixLimits;
  onChange: (patch: SectionPatch) => void;
  onAddActivity: () => void;
}

export function SectionInspector({ section, index, count, noun, limits, onChange, onAddActivity }: SectionInspectorProps) {
  const id = useId();
  return (
    <section className="rme-panel" aria-labelledby={`${id}-h`} data-inspector={section.id} data-inspector-kind="section">
      <div className="rme-panel-head">
        <h3 id={`${id}-h`}>
          <span className="rme-muted">
            {noun} {index + 1} of {count}
          </span>{" "}
          <span className="rme-name">{section.name || "Untitled"}</span>
        </h3>
        <span className="rme-muted">Reference and name are edited on the matrix.</span>
      </div>
      <div className="rme-grid" key={section.id}>
        <TextInput label="Description (optional)" value={section.description} max={limits.maxLength.sectionDescription} placeholder="Shown when descriptions are on" onCommit={(description) => onChange({ description })} multiline />
        <div className="rme-field">
          <span className="rme-field-label">Activities</span>
          <div className="rme-inline">
            <span className="rme-muted">
              {section.activities.length} of up to {limits.maxActivitiesPerSection}
            </span>
            <button type="button" className="rme-btn" data-action="inspector-add-activity" disabled={section.activities.length >= limits.maxActivitiesPerSection} onClick={onAddActivity}>
              Add activity
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export interface ActivityInspectorProps {
  activity: Activity;
  section: Section;
  sections: readonly Section[];
  noun: string;
  limits: ResponsibilityMatrixLimits;
  onChange: (patch: ActivityPatch) => void;
  onMoveToSection: (sectionId: string) => void;
}

export function ActivityInspector({ activity: a, section, sections, noun, limits, onChange, onMoveToSection }: ActivityInspectorProps) {
  const id = useId();
  const L = limits.maxLength;
  return (
    <section className="rme-panel" aria-labelledby={`${id}-h`} data-inspector={a.id} data-inspector-kind="activity">
      <div className="rme-panel-head">
        <h3 id={`${id}-h`}>
          <span className="rme-muted">Activity in {section.name || "Untitled"}</span> <span className="rme-name">{a.name || "Untitled"}</span>
        </h3>
        <span className="rme-muted">The name and the codes are edited on the matrix.</span>
      </div>
      <div className="rme-grid" key={a.id}>
        <div className="rme-field">
          <label className="rme-field-label" htmlFor={`${id}-sec`}>
            {noun}
          </label>
          <select id={`${id}-sec`} className="rme-input" value={section.id} onChange={(e) => onMoveToSection(e.target.value)}>
            {sections.map((s) => (
              <option key={s.id} value={s.id} disabled={s.id !== section.id && s.activities.length >= limits.maxActivitiesPerSection}>
                {s.reference ? `${s.reference} ` : ""}
                {s.name || "Untitled"}
              </option>
            ))}
          </select>
        </div>
        <TextInput label="Reference (optional)" value={a.reference} max={L.reference} placeholder={section.reference ? `Default: ${section.reference}` : "For example: 1.2"} onCommit={(reference) => onChange({ reference })} />
        <TextInput label="Description (optional)" value={a.description} max={L.activityDescription} placeholder="Shown when descriptions are on" onCommit={(description) => onChange({ description })} multiline />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * Codes and labels
 * ------------------------------------------------------------------------- */

export interface MatrixCodesPanelProps {
  data: ResponsibilityMatrixData;
  theme: ResponsibilityMatrixTheme;
  limits: ResponsibilityMatrixLimits;
  onCode: (id: string, patch: CodePatch) => boolean;
  onAddCode: () => void;
  onRemoveCode: (id: string) => void;
  onLabels: (patch: LabelsPatch) => void;
}

const MEANING_LABELS: Record<CodeMeaning, string> = { responsible: "Responsible", accountable: "Accountable", consulted: "Consulted", informed: "Informed" };

export function MatrixCodesPanel({ data, theme, limits, onCode, onAddCode, onRemoveCode, onLabels }: MatrixCodesPanelProps) {
  const L = limits.maxLength;
  const used = (id: string) => data.sections.reduce((n, s) => n + s.activities.filter((a) => Object.values(a.assignments).includes(id)).length, 0);
  return (
    <details className="rme-panel rme-details" data-panel="codes">
      <summary>Codes and labels</summary>
      <p className="te-hint">
        The codes that can appear in the cells. “Means” drives the checks: an activity should have exactly one accountable role and at least one responsible role. A combined code such as A/R means one role is both.
      </p>
      <ul className="rme-codes">
        {data.codes.map((c, i) => (
          // Keyed by position: renaming a code must not remount the field being typed in.
          <li key={i} className="rme-code" data-code-row={c.id}>
            <TextInput
              label="Code"
              value={c.id}
              max={L.codeId}
              onCommit={(v) => onCode(c.id, { id: v })}
              validate={(v) => {
                const t = v.trim();
                if (!t || /\s/.test(t)) return "1–4 characters, no spaces.";
                if (data.codes.some((x) => x.id !== c.id && x.id.toUpperCase() === t.toUpperCase())) return "Already used.";
                return null;
              }}
            />
            <TextInput label="Name" value={c.label} max={L.codeLabel} onCommit={(label) => onCode(c.id, { label })} />
            <TextInput label="Description" value={c.description} max={L.codeDescription} onCommit={(description) => onCode(c.id, { description })} />
            <div className="rme-field">
              <span className="rme-field-label">Means</span>
              <div className="rme-checks" role="group" aria-label={`What ${c.id} means`}>
                {CODE_MEANINGS.map((m) => (
                  <label key={m}>
                    <input type="checkbox" checked={c.means.includes(m)} onChange={(e) => onCode(c.id, { means: e.target.checked ? [...c.means, m] : c.means.filter((x) => x !== m) })} />
                    {MEANING_LABELS[m]}
                  </label>
                ))}
              </div>
            </div>
            <div className="rme-field">
              <span className="rme-field-label">Colour</span>
              <div className="rme-inline">
                <label className="rme-color" title={`${c.label} colour`}>
                  <span className="rme-swatch" style={{ background: codeColor(c, theme) }} />
                  <input type="color" aria-label={`${c.label} colour`} value={toHex(codeColor(c, theme))} onChange={(e) => onCode(c.id, { color: e.target.value })} />
                </label>
                {c.color ? (
                  <button type="button" className="te-link" onClick={() => onCode(c.id, { color: null })}>
                    Theme colour
                  </button>
                ) : (
                  <span className="rme-muted">theme</span>
                )}
                <button type="button" className="te-link rme-danger" data-action="remove-code" disabled={data.codes.length <= 1} onClick={() => onRemoveCode(c.id)} title={`Used in ${used(c.id)} activities`}>
                  Delete code
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="rme-inline">
        <button type="button" className="rme-btn" data-action="add-code" disabled={data.codes.length >= limits.maxCodes} onClick={onAddCode}>
          Add code
        </button>
      </div>
      <div className="rme-grid">
        <TextInput label="A section is called (singular)" value={data.sectionLabel} max={L.columnLabel} placeholder="Section" onCommit={(sectionLabel) => onLabels({ sectionLabel })} validate={(v) => (v.trim() ? null : "Required.")} />
        <TextInput label="Sections are called (plural)" value={data.sectionsLabel} max={L.columnLabel} placeholder="Sections" onCommit={(sectionsLabel) => onLabels({ sectionsLabel })} validate={(v) => (v.trim() ? null : "Required.")} />
      </div>
    </details>
  );
}

/* ---------------------------------------------------------------------------
 * JSON import / export
 * ------------------------------------------------------------------------- */

export interface MatrixDataPanelProps {
  data: ResponsibilityMatrixData;
  limits: ResponsibilityMatrixLimits;
  onImport: (data: ResponsibilityMatrixData) => void;
}

export function MatrixDataPanel({ data, limits, onImport }: MatrixDataPanelProps) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; issues: MatrixIssue[] } | null>(null);
  const json = JSON.stringify(data, null, 2);

  function apply() {
    let raw: unknown;
    try {
      raw = JSON.parse(draft);
    } catch (e) {
      setResult({ ok: false, message: `Not valid JSON: ${(e as Error).message}`, issues: [] });
      return;
    }
    const { data: next, issues } = normalizeResponsibilityMatrix(raw, limits);
    if (!next) {
      setResult({ ok: false, message: "The data was not imported:", issues: issues.filter((i) => i.level === "error") });
      return;
    }
    onImport(next);
    const warnings = issues.filter((i) => i.level === "warning");
    const acts = next.sections.reduce((n, s) => n + s.activities.length, 0);
    setResult({
      ok: true,
      message: `Imported ${next.roles.length} role${next.roles.length === 1 ? "" : "s"}, ${next.sections.length} ${next.sections.length === 1 ? next.sectionLabel.toLowerCase() : next.sectionsLabel.toLowerCase()} and ${acts} activit${acts === 1 ? "y" : "ies"}${warnings.length ? ` with ${warnings.length} correction${warnings.length === 1 ? "" : "s"}:` : "."}`,
      issues: warnings,
    });
    setDraft("");
  }

  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "responsibility-matrix.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <details className="rme-panel rme-details" data-panel="data">
      <summary>Data (JSON import / export)</summary>
      <div className="rme-grid rme-grid-wide">
        <div className="rme-field">
          <label className="rme-field-label" htmlFor={`${id}-export`}>
            Current content
          </label>
          <textarea id={`${id}-export`} className="rme-code-area" readOnly rows={10} value={json} />
          <div className="rme-inline">
            <button type="button" className="rme-btn" data-action="download" onClick={download}>
              Download JSON
            </button>
          </div>
        </div>
        <div className="rme-field">
          <label className="rme-field-label" htmlFor={`${id}-import`}>
            Import (replaces the current content; Undo brings it back)
          </label>
          <textarea
            id={`${id}-import`}
            className="rme-code-area"
            rows={10}
            spellCheck={false}
            placeholder='{ "roles": [ { "id": "…", "name": "…" } ], "sections": [ { "id": "…", "name": "…", "activities": [ { "id": "…", "name": "…", "assignments": { "role-id": "R" } } ] } ] }'
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="rme-inline">
            <button type="button" className="rme-btn" data-action="import" onClick={apply} disabled={!draft.trim()}>
              Validate and import
            </button>
          </div>
        </div>
      </div>
      <div className={`rme-report ${result ? (result.ok ? "is-ok" : "has-warnings") : ""}`} role="status" aria-live="polite">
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
