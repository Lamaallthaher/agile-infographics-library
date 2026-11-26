import { useEffect, useId, useState } from "react";
import { DEFAULT_PRIMARY, IconPicker, normalizeHex, rgbToHex, THEME_PRESETS, ThemeColorControl, type IconKey } from "@agile-infographics/core";
import {
  CAPABILITY_STATUSES,
  checkValueChainContrast,
  isSafeHref,
  LAYOUT_LABELS,
  LAYOUTS,
  normalizeValueChain,
  STATUS_LABELS,
  TITLE_WEIGHTS,
  TYPE_SCALES,
  VALUE_CHAIN_OVERRIDE_KEYS,
  VALUE_CHAIN_OVERRIDE_LABELS,
  type Capability,
  type CapabilityStatus,
  type Link,
  type Metadata,
  type Stage,
  type ValueChainAppearance,
  type ValueChainData,
  type ValueChainIssue,
  type ValueChainLimits,
  type ValueChainOverrideKey,
  type ValueChainTheme,
} from "../renderer";
import type { CapabilityPatch, StagePatch } from "./useValueChain";

/** Any CSS colour we generate (#hex or rgba()) → #rrggbb for <input type="color">. */
export function toHex(value: string): string {
  const n = normalizeHex(value);
  if (n) return n;
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) return "#000000";
  const [r, g, b] = m[1].split(",").map((x) => parseFloat(x) / 255);
  return rgbToHex({ r, g, b });
}

export function Segmented<T extends string | number | boolean>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="vcce-field">
      <span className="vcce-field-label">{label}</span>
      <div className="vcce-segmented" role="group" aria-label={label}>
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

/* ---------------------------------------------------------------------------
 * Appearance
 * ------------------------------------------------------------------------- */

export interface ValueChainAppearancePanelProps {
  appearance: ValueChainAppearance;
  theme: ValueChainTheme;
  /** Current stages, so the contrast report covers every stage colour. */
  stages: readonly Stage[];
  onChange: (patch: Partial<ValueChainAppearance>) => void;
  onReset: () => void;
}

