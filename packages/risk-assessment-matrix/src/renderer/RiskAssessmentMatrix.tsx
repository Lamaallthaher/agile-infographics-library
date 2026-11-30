import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { generatePalette } from "@agile-infographics/core";
import {
  cellKey,
  DEFAULT_RISK_LIMITS,
  DEFAULT_SORT,
  distinctValues,
  EMPTY_FILTERS,
  filterRisks,
  hasActiveFilters,
  levelFor,
  levelRanges,
  normalizeRiskMatrix,
  possibleScores,
  resolveAppearance,
  resolveFilters,
  riskScore,
  SCORE_METHODS,
  scoreOf,
  sortRisks,
  summarizeRisks,
} from "./model";
import { levelColors, paletteToRiskTheme, riskThemeToCssVars, UNRATED_COLORS, type LevelColors } from "./theme";
import type {
  MatrixCell,
  Risk,
  RiskFilters,
  RiskMatrixAppearance,
  RiskMatrixData,
  RiskMatrixInput,
  RiskMatrixLimits,
  RiskMatrixSlots,
  RiskMatrixTheme,
  RiskSort,
  SeverityLevel,
  SortKey,
  TextSlotProps,
} from "./types";
import "./risk-assessment-matrix.css";

export interface RiskAssessmentMatrixProps {
  /** The content. Client data is validated and completed with `normalizeRiskMatrix()`. */
  data: RiskMatrixInput | RiskMatrixData;
  /** Look and options; anything left out uses `DEFAULT_RISK_APPEARANCE`. */
  appearance?: Partial<RiskMatrixAppearance>;
  /** Final colour overrides on top of the generated theme. */
  theme?: Partial<RiskMatrixTheme>;
  limits?: RiskMatrixLimits;
  /** Controlled filters; omit to let the component manage them. */
  filters?: Partial<RiskFilters>;
  onFiltersChange?: (filters: RiskFilters) => void;
  /** Controlled register order; omit to let the component manage it. */
  sort?: RiskSort;
  onSortChange?: (sort: RiskSort) => void;
  /** Controlled selected risk id (null = none); omit to let the component manage it. */
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Maximum height of the register (any CSS length); it then scrolls with its header kept visible. */
  maxHeight?: string;
  /** Render slots (editing). Without them the matrix is read-only. */
  slots?: RiskMatrixSlots;
  className?: string;
}

const DENSITY = { compact: "0.38em", comfortable: "0.6em", spacious: "0.85em" } as const;
/** Below this width (em) the register becomes cards (unless `narrowView` is "table"). */
const NARROW_EM = 40;
/** Below this width (em) the filters stack. */
const COMPACT_EM = 34;
/** Minimum width (em) of the register beside the heatmap. */
const REGISTER_MIN_EM = 34;
/** From this register width (em) category, owner, impact and likelihood get their own columns. */
const WIDE_REGISTER_EM = 58;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function DefaultText({ value, className, as: Tag }: TextSlotProps) {
  if (!value.trim()) return null;
  return <Tag className={className}>{value}</Tag>;
}

const levelVars = (c: LevelColors) => ({ "--lv-bg": c.bg, "--lv-fg": c.fg, "--lv-strong": c.strong }) as CSSProperties;

/** A risk's score with its severity: the colour is never the only cue (the level is written out). */
function ScoreChip({ score, level, colors, unratedText = "Not rated" }: { score: number | null; level: SeverityLevel | null; colors: Record<string, LevelColors>; unratedText?: string }) {
  if (score === null || !level) {
    return (
      <span className="ra-score is-unrated" style={levelVars(UNRATED_COLORS)}>
        {unratedText}
      </span>
    );
  }
  return (
    <span className="ra-score" data-level={level.id} style={levelVars(colors[level.id])}>
      <strong>{score}</strong>
      <span className="ra-score-label">{level.label || "Untitled"}</span>
    </span>
  );
}

/**
 * Risk Assessment Matrix: a risk register, an impact × likelihood heatmap and
 * the details of the selected risk, with a concise severity summary.
 * Selecting a heatmap cell filters the register; selecting a risk highlights
 * its cell. Scales, scoring method and severity levels come from the data, so
 * the same component serves any organisation's risk framework.
 */
