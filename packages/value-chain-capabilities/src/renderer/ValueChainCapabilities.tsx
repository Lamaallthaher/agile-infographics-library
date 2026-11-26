import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { generatePalette, icons, type IconKey } from "@agile-infographics/core";
import {
  COLUMN_WIDTHS,
  DEFAULT_VALUE_CHAIN_LIMITS,
  EMPTY_SELECTION,
  horizontalColumns,
  LAYOUT_LABELS,
  LAYOUTS,
  normalizeValueChain,
  resolveAppearance,
  resolveSelection,
  STATUS_LABELS,
} from "./model";
import { paletteToValueChainTheme, stageColors, valueChainThemeToCssVars } from "./theme";
import type {
  Capability,
  Link,
  Metadata,
  Stage,
  TextSlotProps,
  ValueChainAppearance,
  ValueChainData,
  ValueChainInput,
  ValueChainLayout,
  ValueChainLimits,
  ValueChainSelection,
  ValueChainSlots,
  ValueChainTheme,
} from "./types";
import "./value-chain-capabilities.css";

export interface ValueChainCapabilitiesProps {
  /** The content. Client data is validated and completed with `normalizeValueChain()`. */
  data: ValueChainInput | ValueChainData;
  /** Look and options; anything left out uses `DEFAULT_VALUE_CHAIN_APPEARANCE`. */
  appearance?: Partial<ValueChainAppearance>;
  /** Final colour overrides on top of the generated theme. */
  theme?: Partial<ValueChainTheme>;
  limits?: ValueChainLimits;
  /** Controlled layout; omit to let the component manage it (it opens in `appearance.defaultLayout`, "horizontal" by default). */
  layout?: ValueChainLayout;
  onLayoutChange?: (layout: ValueChainLayout) => void;
  /** Show the Horizontal / Vertical buttons beside the infographic (default true). */
  showLayoutSwitch?: boolean;
  /** Controlled selection; omit to let the component manage it. */
  selection?: Partial<ValueChainSelection>;
  onSelect?: (selection: ValueChainSelection) => void;
  /** Render slots (editing). Without them the infographic is read-only. */
  slots?: ValueChainSlots;
  className?: string;
}

const RADIUS = { square: "0.2rem", soft: "0.65rem", round: "1.1rem" } as const;
const GAP = { compact: "0.45rem", comfortable: "0.7rem", spacious: "1.05rem" } as const;
/** Width of the row-header column (em). */
const HEADER_COLUMN = 7.5;

function DefaultText({ value, className, as: Tag }: TextSlotProps) {
  if (!value.trim()) return null;
  return <Tag className={className}>{value}</Tag>;
}

function Glyph({ icon }: { icon: IconKey }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[icon]}
    </svg>
  );
}