export function ValueChainAppearancePanel({ appearance: a, theme, stages, onChange, onReset }: ValueChainAppearancePanelProps) {
  const id = useId();
  const failing = checkValueChainContrast(theme, stages, a.stageColoring).filter((c) => !c.passes);
  const overrides = a.overrides;
  const setOverride = (key: ValueChainOverrideKey, value: string | null) => {
    const next = { ...overrides };
    if (value) next[key] = value;
    else delete next[key];
    onChange({ overrides: next });
  };
  const secondaryValue = toHex(a.secondary ?? theme.rule);

  return (
    <section className="vcce-panel" aria-labelledby={`${id}-h`} data-panel="appearance">
      <div className="vcce-panel-head">
        <h3 id={`${id}-h`}>Appearance</h3>
        <button type="button" className="te-link" data-action="reset-appearance" onClick={onReset}>
          Reset appearance
        </button>
      </div>
      <div className="vcce-grid">
        <div className="vcce-field vcce-field-wide">
          <span className="vcce-field-label">Theme presets</span>
          <div className="vcce-segmented" role="group" aria-label="Theme presets">
            {THEME_PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={a.preset === p.id} onClick={() => onChange({ base: p.base, preset: p.id })}>
                <span className="vcce-dot" style={{ background: p.base }} />
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <div className="vcce-field">
          <ThemeColorControl
            value={a.base}
            isDefault={a.base === DEFAULT_PRIMARY}
            onChange={(hex) => onChange({ base: hex, preset: THEME_PRESETS.find((p) => p.base === hex)?.id ?? null })}
            onReset={() => onChange({ base: DEFAULT_PRIMARY, preset: "navy" })}
          />
          <p className="te-hint">Primary colour: the stages, row headers and text are generated from it.</p>
        </div>
        <div className="vcce-field">
          <span className="vcce-field-label">Secondary colour</span>
          <div className="vcce-inline">
            <label className="vcce-color" title="Secondary colour">
              <span className="vcce-swatch" style={{ background: secondaryValue }} />
              <input type="color" aria-label="Secondary colour" value={secondaryValue} onChange={(e) => onChange({ secondary: e.target.value })} />
            </label>
            {a.secondary ? (
              <button type="button" className="te-link" onClick={() => onChange({ secondary: null })}>
                Automatic
              </button>
            ) : (
              <span className="vcce-muted">automatic</span>
            )}
          </div>
          <p className="te-hint">The title rule, accents and status chips.</p>
        </div>
        <Segmented label="Colour scheme" value={a.scheme} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} onChange={(scheme) => onChange({ scheme })} />
        <Segmented label="Opening layout" value={a.defaultLayout} options={LAYOUTS.map((l) => ({ value: l, label: LAYOUT_LABELS[l] }))} onChange={(defaultLayout) => onChange({ defaultLayout })} />
        <Segmented
          label="Stage colours"
          value={a.stageColoring}
          options={[
            { value: "progressive", label: "Progressive" },
            { value: "uniform", label: "Uniform" },
          ]}
          onChange={(stageColoring) => onChange({ stageColoring })}
        />
        <Segmented
          label="Stage shape"
          value={a.stageShape}
          options={[
            { value: "chevron", label: "Chevrons" },
            { value: "block", label: "Blocks" },
          ]}
          onChange={(stageShape) => onChange({ stageShape })}
        />
        <Segmented
          label="Cards"
          value={a.cardStyle}
          options={[
            { value: "column", label: "Column cap" },
            { value: "accent", label: "Accent bar" },
            { value: "filled", label: "Tinted" },
            { value: "outline", label: "Outline" },
          ]}
          onChange={(cardStyle) => onChange({ cardStyle })}
        />
        <Segmented
          label="Corners"
          value={a.radius}
          options={[
            { value: "square", label: "Square" },
            { value: "soft", label: "Soft" },
            { value: "round", label: "Round" },
          ]}
          onChange={(radius) => onChange({ radius })}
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
      <details className="vcce-details" data-section="content-options">
        <summary>Content and layout options</summary>
        <div className="vcce-grid vcce-grid-top">
          <Segmented label="Icons" value={a.showIcons} options={ON_OFF} onChange={(showIcons) => onChange({ showIcons })} />
          <Segmented label="Stage descriptions" value={a.showStageDescriptions} options={ON_OFF} onChange={(showStageDescriptions) => onChange({ showStageDescriptions })} />
          <Segmented label="Capability descriptions" value={a.showCapabilityDescriptions} options={ON_OFF} onChange={(showCapabilityDescriptions) => onChange({ showCapabilityDescriptions })} />
          <Segmented label="Card details (owner, status, tags…)" value={a.showDetails} options={ON_OFF} onChange={(showDetails) => onChange({ showDetails })} />
          <Segmented label="Row headers" value={a.showRowHeaders} options={ON_OFF} onChange={(showRowHeaders) => onChange({ showRowHeaders })} />
          <Segmented label="Stage numbers" value={a.showNumbers} options={ON_OFF} onChange={(showNumbers) => onChange({ showNumbers })} />
          <Segmented
            label="Horizontal: column width"
            value={a.columnWidth}
            options={[
              { value: "narrow", label: "Narrow" },
              { value: "standard", label: "Standard" },
              { value: "wide", label: "Wide" },
            ]}
            onChange={(columnWidth) => onChange({ columnWidth })}
          />
          <Segmented
            label="Vertical: capabilities as"
            value={a.verticalCards}
            options={[
              { value: "grid", label: "Grid" },
              { value: "list", label: "List" },
            ]}
            onChange={(verticalCards) => onChange({ verticalCards })}
          />
        </div>
      </details>
      <details className="vcce-details" data-section="colours">
        <summary>
          Advanced colours
          {Object.keys(overrides).length > 0 && <span className="vcce-badge">{Object.keys(overrides).length} customised</span>}
        </summary>
        <p className="te-hint">Override individual colours. Text that you do not override is re-checked automatically for readability. Individual stage colours are set on each stage.</p>
        <div className="vcce-overrides">
          {VALUE_CHAIN_OVERRIDE_KEYS.map((key) => {
            const custom = overrides[key];
            const current = toHex(custom ?? theme[key]);
            return (
              <div key={key} className={`vcce-override ${custom ? "is-custom" : ""}`} data-override={key}>
                <label className="vcce-color">
                  <span className="vcce-swatch" style={{ background: current }} />
                  <input type="color" aria-label={`${VALUE_CHAIN_OVERRIDE_LABELS[key]} colour`} value={current} onChange={(e) => setOverride(key, e.target.value)} />
                </label>
                <span className="vcce-override-name">{VALUE_CHAIN_OVERRIDE_LABELS[key]}</span>
                {custom ? (
                  <button type="button" className="te-link" onClick={() => setOverride(key, null)} aria-label={`Use automatic ${VALUE_CHAIN_OVERRIDE_LABELS[key]} colour`}>
                    Auto
                  </button>
                ) : (
                  <span className="vcce-muted">auto</span>
                )}
              </div>
            );
          })}
        </div>
      </details>
      <div className={`vcce-report ${failing.length ? "has-warnings" : ""}`} role="status" data-contrast-report="">
        {failing.length === 0 ? (
          <span>✓ All text meets WCAG AA contrast (4.5:1).</span>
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
 * Inspector fields
 * ------------------------------------------------------------------------- */

/** A text input committed as you type; `validate` blocks committing invalid text. */
function TextInput({ label, value, max, placeholder, onCommit, validate }: { label: string; value: string; max: number; placeholder?: string; onCommit: (v: string) => void; validate?: (v: string) => string | null }) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  // Follow outside changes (another item selected, Undo, import) but never rewrite what is being typed.
  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);
  const error = validate && draft.trim() ? validate(draft) : null;
  return (
    <div className="vcce-field">
      <label className="vcce-field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={`vcce-input ${error ? "is-invalid" : ""}`}
        type="text"
        maxLength={max}
        placeholder={placeholder}
        value={draft}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setDraft(e.target.value);
          if (!validate || !e.target.value.trim() || !validate(e.target.value)) onCommit(e.target.value);
        }}
      />
      {error && (
        <p id={`${id}-err`} className="te-hint te-hint-error">
          {error}
        </p>
      )}
    </div>
  );
}