export function RiskAssessmentMatrix({
  data,
  appearance: appearanceInput,
  theme: themeInput,
  limits = DEFAULT_RISK_LIMITS,
  filters: filtersInput,
  onFiltersChange,
  sort: sortInput,
  onSortChange,
  selectedId: selectedInput,
  onSelect,
  maxHeight,
  slots = {},
  className = "",
}: RiskAssessmentMatrixProps) {
  const Text = slots.Text ?? DefaultText;
  const editable = Boolean(slots.Text);
  const uid = useId();
  const { data: model, issues } = useMemo(() => normalizeRiskMatrix(data, limits), [data, limits]);
  const look = useMemo(() => resolveAppearance(appearanceInput), [appearanceInput]);
  const theme = useMemo(() => ({ ...paletteToRiskTheme(generatePalette(look.base), { overrides: look.overrides }), ...themeInput }), [look, themeInput]);
  const modelLevels = model?.levels;
  const colors = useMemo(() => levelColors(modelLevels ?? []), [modelLevels]);

  // ---- Filters, order and selection (controlled or own) ----
  const [ownFilters, setOwnFilters] = useState<RiskFilters>(EMPTY_FILTERS);
  const [ownSort, setOwnSort] = useState<RiskSort>(DEFAULT_SORT);
  const [ownSelected, setOwnSelected] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const filters = model ? resolveFilters(model, filtersInput ?? ownFilters) : EMPTY_FILTERS;
  const sort = sortInput ?? ownSort;
  const setFilters = (patch: Partial<RiskFilters>, message?: string) => {
    const next = { ...filters, ...patch };
    if (filtersInput === undefined) setOwnFilters(next);
    onFiltersChange?.(next);
    if (message !== undefined) setAnnouncement(message);
  };
  const setSort = (next: RiskSort) => {
    if (sortInput === undefined) setOwnSort(next);
    onSortChange?.(next);
  };
  const select = (id: string | null) => {
    if (selectedInput === undefined) setOwnSelected(id);
    onSelect?.(id);
  };

  // ---- Width: side-by-side layout and the card view depend on the measured width ----
  const rootRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState(80);
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const em = parseFloat(getComputedStyle(el).fontSize) || 16;
      const w = el.clientWidth / em;
      setSize((s) => (Math.abs(s - w) < 0.01 ? s : w));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [look.typography.scale]);

  if (!model) {
    const first = issues.find((i) => i.level === "error");
    return (
      <section className={`ra ra-invalid ${className}`.trim()} role="alert">
        <p>This risk matrix cannot be shown: {first ? `${first.path ? `${first.path}: ` : ""}${first.message}` : "invalid data"}.</p>
      </section>
    );
  }

  const { labels, levels, impactScale, likelihoodScale } = model;
  const risksWord = labels.risks.toLowerCase();
  const riskWord = labels.risk.toLowerCase();
  const nI = impactScale.length;
  const nL = likelihoodScale.length;
  const sign = SCORE_METHODS.find((m) => m.value === model.method)!.sign;
  const sideEm = Math.min(44, 10 + nL * 3.3);
  const split = look.showHeatmap && look.showRegister && look.layout === "auto" && size >= sideEm + REGISTER_MIN_EM;
  const cards = size < NARROW_EM && look.narrowView === "cards";
  const compact = size < COMPACT_EM;
  // A narrower register puts owner and category under the title and both ratings in one column.
  const registerEm = (split ? size - sideEm - 1.25 : size) - 3.5;
  const wideRegister = registerEm >= WIDE_REGISTER_EM;

  const summary = summarizeRisks(model);
  const active = hasActiveFilters(filters);
  const beforeCell = filterRisks(model, filters, true);
  const cellCounts = summarizeRisks(model, beforeCell).byCell;
  const visible = sortRisks(model, filters.cell ? beforeCell.filter((r) => r.impact === filters.cell!.impact && r.likelihood === filters.cell!.likelihood) : beforeCell, sort);
  const selectedRaw = selectedInput !== undefined ? selectedInput : ownSelected;
  const selected = visible.find((r) => r.id === selectedRaw) ?? null;
  const ranges = levelRanges(model);
  const categories = distinctValues(model.risks, "category");
  const owners = distinctValues(model.risks, "owner");
  const scores = possibleScores(model);
  const detailsId = `${uid}-details`;

  const levelOf = (r: Risk) => {
    const s = riskScore(model, r);
    return s === null ? null : levelFor(levels, s);
  };
  const impactText = (n: number | null) => (n ? `${n} · ${impactScale[n - 1].label || "Untitled"}` : "Not rated");
  const likelihoodText = (n: number | null) => (n ? `${n} · ${likelihoodScale[n - 1].label || "Untitled"}` : "Not rated");
  const cellText = (c: MatrixCell) => `${labels.impact} ${impactScale[c.impact - 1].label || c.impact} (${c.impact}) × ${labels.likelihood} ${likelihoodScale[c.likelihood - 1].label || c.likelihood} (${c.likelihood})`;
  const riskName = (r: Risk) => `${r.reference ? `${r.reference} ` : ""}${r.title || `Untitled ${riskWord}`}`;

  const clearFilters = () => setFilters(EMPTY_FILTERS, `Filters cleared. Showing all ${plural(summary.total, riskWord, risksWord)}.`);
  const toggleRisk = (r: Risk) => {
    if (selected?.id === r.id) {
      select(null);
      setAnnouncement("Details closed.");
      return;
    }
    select(r.id);
    const level = levelOf(r);
    const s = riskScore(model, r);
    setAnnouncement(`${riskName(r)}: ${s === null ? "not rated" : `${labels.score.toLowerCase()} ${s}, ${level?.label}`}.`);
  };
  const toggleCell = (c: MatrixCell) => {
    if (filters.cell && cellKey(filters.cell) === cellKey(c)) {
      setFilters({ cell: null }, "Cell filter cleared.");
      return;
    }
    const n = cellCounts[cellKey(c)] ?? 0;
    setFilters({ cell: c }, `Showing ${plural(n, riskWord, risksWord)} rated ${cellText(c)}.`);
  };
  const toggleLevel = (l: SeverityLevel) => {
    if (filters.levelId === l.id) setFilters({ levelId: null }, `Showing every ${labels.severity.toLowerCase()}.`);
    else setFilters({ levelId: l.id }, `Showing ${plural(summary.byLevel[l.id] ?? 0, riskWord, risksWord)} rated ${l.label}.`);
  };

  const onRowClick = (r: Risk) => (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [data-details]")) return;
    toggleRisk(r);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (e.key !== "Escape") return;
    if (["TEXTAREA", "INPUT", "SELECT"].includes(t.tagName)) {
      if (t.tagName === "INPUT" && (t as HTMLInputElement).type === "search" && filters.query) {
        e.preventDefault();
        setFilters({ query: "" }, "Search cleared.");
      }
      return;
    }
    if (selected) {
      e.preventDefault();
      const back = selected.id;
      select(null);
      setAnnouncement("Details closed.");
      // Return focus to the risk whose details were open.
      requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(`[data-risk="${back}"] .ra-risk-btn`)?.focus());
    } else if (filters.cell) {
      e.preventDefault();
      setFilters({ cell: null }, "Cell filter cleared.");
    }
  };

  // ---- Heatmap ----
  const renderHeatmap = () => {
    // Roving focus: one cell is in the tab order (the filtered cell, the selected risk's cell or the top-left one); arrow keys move.
    const focusCell = filters.cell ?? (selected?.impact && selected.likelihood ? { impact: selected.impact, likelihood: selected.likelihood } : { impact: nI, likelihood: 1 });
    const focusKey = cellKey(focusCell);
    const dim = (score: number) => Boolean((filters.levelId && levelFor(levels, score).id !== filters.levelId) || (filters.minScore !== null && score < filters.minScore));
    const items: ReactNode[] = [];
    for (let row = 0; row < nI; row++) {
      const impact = nI - row;
      items.push(
        <div key={`ri${impact}`} className="ra-hm-rowlabel" style={{ gridRow: row + 1, gridColumn: 2 }} title={impactScale[impact - 1].description || undefined} aria-hidden="true">
          {!compact && <span className="ra-hm-label">{impactScale[impact - 1].label}</span>}
          <span className="ra-hm-num">{impact}</span>
        </div>,
      );
      for (let likelihood = 1; likelihood <= nL; likelihood++) {
        const c = { impact, likelihood };
        const score = scoreOf(model.method, impact, likelihood);
        const level = levelFor(levels, score);
        const count = cellCounts[cellKey(c)] ?? 0;
        const on = Boolean(filters.cell && cellKey(filters.cell) === cellKey(c));
        const hasSelected = Boolean(selected && selected.impact === impact && selected.likelihood === likelihood);
        const label = `${cellText(c)}: ${labels.score.toLowerCase()} ${score}, ${level.label}. ${plural(count, riskWord, risksWord)}.`;
        items.push(
          <button
            key={cellKey(c)}
            type="button"
            className={["ra-cell", on && "is-on", hasSelected && "has-selected", dim(score) && "is-dim", count > 0 && "has-risks"].filter(Boolean).join(" ")}
            style={{ gridRow: row + 1, gridColumn: likelihood + 2, ...levelVars(colors[level.id]) }}
            data-cell={cellKey(c)}
            data-level={level.id}
            data-count={count}
            aria-pressed={on}
            aria-label={label}
            title={label}
            tabIndex={cellKey(c) === focusKey ? 0 : -1}
            onClick={() => toggleCell(c)}
          >
            {look.cellContent === "score" && <span className="ra-cell-score">{score}</span>}
            {look.cellContent === "level" && <span className="ra-cell-level">{level.label}</span>}
            {look.showCounts && count > 0 && (
              <span className="ra-cell-count" aria-hidden="true">
                {count}
              </span>
            )}
          </button>,
        );
      }
    }
    for (let likelihood = 1; likelihood <= nL; likelihood++) {
      items.push(
        <div key={`cl${likelihood}`} className="ra-hm-collabel" style={{ gridRow: nI + 1, gridColumn: likelihood + 2 }} title={likelihoodScale[likelihood - 1].description || undefined} aria-hidden="true">
          <span className="ra-hm-num">{likelihood}</span>
          {!compact && <span className="ra-hm-label">{likelihoodScale[likelihood - 1].label}</span>}
        </div>,
      );
    }
    const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
      const t = e.target as HTMLElement;
      const k = t.dataset.cell;
      if (!k) return;
      const [i, l] = k.split(":").map(Number);
      const moves: Record<string, [number, number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      let to: [number, number] | null = null;
      if (moves[e.key]) to = [Math.min(nI, Math.max(1, i + moves[e.key][0])), Math.min(nL, Math.max(1, l + moves[e.key][1]))];
      else if (e.key === "Home") to = [i, 1];
      else if (e.key === "End") to = [i, nL];
      if (!to) return;
      e.preventDefault();
      const next = e.currentTarget.querySelector<HTMLElement>(`[data-cell="${to[0]}:${to[1]}"]`);
      if (next) {
        t.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
      }
    };
    return (
      <section className="ra-heatmap" aria-labelledby={`${uid}-hm`}>
        <h3 className="ra-section-title" id={`${uid}-hm`}>
          {labels.impact} × {labels.likelihood}
        </h3>
        <div
          className="ra-hm"
          role="group"
          aria-label={`Heatmap: ${labels.impact.toLowerCase()} from ${nI} (top) to 1, ${labels.likelihood.toLowerCase()} from 1 to ${nL} (left to right). Select a cell to filter the register; arrow keys move between cells.`}
          style={{ "--ra-rows": nI, "--ra-cols": nL } as CSSProperties}
          onKeyDown={onGridKey}
        >
          <div className="ra-hm-axis ra-hm-axis-y" style={{ gridRow: `1 / span ${nI}`, gridColumn: 1 }} aria-hidden="true">
            <span>{labels.impact}</span>
          </div>
          {items}
          <div className="ra-hm-axis ra-hm-axis-x" style={{ gridRow: nI + 2, gridColumn: `3 / span ${nL}` }} aria-hidden="true">
            {labels.likelihood}
          </div>
        </div>
        {compact && (
          <dl className="ra-hm-key" aria-hidden="true">
            {(["impact", "likelihood"] as const).map((axis) => (
              <div key={axis}>
                <dt>{labels[axis]}</dt>
                <dd>{(axis === "impact" ? impactScale : likelihoodScale).map((s, i) => `${i + 1} ${s.label}`).join(" · ")}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="ra-hm-note">
          {labels.score} = {labels.impact.toLowerCase()} {sign} {labels.likelihood.toLowerCase()}
          {look.showCounts ? `. Numbers in circles: ${risksWord} in the cell` : ""}.
        </p>
      </section>
    );
  };

  // ---- Details of the selected risk ----
  const renderDetails = (r: Risk) => {
    const level = levelOf(r);
    const score = riskScore(model, r);
    return (
      <section className="ra-details" id={detailsId} data-details={r.id} aria-label={`${riskName(r)}: details`} style={levelVars(level ? colors[level.id] : UNRATED_COLORS)}>
        <div className="ra-details-head">
          <div className="ra-details-heading">
            {r.reference && <p className="ra-details-ref">{r.reference}</p>}
            <h3 className="ra-details-title">{r.title || `Untitled ${riskWord}`}</h3>
          </div>
          <button type="button" className="ra-close" data-action="close-details" aria-label="Close details" title="Close details" onClick={() => select(null)}>
            ×
          </button>
        </div>
        {slots.details ? (
          slots.details(r)
        ) : (
          <>
            {r.description && <p className="ra-details-desc">{r.description}</p>}
            <dl className="ra-assess">
              <div>
                <dt>{labels.impact}</dt>
                <dd>{impactText(r.impact)}</dd>
              </div>
              <div>
                <dt>{labels.likelihood}</dt>
                <dd>{likelihoodText(r.likelihood)}</dd>
              </div>
              <div>
                <dt>{labels.score}</dt>
                <dd>
                  <ScoreChip score={score} level={level} colors={colors} />
                  {score !== null && (
                    <span className="ra-formula">
                      {r.impact} {sign} {r.likelihood}
                    </span>
                  )}
                </dd>
              </div>
            </dl>
            {level && (
              <div className="ra-action" data-action-level={level.id}>
                <p className="ra-field-label">{labels.action}</p>
                <p>
                  <strong>{level.label}</strong>
                  {level.action ? `: ${level.action}` : ""}
                </p>
              </div>
            )}
            {(r.owner || r.category) && (
              <dl className="ra-meta">
                {r.owner && (
                  <div>
                    <dt>{labels.owner}</dt>
                    <dd>{r.owner}</dd>
                  </div>
                )}
                {r.category && (
                  <div>
                    <dt>{labels.category}</dt>
                    <dd>{r.category}</dd>
                  </div>
                )}
              </dl>
            )}
            {r.mitigation.length > 0 && (
              <div className="ra-mitigation">
                <p className="ra-field-label">{labels.mitigation}</p>
                <ul>
                  {r.mitigation.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  // ---- Register ----
  const sortButton = (key: SortKey, text: string, firstDir: "asc" | "desc" = "asc") => {
    const on = sort.key === key;
    const next: RiskSort = on ? (sort.dir === firstDir ? { key, dir: firstDir === "asc" ? "desc" : "asc" } : DEFAULT_SORT) : { key, dir: firstDir };
    return (
      <button type="button" className="ra-sort" data-sort={key} onClick={() => setSort(next)} title={on ? "Change the order" : `Order by ${text.toLowerCase()}`}>
        {text}
        <span className="ra-sort-icon" aria-hidden="true">
          {on ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    );
  };
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined);
  const indexOf = (r: Risk) => model.risks.findIndex((x) => x.id === r.id);

  const titleButton = (r: Risk) => (
    <button type="button" className="ra-risk-btn" aria-expanded={selected?.id === r.id} aria-controls={selected?.id === r.id ? detailsId : undefined} onClick={() => toggleRisk(r)}>
      {r.title || `Untitled ${riskWord}`}
    </button>
  );

  const renderTable = () => {
    const catCol = wideRegister && look.showCategory;
    const ownerCol = wideRegister && look.showOwner;
    const cols = 2 + (look.showReference ? 1 : 0) + (catCol ? 1 : 0) + (ownerCol ? 1 : 0) + (look.showRatings ? (wideRegister ? 2 : 1) : 0);
    const meta = (r: Risk) => {
      const parts = [!ownerCol && look.showOwner && r.owner ? [labels.owner, r.owner] : null, !catCol && look.showCategory && r.category ? [labels.category, r.category] : null].filter(Boolean) as string[][];
      if (!parts.length) return null;
      return (
        <span className="ra-meta-line">
          {parts.map(([k, v]) => (
            <span key={k}>
              <span className="ra-vh">{k}: </span>
              {v}
            </span>
          ))}
        </span>
      );
    };
    const ratingCell = (axis: "impact" | "likelihood", r: Risk) => {
      const n = r[axis];
      const scale = axis === "impact" ? impactScale : likelihoodScale;
      return (
        <>
          {n ?? "–"}
          {n && <span className="ra-vh"> ({scale[n - 1].label})</span>}
        </>
      );
    };
    return (
      <div className="ra-scroll" style={maxHeight ? { maxHeight } : undefined} data-sticky-head={maxHeight ? "" : undefined} tabIndex={0} role="region" aria-label={`${labels.risk} register`}>
        <table className="ra-table">
          <caption className="ra-vh">
            {model.title || "Risk register"}: {plural(visible.length, riskWord, risksWord)}
            {active ? ` of ${summary.total}` : ""}. Select a {riskWord} to see its details.
          </caption>
          <thead>
            <tr>
              {look.showReference && (
                <th scope="col" className="ra-col-ref" aria-sort={ariaSort("reference")}>
                  {sortButton("reference", labels.reference)}
                </th>
              )}
              <th scope="col" className="ra-col-title" aria-sort={ariaSort("title")}>
                {sortButton("title", labels.risk)}
              </th>
              {catCol && (
                <th scope="col" className="ra-col-cat">
                  {labels.category}
                </th>
              )}
              {ownerCol && (
                <th scope="col" className="ra-col-owner">
                  {labels.owner}
                </th>
              )}
              {look.showRatings &&
                (wideRegister ? (
                  <>
                    <th scope="col" className="ra-col-num" aria-sort={ariaSort("impact")}>
                      {sortButton("impact", labels.impact, "desc")}
                    </th>
                    <th scope="col" className="ra-col-num" aria-sort={ariaSort("likelihood")}>
                      {sortButton("likelihood", labels.likelihood, "desc")}
                    </th>
                  </>
                ) : (
                  <th scope="col" className="ra-col-num ra-col-rating">
                    {labels.impact} × {labels.likelihood}
                  </th>
                ))}
              <th scope="col" className="ra-col-score" aria-sort={ariaSort("score")}>
                {sortButton("score", labels.score, "desc")}
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const isSel = selected?.id === r.id;
              return [
                <tr key={r.id} className={["ra-row", isSel && "is-selected"].filter(Boolean).join(" ")} data-risk={r.id} onClick={onRowClick(r)}>
                  {look.showReference && <td className="ra-ref">{r.reference}</td>}
                  <th scope="row" className="ra-title-cell">
                    <div className="ra-title-inner">
                      <div className="ra-title-text">
                        {titleButton(r)}
                        {look.showDescriptions && r.description && <span className="ra-desc">{r.description}</span>}
                        {meta(r)}
                      </div>
                      {slots.riskToolbar?.(r, indexOf(r), model.risks.length)}
                    </div>
                  </th>
                  {catCol && <td className="ra-cat">{r.category}</td>}
                  {ownerCol && <td className="ra-owner">{r.owner}</td>}
                  {look.showRatings &&
                    (wideRegister ? (
                      <>
                        <td className="ra-num" data-rating="impact" title={r.impact ? impactScale[r.impact - 1].label : "Not rated"}>
                          {ratingCell("impact", r)}
                        </td>
                        <td className="ra-num" data-rating="likelihood" title={r.likelihood ? likelihoodScale[r.likelihood - 1].label : "Not rated"}>
                          {ratingCell("likelihood", r)}
                        </td>
                      </>
                    ) : (
                      <td className="ra-num" data-rating="both" title={`${impactText(r.impact)} × ${likelihoodText(r.likelihood)}`}>
                        {ratingCell("impact", r)}
                        <span aria-hidden="true"> × </span>
                        <span className="ra-vh"> by </span>
                        {ratingCell("likelihood", r)}
                      </td>
                    ))}
                  <td className="ra-score-cell">
                    <ScoreChip score={riskScore(model, r)} level={levelOf(r)} colors={colors} />
                  </td>
                </tr>,
                isSel && !split ? (
                  <tr key={`${r.id}-details`} className="ra-detail-row">
                    <td colSpan={cols}>{renderDetails(r)}</td>
                  </tr>
                ) : null,
              ];
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderCards = () => (
    <ul className="ra-cards" aria-label={`${labels.risk} register`}>
      {visible.map((r) => {
        const isSel = selected?.id === r.id;
        return (
          <li key={r.id} className={["ra-card", isSel && "is-selected"].filter(Boolean).join(" ")} data-risk={r.id} onClick={onRowClick(r)}>
            <div className="ra-card-top">
              {look.showReference && r.reference && <span className="ra-ref">{r.reference}</span>}
              <ScoreChip score={riskScore(model, r)} level={levelOf(r)} colors={colors} />
              {slots.riskToolbar?.(r, indexOf(r), model.risks.length)}
            </div>
            <p className="ra-card-title">{titleButton(r)}</p>
            {look.showDescriptions && r.description && <p className="ra-desc">{r.description}</p>}
            {((look.showOwner && r.owner) || (look.showCategory && r.category)) && (
              <p className="ra-card-meta">
                {look.showOwner && r.owner && (
                  <span>
                    <span className="ra-vh">{labels.owner}: </span>
                    {r.owner}
                  </span>
                )}
                {look.showCategory && r.category && (
                  <span>
                    <span className="ra-vh">{labels.category}: </span>
                    {r.category}
                  </span>
                )}
              </p>
            )}
            {look.showRatings && (
              <p className="ra-card-ratings">
                <span>
                  {labels.impact} <strong>{impactText(r.impact)}</strong>
                </span>
                <span>
                  {labels.likelihood} <strong>{likelihoodText(r.likelihood)}</strong>
                </span>
              </p>
            )}
            {isSel && !split && renderDetails(r)}
          </li>
        );
      })}
    </ul>
  );

  // ---- Severity levels (overview) ----
  const renderLevels = () => (
    <section className="ra-levels" aria-labelledby={`${uid}-lv`}>
      <h3 className="ra-section-title" id={`${uid}-lv`}>
        {labels.severity} and {labels.action.toLowerCase()}
      </h3>
      <ul className="ra-level-list">
        {[...levels].reverse().map((l) => {
          const r = ranges.find((x) => x.id === l.id)!;
          return (
            <li key={l.id} data-level={l.id} className={r.reachable ? undefined : "is-unreachable"} style={levelVars(colors[l.id])}>
              <span className="ra-swatch" aria-hidden="true" />
              <div className="ra-level-text">
                <p className="ra-level-head">
                  <strong>{l.label || "Untitled"}</strong>
                  <span className="ra-level-range">
                    {r.reachable ? (r.from === r.to ? `${labels.score} ${r.from}` : `${labels.score} ${r.from}–${r.to}`) : "Not reachable with these scales"}
                  </span>
                  <span className="ra-level-count">{plural(summary.byLevel[l.id] ?? 0, riskWord, risksWord)}</span>
                </p>
                {l.action && <p className="ra-level-action">{l.action}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const style = {
    ...riskThemeToCssVars(theme),
    "--ra-scale": String(look.typography.scale),
    "--ra-title-weight": String(look.typography.titleWeight),
    "--ra-pad": DENSITY[look.density],
    "--ra-side-w": `${sideEm}em`,
  } as CSSProperties;

  const side = look.showHeatmap || (split && selected) || look.showLevels;

  return (
    <section
      ref={rootRef}
      className={["ra", editable && "is-editable", className].filter(Boolean).join(" ")}
      style={style}
      data-component="risk-assessment-matrix"
      data-layout={split ? "split" : "stacked"}
      data-view={cards ? "cards" : "table"}
      data-compact={compact ? "" : undefined}
      data-register={wideRegister ? "wide" : "narrow"}
      data-density={look.density}
      aria-label={model.title || "Risk assessment matrix"}
      onKeyDown={onKeyDown}
    >
      <header className="ra-head">
        {(editable || model.kicker) && <Text field={{ kind: "kicker" }} value={model.kicker} className={`ra-kicker${model.kicker ? "" : " is-empty"}`} as="p" placeholder="Kicker" />}
        <Text field={{ kind: "title" }} value={model.title} className="ra-title" as="h2" placeholder="Title" />
        <Text field={{ kind: "subtitle" }} value={model.subtitle} className={`ra-subtitle${model.subtitle ? "" : " is-empty"}`} as="p" placeholder="Add an introduction…" multiline />
      </header>

      {look.showSummary && (
        <section className="ra-summary" aria-label="Summary">
          <p className="ra-total">
            <strong>{summary.total}</strong> {summary.total === 1 ? riskWord : risksWord}
            {summary.unrated > 0 && <span className="ra-unrated"> · {summary.unrated} not rated</span>}
          </p>
          {summary.rated > 0 && (
            <div className="ra-dist" aria-hidden="true">
              {levels.map((l) =>
                summary.byLevel[l.id] ? <span key={l.id} data-level={l.id} style={{ flexGrow: summary.byLevel[l.id], ...levelVars(colors[l.id]) }} title={`${l.label}: ${summary.byLevel[l.id]}`} /> : null,
              )}
            </div>
          )}
          <div className="ra-level-chips" role="group" aria-label={`Filter by ${labels.severity.toLowerCase()}`}>
            {[...levels].reverse().map((l) => (
              <button key={l.id} type="button" className="ra-level-chip" data-level={l.id} aria-pressed={filters.levelId === l.id} style={levelVars(colors[l.id])} onClick={() => toggleLevel(l)}>
                <span className="ra-swatch" aria-hidden="true" />
                {l.label || "Untitled"}
                <strong>{summary.byLevel[l.id] ?? 0}</strong>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="ra-body">
        {side && (
          <div className="ra-side">
            {look.showHeatmap && renderHeatmap()}
            {split && look.showRegister && (selected ? renderDetails(selected) : <p className="ra-details-hint">Select a {riskWord} in the register to see its assessment, owner and mitigation.</p>)}
            {look.showLevels && renderLevels()}
          </div>
        )}

        {look.showRegister && (
          <div className="ra-main">
            <h3 className="ra-section-title ra-register-title">{labels.risk} register</h3>
            {look.showFilters && (
              <div className="ra-filters">
                <label className="ra-field ra-search">
                  <span className="ra-field-label">Search</span>
                  <input className="ra-input" type="search" placeholder={`Search ${risksWord}…`} value={filters.query} onChange={(e) => setFilters({ query: e.target.value })} />
                </label>
                {categories.length > 0 && (
                  <label className="ra-field">
                    <span className="ra-field-label">{labels.category}</span>
                    <select className="ra-select" data-filter="category" value={filters.category ?? ""} onChange={(e) => setFilters({ category: e.target.value || null }, e.target.value ? `Showing ${labels.category.toLowerCase()} ${e.target.value}.` : `Showing every ${labels.category.toLowerCase()}.`)}>
                      <option value="">All</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {owners.length > 0 && (
                  <label className="ra-field">
                    <span className="ra-field-label">{labels.owner}</span>
                    <select className="ra-select" data-filter="owner" value={filters.owner ?? ""} onChange={(e) => setFilters({ owner: e.target.value || null }, e.target.value ? `Showing ${risksWord} owned by ${e.target.value}.` : `Showing every ${labels.owner.toLowerCase()}.`)}>
                      <option value="">All</option>
                      {owners.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="ra-field">
                  <span className="ra-field-label">{labels.severity}</span>
                  <select className="ra-select" data-filter="level" value={filters.levelId ?? ""} onChange={(e) => setFilters({ levelId: e.target.value || null })}>
                    <option value="">All</option>
                    {[...levels].reverse().map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label || "Untitled"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ra-field">
                  <span className="ra-field-label">Minimum {labels.score.toLowerCase()}</span>
                  <select className="ra-select" data-filter="min-score" value={filters.minScore ?? ""} onChange={(e) => setFilters({ minScore: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Any</option>
                    {scores.slice(1).map((s) => (
                      <option key={s} value={s}>
                        {s} or more
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {(active || summary.total > 0) && (
              <div className="ra-status" aria-live="polite">
                <p>
                  {active ? (
                    <>
                      Showing <strong>{visible.length}</strong> of {plural(summary.total, riskWord, risksWord)}
                    </>
                  ) : (
                    <>{plural(summary.total, riskWord, risksWord)}</>
                  )}
                  {filters.cell && <span className="ra-cell-tag"> in {cellText(filters.cell)}</span>}
                </p>
                {active && (
                  <button type="button" className="ra-clear" data-action="clear-filters" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
            )}
            {visible.length === 0 ? (
              <div className="ra-none" role="status">
                <p>{summary.total === 0 ? `No ${risksWord} yet.` : `No ${risksWord} match the filters.`}</p>
                {active && (
                  <button type="button" className="ra-clear" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
            ) : cards ? (
              renderCards()
            ) : (
              renderTable()
            )}
            {slots.addRisk?.()}
          </div>
        )}
      </div>

      <p className="ra-vh" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