function LayoutIcon({ layout }: { layout: ValueChainLayout }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      {layout === "horizontal" ? (
        <path d="M2 4h4l1.5 2L6 8H2l1.5-2ZM8 4h4l1.5 2L12 8H8l1.5-2ZM14 4h4v4h-4ZM2.5 11h3v5h-3ZM8.5 11h3v5h-3ZM14.5 11h3v5h-3Z" />
      ) : (
        <path d="M3 2h5v3L5.5 6.5 3 5ZM3 8h5v3l-2.5 1.5L3 11ZM3 14h5v3l-2.5 1.5L3 17ZM10 2.5h7v3h-7ZM10 8.5h7v3h-7ZM10 14.5h7v3h-7Z" />
      )}
    </svg>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Value Chain & Capabilities: the stages through which an organisation
 * delivers value, shown as connected chevrons, with the capabilities each
 * stage requires in aligned columns beneath (Horizontal) or grouped beside
 * each stage in a top-to-bottom sequence (Vertical). Two buttons beside the
 * infographic switch between the layouts; the data stays the same.
 */
export function ValueChainCapabilities({
  data,
  appearance: appearanceInput,
  theme: themeInput,
  limits = DEFAULT_VALUE_CHAIN_LIMITS,
  layout: layoutInput,
  onLayoutChange,
  showLayoutSwitch = true,
  selection: selectionInput,
  onSelect,
  slots = {},
  className = "",
}: ValueChainCapabilitiesProps) {
  const Text = slots.Text ?? DefaultText;
  const editable = Boolean(slots.Text);
  const { data: model, issues } = useMemo(() => normalizeValueChain(data, limits), [data, limits]);
  const look = useMemo(() => resolveAppearance(appearanceInput), [appearanceInput]);
  const theme = useMemo(
    () => ({ ...paletteToValueChainTheme(generatePalette(look.base), { secondary: look.secondary, scheme: look.scheme, overrides: look.overrides }), ...themeInput }),
    [look, themeInput],
  );

  // ---- Layout (controlled or own; a new instance opens in the appearance's default, "horizontal") ----
  const [ownLayout, setOwnLayout] = useState<ValueChainLayout | null>(null);
  const layout: ValueChainLayout = layoutInput ?? ownLayout ?? look.defaultLayout;
  const [announcement, setAnnouncement] = useState("");
  const setLayout = (next: ValueChainLayout) => {
    if (next === layout) return;
    if (layoutInput === undefined) setOwnLayout(next);
    onLayoutChange?.(next);
    setAnnouncement(`${LAYOUT_LABELS[next]} layout.`);
  };

  // ---- Selection (controlled or own) ----
  const [ownSelection, setOwnSelection] = useState<Partial<ValueChainSelection>>(EMPTY_SELECTION);
  const selection = model ? resolveSelection(model, selectionInput ?? ownSelection) : EMPTY_SELECTION;
  const select = useCallback(
    (next: ValueChainSelection, message: string) => {
      if (selectionInput === undefined) setOwnSelection(next);
      onSelect?.(next);
      setAnnouncement(message);
    },
    [selectionInput, onSelect],
  );

  // ---- Horizontal columns: measured, so stages wrap onto balanced rows when space runs out ----
  const rootRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const stageCount = model?.stages.length ?? 0;
  const [fit, setFit] = useState<{ cols: number; headers: boolean }>({ cols: stageCount, headers: true });
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el || layout !== "horizontal") return;
    const measure = () => {
      const em = parseFloat(getComputedStyle(el).fontSize) || 16;
      const width = el.clientWidth / em;
      const min = COLUMN_WIDTHS[look.columnWidth];
      const gap = 0.6;
      // With row headers, every stage must still fit on one row; otherwise the headers give way.
      const withHeaders = look.showRowHeaders && horizontalColumns(stageCount, width - HEADER_COLUMN - gap, min) === stageCount && width - HEADER_COLUMN >= stageCount * min;
      const cols = withHeaders ? stageCount : horizontalColumns(stageCount, width + gap, min + gap);
      setFit((f) => (f.cols === cols && f.headers === withHeaders ? f : { cols, headers: withHeaders }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout, stageCount, look.columnWidth, look.showRowHeaders, look.typography.scale]);

  if (!model) {
    const first = issues.find((i) => i.level === "error");
    return (
      <section className={`vcc vcc-invalid ${className}`.trim()} role="alert">
        <p>This value chain cannot be shown: {first ? `${first.path ? `${first.path}: ` : ""}${first.message}` : "invalid data"}.</p>
      </section>
    );
  }

  const stages = model.stages;
  const colors = stageColors(stages, theme, look.stageColoring);
  const hasSelection = Boolean(selection.stageId);

  const selectStage = (s: Stage) =>
    selection.stageId === s.id && !selection.capabilityId && !editable
      ? select(EMPTY_SELECTION, "Selection cleared.")
      : select({ stageId: s.id, capabilityId: null }, `Stage ${s.title}: ${plural(s.capabilities.length, "capability", "capabilities")}`);
  const selectCapability = (s: Stage, c: Capability) =>
    selection.capabilityId === c.id && !editable ? select({ stageId: s.id, capabilityId: null }, `Stage ${s.title}`) : select({ stageId: s.id, capabilityId: c.id }, `Capability ${c.title}, in ${s.title}`);

  // In the editor an item is selected by clicking anywhere on it (its text is editable, so it can't be a button).
  const pick = (fn: () => void) => (e: MouseEvent) => {
    if (!editable) return;
    if ((e.target as HTMLElement).closest("button, a, input, select")) return;
    e.stopPropagation();
    fn();
  };

  // Keyboard: arrows move between stages, or between capabilities; Home/End jump; Esc clears the selection.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA" || target.tagName === "INPUT") return;
    if (e.key === "Escape" && hasSelection) {
      e.preventDefault();
      select(EMPTY_SELECTION, "Selection cleared.");
      return;
    }
    const nav = target.dataset.nav;
    if (!nav || !["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = [...(rootRef.current?.querySelectorAll<HTMLElement>(`[data-nav="${nav}"]`) ?? [])];
    const i = items.indexOf(target);
    if (i < 0) return;
    e.preventDefault();
    const n = items.length;
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + n) % n;
    items[to].focus();
  };

  const style = {
    ...valueChainThemeToCssVars(theme),
    "--vcc-scale": String(look.typography.scale),
    "--vcc-title-weight": String(look.typography.titleWeight),
    "--vcc-radius": RADIUS[look.radius],
    "--vcc-gap": GAP[look.density],
  } as CSSProperties;

  // ---- Small building blocks ----
  const linkList = (links: Link[], owner: string) =>
    links.length > 0 && !editable ? (
      <ul className="vcc-links">
        {links.map((l, i) => {
          const external = /^https?:/i.test(l.href);
          return (
            <li key={i}>
              <a className="vcc-link" href={l.href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {l.label || "Open"}
                <span className="vcc-visually-hidden"> ({owner})</span>
                {external && <span className="vcc-visually-hidden"> (opens in a new tab)</span>}
                <span aria-hidden="true"> ↗</span>
              </a>
            </li>
          );
        })}
      </ul>
    ) : null;
  const metaList = (m: Metadata) => {
    const entries = Object.entries(m);
    if (!entries.length) return null;
    return (
      <dl className="vcc-meta">
        {entries.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    );
  };

  // ---- Capability card ----
  const renderCard = (s: Stage, c: Capability, index: number, stageIndex: number, style?: CSSProperties) => {
    const isSelected = selection.capabilityId === c.id;
    const dimmed = hasSelection && !editable && (selection.capabilityId ? !isSelected : selection.stageId !== s.id);
    const details = look.showDetails && (c.owner || c.status || c.category || c.tags.length || Object.keys(c.metadata).length || (c.links.length && !editable));
    return (
      <li
        key={c.id}
        className={["vcc-card", index === 0 && "is-first", isSelected && "is-selected", dimmed && "is-dimmed"].filter(Boolean).join(" ")}
        data-capability={c.id}
        data-stage-of={s.id}
        style={{ ...style, "--stage": colors[stageIndex].bg } as CSSProperties}
        onClick={pick(() => selectCapability(s, c))}
      >
        {slots.capabilityToolbar?.(s, c, index, stageIndex)}
        {(c.code || (look.showIcons && c.icon)) && (
          <div className="vcc-card-top">
            {look.showIcons && c.icon && (
              <span className="vcc-card-icon">
                <Glyph icon={c.icon} />
              </span>
            )}
            {c.code && <span className="vcc-code">{c.code}</span>}
          </div>
        )}
        {editable ? (
          <Text field={{ kind: "capabilityTitle", id: c.id }} value={c.title} className="vcc-card-title" as="h4" placeholder="Capability" />
        ) : (
          <h4 className="vcc-card-title">
            <button type="button" className="vcc-select" data-nav="capability" aria-pressed={isSelected} onClick={() => selectCapability(s, c)}>
              {c.title || "Untitled capability"}
            </button>
          </h4>
        )}
        {look.showCapabilityDescriptions && (
          <Text
            field={{ kind: "capabilityDescription", id: c.id }}
            value={c.description}
            className={`vcc-card-desc${c.description.trim() ? "" : " is-empty"}`}
            as="p"
            placeholder="Add a description…"
            multiline
          />
        )}
        {details ? (
          <div className="vcc-details">
            {(c.category || c.status || c.owner) && (
              <div className="vcc-chips">
                {c.category && <span className="vcc-chip vcc-category">{c.category}</span>}
                {c.status && (
                  <span className="vcc-chip vcc-status" data-status={c.status}>
                    {STATUS_LABELS[c.status]}
                  </span>
                )}
                {c.owner && (
                  <span className="vcc-owner" title="Owner">
                    <Glyph icon="people" />
                    <span className="vcc-visually-hidden">Owner: </span>
                    {c.owner}
                  </span>
                )}
              </div>
            )}
            {c.tags.length > 0 && (
              <ul className="vcc-tags" aria-label="Tags">
                {c.tags.map((t) => (
                  <li key={t} className="vcc-tag">
                    {t}
                  </li>
                ))}
              </ul>
            )}
            {metaList(c.metadata)}
            {linkList(c.links, c.title)}
          </div>
        ) : null}
      </li>
    );
  };

  const emptyState = (s: Stage, style?: CSSProperties) =>
    slots.addCapability ? null : (
      <li key="empty" className="vcc-empty" data-empty-stage={s.id} style={style}>
        No capabilities yet
      </li>
    );

  // ---- Stage (chevron) ----
  const stageInner = (s: Stage, i: number, vertical: boolean) => (
    <>
      {look.showNumbers && <span className="vcc-stage-no">{String(i + 1).padStart(2, "0")}</span>}
      {look.showIcons && s.icon && (
        <span className="vcc-stage-icon">
          <Glyph icon={s.icon} />
        </span>
      )}
      <div className="vcc-stage-text">
        {editable ? (
          <Text field={{ kind: "stageTitle", id: s.id }} value={s.title} className="vcc-stage-title" as="h3" placeholder="Stage" />
        ) : (
          <h3 className="vcc-stage-title">
            <button type="button" className="vcc-select" data-nav="stage" aria-pressed={selection.stageId === s.id && !selection.capabilityId} onClick={() => selectStage(s)}>
              {s.shortLabel ? (
                <>
                  <span className="vcc-full-title">{s.title || "Untitled stage"}</span>
                  <span className="vcc-short-title" aria-hidden="true">
                    {s.shortLabel}
                  </span>
                </>
              ) : (
                s.title || "Untitled stage"
              )}
              <span className="vcc-visually-hidden">
                {" "}
                (stage {i + 1} of {stages.length}, {plural(s.capabilities.length, "capability", "capabilities")})
              </span>
            </button>
          </h3>
        )}
        {vertical && look.showStageDescriptions && (
          <Text field={{ kind: "stageDescription", id: s.id }} value={s.description} className={`vcc-stage-desc${s.description.trim() ? "" : " is-empty"}`} as="p" placeholder="Add a description…" multiline />
        )}
        {vertical && look.showDetails && s.tags.length > 0 && (
          <ul className="vcc-tags is-on-stage" aria-label="Tags">
            {s.tags.map((t) => (
              <li key={t} className="vcc-tag">
                {t}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
  const stageClass = (s: Stage, i: number, extra: string) =>
    [
      "vcc-stage",
      extra,
      i === 0 && "is-first",
      i === stages.length - 1 && "is-last",
      selection.stageId === s.id && "is-selected",
      hasSelection && !editable && selection.stageId !== s.id && "is-dimmed",
    ]
      .filter(Boolean)
      .join(" ");
  const stageStyle = (i: number, extra?: CSSProperties) => ({ ...extra, "--stage": colors[i].bg, "--stage-fg": colors[i].fg }) as CSSProperties;

  // ---- Horizontal: an explicit grid, so every capability row lines up across the stages ----
  const renderHorizontal = () => {
    const cols = Math.max(1, Math.min(fit.cols, stages.length));
    const headers = fit.headers && cols === stages.length;
    const offset = headers ? 1 : 0;
    const items: ReactNode[] = [];
    let row = 1;
    const blocks = Math.ceil(stages.length / cols);
    for (let b = 0; b < blocks; b++) {
      const block = stages.slice(b * cols, (b + 1) * cols);
      const toolRow = slots.stageToolbar ? row++ : 0;
      const chevronRow = row++;
      const descRow = look.showStageDescriptions ? row++ : 0;
      const capRows = Math.max(1, ...block.map((s) => s.capabilities.length + (slots.addCapability && s.capabilities.length < limits.maxCapabilities ? 1 : 0)));
      const capStart = row;
      row += capRows;
      if (headers) {
        items.push(
          <div key="h-stages" className="vcc-rowhead vcc-rowhead-stages" style={{ gridColumn: 1, gridRow: chevronRow }}>
            <span className="vcc-rowhead-icon">
              <Glyph icon="link" />
            </span>
            <Text field={{ kind: "stagesLabel" }} value={model.stagesLabel} className="vcc-rowhead-text" as="span" placeholder="Value chain" />
          </div>,
          <div key="h-caps" className="vcc-rowhead vcc-rowhead-caps" style={{ gridColumn: 1, gridRow: `${descRow || capStart} / ${row}` }}>
            <span className="vcc-rowhead-icon is-large">
              <Glyph icon="cog" />
            </span>
            <Text field={{ kind: "capabilitiesLabel" }} value={model.capabilitiesLabel} className="vcc-rowhead-text" as="span" placeholder="Capabilities" />
          </div>,
        );
      }
      block.forEach((s, k) => {
        const i = b * cols + k;
        const col = offset + k + 1;
        const rowEnd = k === block.length - 1;
        if (toolRow) {
          items.push(
            <div key={`t-${s.id}`} className="vcc-stage-tools" data-tools-for={s.id} style={{ gridColumn: col, gridRow: toolRow }}>
              {slots.stageToolbar!(s, i, stages.length)}
            </div>,
          );
        }
        items.push(
          <div
            key={`s-${s.id}`}
            className={stageClass(s, i, [rowEnd && "is-row-end", k === 0 && "is-row-start"].filter(Boolean).join(" "))}
            data-stage={s.id}
            data-headed={headers && k === 0 ? "" : undefined}
            style={stageStyle(i, { gridColumn: col, gridRow: chevronRow })}
            onClick={pick(() => selectStage(s))}
          >
            {stageInner(s, i, false)}
          </div>,
        );
        if (descRow) {
          items.push(
            <div key={`d-${s.id}`} className="vcc-hdesc" data-desc-for={s.id} style={{ gridColumn: col, gridRow: descRow }}>
              <Text field={{ kind: "stageDescription", id: s.id }} value={s.description} className={`vcc-stage-desc${s.description.trim() ? "" : " is-empty"}`} as="p" placeholder="Add a description…" multiline />
            </div>,
          );
        }
        // One list per stage keeps the markup accessible; `display: contents` lets each card take its own grid row.
        const cards = s.capabilities.map((c, ci) => renderCard(s, c, ci, i, { gridColumn: col, gridRow: capStart + ci }));
        const tail =
          slots.addCapability && s.capabilities.length < limits.maxCapabilities ? (
            <li key="add" className="vcc-add-slot" style={{ gridColumn: col, gridRow: capStart + s.capabilities.length }}>
              {slots.addCapability(s)}
            </li>
          ) : s.capabilities.length === 0 ? (
            emptyState(s, { gridColumn: col, gridRow: capStart })
          ) : null;
        items.push(
          <ul key={`c-${s.id}`} className="vcc-col" data-column={s.id} aria-label={`${s.title || "Stage"}: ${plural(s.capabilities.length, "capability", "capabilities")}`}>
            {cards}
            {tail}
          </ul>,
        );
      });
    }
    return (
      <div
        className="vcc-h"
        data-cols={cols}
        data-wrapped={cols < stages.length ? "" : undefined}
        data-headers={headers ? "" : undefined}
        style={{ gridTemplateColumns: `${headers ? `${HEADER_COLUMN}em ` : ""}repeat(${cols}, minmax(0, 1fr))` }}
      >
        {items}
      </div>
    );
  };

  // ---- Vertical: stages flow top to bottom; each stage's capabilities are grouped beside it ----
  const renderVertical = () => (
    <div className="vcc-v" data-cards={look.verticalCards}>
      {look.showRowHeaders && (
        <div className="vcc-v-heads" aria-hidden={editable ? undefined : true}>
          <div className="vcc-rowhead vcc-rowhead-stages">
            <span className="vcc-rowhead-icon">
              <Glyph icon="link" />
            </span>
            <Text field={{ kind: "stagesLabel" }} value={model.stagesLabel} className="vcc-rowhead-text" as="span" placeholder="Value chain" />
          </div>
          <div className="vcc-rowhead vcc-rowhead-caps">
            <span className="vcc-rowhead-icon">
              <Glyph icon="cog" />
            </span>
            <Text field={{ kind: "capabilitiesLabel" }} value={model.capabilitiesLabel} className="vcc-rowhead-text" as="span" placeholder="Capabilities" />
          </div>
        </div>
      )}
      <ol className="vcc-v-list">
        {stages.map((s, i) => (
          <li key={s.id} className="vcc-v-row" data-row={s.id} style={stageStyle(i)}>
            {slots.stageToolbar && (
              <div className="vcc-stage-tools" data-tools-for={s.id}>
                {slots.stageToolbar(s, i, stages.length)}
              </div>
            )}
            <div className={stageClass(s, i, "vcc-v-stage")} data-stage={s.id} style={stageStyle(i)} onClick={pick(() => selectStage(s))}>
              {stageInner(s, i, true)}
              <span className="vcc-v-count">{plural(s.capabilities.length, "capability", "capabilities")}</span>
            </div>
            <ul className="vcc-v-caps vcc-col" data-column={s.id} aria-label={`${s.title || "Stage"}: ${plural(s.capabilities.length, "capability", "capabilities")}`}>
              {s.capabilities.map((c, ci) => renderCard(s, c, ci, i))}
              {slots.addCapability && s.capabilities.length < limits.maxCapabilities ? (
                <li key="add" className="vcc-add-slot">
                  {slots.addCapability(s)}
                </li>
              ) : s.capabilities.length === 0 ? (
                emptyState(s)
              ) : null}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );

  return (
    <section
      ref={rootRef}
      className={["vcc", editable && "is-editable", hasSelection && "has-selection", className].filter(Boolean).join(" ")}
      style={style}
      data-component="value-chain-capabilities"
      data-layout={layout}
      data-scheme={look.scheme}
      data-shape={look.stageShape}
      data-cards={look.cardStyle}
      aria-label={model.title || "Value chain and capabilities"}
      onKeyDown={onKeyDown}
      onClick={(e) => {
        // Clicking an empty area of the infographic clears the selection (display mode).
        if (!editable && hasSelection && !(e.target as HTMLElement).closest(".vcc-stage, .vcc-card, button, a")) select(EMPTY_SELECTION, "Selection cleared.");
      }}
    >
      <header className="vcc-head">
        <div className="vcc-head-text">
          {(editable || model.kicker) && <Text field={{ kind: "kicker" }} value={model.kicker} className={`vcc-kicker${model.kicker ? "" : " is-empty"}`} as="p" placeholder="Kicker" />}
          <Text field={{ kind: "title" }} value={model.title} className="vcc-title" as="h2" placeholder="Title" />
          <span className="vcc-rule" aria-hidden="true" />
          <Text field={{ kind: "subtitle" }} value={model.subtitle} className={`vcc-subtitle${model.subtitle ? "" : " is-empty"}`} as="p" placeholder="Add an introduction…" multiline />
        </div>
        {showLayoutSwitch && (
          <div className="vcc-layouts" role="group" aria-label="Layout">
            {LAYOUTS.map((l) => (
              <button key={l} type="button" className="vcc-layout-btn" data-layout={l} aria-pressed={layout === l} onClick={() => setLayout(l)}>
                <LayoutIcon layout={l} />
                {LAYOUT_LABELS[l]}
              </button>
            ))}
          </div>
        )}
      </header>
      <div ref={bodyRef} className="vcc-body" key={layout}>
        {layout === "horizontal" ? renderHorizontal() : renderVertical()}
      </div>
      <p className="vcc-visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