/** Multi-line text parsed line by line; committed only when every line is valid. */
function LinesInput<T>({
  label,
  hint,
  value,
  format,
  parse,
  onCommit,
}: {
  label: string;
  hint: string;
  value: T;
  format: (v: T) => string;
  parse: (text: string) => { value: T; error: string | null };
  onCommit: (v: T) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(() => format(value));
  const [focused, setFocused] = useState(false);
  const formatted = format(value);
  useEffect(() => {
    if (!focused) setDraft(formatted);
  }, [formatted, focused]);
  const { error } = parse(draft);
  return (
    <div className="vcce-field">
      <label className="vcce-field-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className={`vcce-input vcce-lines ${error ? "is-invalid" : ""}`}
        rows={3}
        spellCheck={false}
        value={draft}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint`}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setDraft(e.target.value);
          const parsed = parse(e.target.value);
          if (!parsed.error) onCommit(parsed.value);
        }}
      />
      <p id={`${id}-hint`} className={`te-hint ${error ? "te-hint-error" : ""}`}>
        {error ?? hint}
      </p>
    </div>
  );
}

const formatMeta = (m: Metadata) =>
  Object.entries(m)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
function parseMeta(text: string, max: number): { value: Metadata; error: string | null } {
  const value: Metadata = {};
  const lines = text.split("\n").filter((l) => l.trim());
  for (const line of lines) {
    const at = line.indexOf(":");
    if (at <= 0) return { value, error: `“${line.trim()}” needs the form Name: value.` };
    value[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  if (Object.keys(value).length > max) return { value, error: `At most ${max} details.` };
  return { value, error: null };
}
const formatLinks = (links: Link[]) => links.map((l) => (l.label ? `${l.label} | ${l.href}` : l.href)).join("\n");
function parseLinks(text: string, max: number): { value: Link[]; error: string | null } {
  const value: Link[] = [];
  const lines = text.split("\n").filter((l) => l.trim());
  for (const line of lines) {
    const bar = line.lastIndexOf("|");
    const label = bar >= 0 ? line.slice(0, bar).trim() : "";
    const href = (bar >= 0 ? line.slice(bar + 1) : line).trim();
    if (!isSafeHref(href)) return { value, error: `“${href}” is not allowed. Use an https://, http:// or mailto: link, a /path or a #anchor.` };
    value.push({ label, href });
  }
  if (value.length > max) return { value, error: `At most ${max} links.` };
  return { value, error: null };
}

function IconField({ icon, name, onChange }: { icon: IconKey | null; name: string; onChange: (icon: IconKey | null) => void }) {
  return (
    <div className="vcce-field">
      <span className="vcce-field-label">Icon</span>
      <div className="vcce-inline">
        <span className={`vcce-icon-wrap ${icon ? "" : "is-empty"}`}>
          <IconPicker value={icon ?? "target"} componentName={name} buttonClassName="vcce-icon-button" badge={false} onChange={(i) => onChange(i)} />
        </span>
        {icon ? (
          <button type="button" className="te-link" onClick={() => onChange(null)}>
            No icon
          </button>
        ) : (
          <span className="vcce-muted">none</span>
        )}
      </div>
    </div>
  );
}

function SharedFields({ item, limits, onChange }: { item: Stage | Capability; limits: ValueChainLimits; onChange: (patch: { category?: string; tags?: string[]; metadata?: Metadata; links?: Link[] }) => void }) {
  const L = limits.maxLength;
  return (
    <>
      <TextInput label="Category (optional)" value={item.category} max={L.category} placeholder="For example: Governance" onCommit={(category) => onChange({ category: category.trim() })} />
      <TextInput
        label={`Tags (comma-separated, up to ${limits.maxTags})`}
        value={item.tags.join(", ")}
        max={limits.maxTags * (L.tag + 2)}
        placeholder="For example: Priority, 2027"
        onCommit={(v) => onChange({ tags: v.split(",").map((t) => t.trim()).filter(Boolean) })}
      />
      <LinesInput label="Details (one per line)" hint="Name: value — for example “Maturity: 3”." value={item.metadata} format={formatMeta} parse={(t) => parseMeta(t, limits.maxMetadata)} onCommit={(metadata) => onChange({ metadata })} />
      <LinesInput label="Links (one per line)" hint="Label | https://… — the label is optional." value={item.links} format={formatLinks} parse={(t) => parseLinks(t, limits.maxLinks)} onCommit={(links) => onChange({ links })} />
    </>
  );
}

/* ---------------------------------------------------------------------------
 * Inspectors
 * ------------------------------------------------------------------------- */

export interface StageInspectorProps {
  stage: Stage;
  index: number;
  count: number;
  /** The stage's current colour (custom or from the theme). */
  color: string;
  limits: ValueChainLimits;
  onChange: (patch: StagePatch) => void;
  onAddCapability: () => void;
}

export function StageInspector({ stage, index, count, color, limits, onChange, onAddCapability }: StageInspectorProps) {
  const id = useId();
  return (
    <section className="vcce-panel" aria-labelledby={`${id}-h`} data-inspector={stage.id} data-inspector-kind="stage">
      <div className="vcce-panel-head">
        <h3 id={`${id}-h`}>
          <span className="vcce-muted">
            Stage {index + 1} of {count}
          </span>{" "}
          <span className="vcce-name">{stage.title || "Untitled"}</span>
        </h3>
        <span className="vcce-muted">Title and description are edited on the infographic.</span>
      </div>
      <div className="vcce-grid" key={stage.id}>
        <TextInput label="Short label (narrow screens)" value={stage.shortLabel} max={limits.maxLength.shortLabel} placeholder="For example: Plan" onCommit={(shortLabel) => onChange({ shortLabel: shortLabel.trim() })} />
        <div className="vcce-field">
          <span className="vcce-field-label">Stage colour</span>
          <div className="vcce-inline">
            <label className="vcce-color" title="Stage colour">
              <span className="vcce-swatch" style={{ background: color }} />
              <input type="color" aria-label="Stage colour" value={toHex(color)} onChange={(e) => onChange({ color: e.target.value })} />
            </label>
            {stage.color ? (
              <button type="button" className="te-link" onClick={() => onChange({ color: null })}>
                Theme colour
              </button>
            ) : (
              <span className="vcce-muted">theme colour</span>
            )}
          </div>
        </div>
        <IconField icon={stage.icon} name={`stage ${stage.title}`} onChange={(icon) => onChange({ icon })} />
        <SharedFields item={stage} limits={limits} onChange={onChange} />
        <div className="vcce-field">
          <span className="vcce-field-label">Capabilities</span>
          <div className="vcce-inline">
            <span className="vcce-muted">
              {stage.capabilities.length} of up to {limits.maxCapabilities}
            </span>
            <button type="button" className="vcce-btn" data-action="inspector-add-capability" disabled={stage.capabilities.length >= limits.maxCapabilities} onClick={onAddCapability}>
              Add capability
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export interface CapabilityInspectorProps {
  capability: Capability;
  stage: Stage;
  stages: readonly Stage[];
  limits: ValueChainLimits;
  onChange: (patch: CapabilityPatch) => void;
  /** Moves the capability to another stage. */
  onMoveToStage: (stageId: string) => void;
}

export function CapabilityInspector({ capability: c, stage, stages, limits, onChange, onMoveToStage }: CapabilityInspectorProps) {
  const id = useId();
  const L = limits.maxLength;
  return (
    <section className="vcce-panel" aria-labelledby={`${id}-h`} data-inspector={c.id} data-inspector-kind="capability">
      <div className="vcce-panel-head">
        <h3 id={`${id}-h`}>
          <span className="vcce-muted">Capability in {stage.title || "Untitled stage"}</span> <span className="vcce-name">{c.title || "Untitled"}</span>
        </h3>
        <span className="vcce-muted">Title and description are edited on the infographic.</span>
      </div>
      <div className="vcce-grid" key={c.id}>
        <div className="vcce-field">
          <label className="vcce-field-label" htmlFor={`${id}-stage`}>
            Stage
          </label>
          <select id={`${id}-stage`} className="vcce-input" value={stage.id} onChange={(e) => onMoveToStage(e.target.value)}>
            {stages.map((s, i) => (
              <option key={s.id} value={s.id} disabled={s.id !== stage.id && s.capabilities.length >= limits.maxCapabilities}>
                {i + 1}. {s.title || "Untitled stage"}
              </option>
            ))}
          </select>
        </div>
        <TextInput label="Code (optional)" value={c.code} max={L.code} placeholder="For example: C-04" onCommit={(code) => onChange({ code: code.trim() })} />
        <TextInput label="Owner or responsible role" value={c.owner} max={L.owner} placeholder="For example: Head of Operations" onCommit={(owner) => onChange({ owner })} />
        <Segmented<CapabilityStatus> label="Status" value={c.status} options={CAPABILITY_STATUSES.map((s) => ({ value: s, label: s ? STATUS_LABELS[s] : "None" }))} onChange={(status) => onChange({ status })} />
        <IconField icon={c.icon} name={`capability ${c.title}`} onChange={(icon) => onChange({ icon })} />
        <SharedFields item={c} limits={limits} onChange={onChange} />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * JSON import / export
 * ------------------------------------------------------------------------- */

export interface ValueChainDataPanelProps {
  data: ValueChainData;
  limits: ValueChainLimits;
  onImport: (data: ValueChainData) => void;
}

export function ValueChainDataPanel({ data, limits, onImport }: ValueChainDataPanelProps) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; issues: ValueChainIssue[] } | null>(null);
  const json = JSON.stringify(data, null, 2);

  function apply() {
    let raw: unknown;
    try {
      raw = JSON.parse(draft);
    } catch (e) {
      setResult({ ok: false, message: `Not valid JSON: ${(e as Error).message}`, issues: [] });
      return;
    }
    const { data: next, issues } = normalizeValueChain(raw, limits);
    if (!next) {
      setResult({ ok: false, message: "The data was not imported:", issues: issues.filter((i) => i.level === "error") });
      return;
    }
    onImport(next);
    const warnings = issues.filter((i) => i.level === "warning");
    const caps = next.stages.reduce((n, s) => n + s.capabilities.length, 0);
    setResult({
      ok: true,
      message: `Imported ${next.stages.length} stage${next.stages.length === 1 ? "" : "s"} and ${caps} capabilit${caps === 1 ? "y" : "ies"}${warnings.length ? ` with ${warnings.length} correction${warnings.length === 1 ? "" : "s"}:` : "."}`,
      issues: warnings,
    });
    setDraft("");
  }

  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "value-chain.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <details className="vcce-panel vcce-details" data-panel="data">
      <summary>Data (JSON import / export)</summary>
      <div className="vcce-grid vcce-grid-wide">
        <div className="vcce-field">
          <label className="vcce-field-label" htmlFor={`${id}-export`}>
            Current content
          </label>
          <textarea id={`${id}-export`} className="vcce-code" readOnly rows={10} value={json} />
          <div className="vcce-inline">
            <button type="button" className="vcce-btn" data-action="download" onClick={download}>
              Download JSON
            </button>
          </div>
        </div>
        <div className="vcce-field">
          <label className="vcce-field-label" htmlFor={`${id}-import`}>
            Import (replaces the current content; Undo brings it back)
          </label>
          <textarea
            id={`${id}-import`}
            className="vcce-code"
            rows={10}
            spellCheck={false}
            placeholder='{ "stages": [ { "id": "…", "title": "…", "capabilities": [ … ] } ] }'
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="vcce-inline">
            <button type="button" className="vcce-btn" data-action="import" onClick={apply} disabled={!draft.trim()}>
              Validate and import
            </button>
          </div>
        </div>
      </div>
      <div className={`vcce-report ${result ? (result.ok ? "is-ok" : "has-warnings") : ""}`} role="status" aria-live="polite">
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
