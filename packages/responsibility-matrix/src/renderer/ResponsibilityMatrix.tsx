import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { generatePalette } from "@agile-infographics/core";
import {
  activityReference,
  checkMatrix,
  countActivities,
  DEFAULT_MATRIX_LIMITS,
  EMPTY_FILTERS,
  filterMatrix,
  hasActiveFilters,
  normalizeResponsibilityMatrix,
  resolveAppearance,
  resolveFilters,
  roleBreakdown,
  roleGroups,
  shareMatrix,
  summarizeMatrix,
} from "./model";
import { codeColors, matrixThemeToCssVars, paletteToMatrixTheme } from "./theme";
import type {
  Activity,
  MatrixFilters,
  ResponsibilityCode,
  ResponsibilityMatrixAppearance,
  ResponsibilityMatrixData,
  ResponsibilityMatrixInput,
  ResponsibilityMatrixLimits,
  ResponsibilityMatrixSlots,
  ResponsibilityMatrixTheme,
  Role,
  Section,
  TextSlotProps,
} from "./types";
import "./responsibility-matrix.css";

export interface ResponsibilityMatrixProps {
  /** The content. Client data is validated and completed with `normalizeResponsibilityMatrix()`. */
  data: ResponsibilityMatrixInput | ResponsibilityMatrixData;
  /** Look and options; anything left out uses `DEFAULT_MATRIX_APPEARANCE`. */
  appearance?: Partial<ResponsibilityMatrixAppearance>;
  /** Final colour overrides on top of the generated theme. */
  theme?: Partial<ResponsibilityMatrixTheme>;
  limits?: ResponsibilityMatrixLimits;
  /** Controlled filters; omit to let the component manage them. */
  filters?: Partial<MatrixFilters>;
  onFiltersChange?: (filters: MatrixFilters) => void;
  /**
   * Maximum height of the table (any CSS length, for example "70vh"). The
   * table then scrolls inside this height and its column headers stay visible.
   * Omitted: the table takes its full height (best for reports and printing).
   */
  maxHeight?: string;
  /** Render slots (editing). Without them the infographic is read-only. */
  slots?: ResponsibilityMatrixSlots;
  className?: string;
}

const DENSITY = { compact: "0.32em", comfortable: "0.5em", spacious: "0.72em" } as const;
const CHIP_RADIUS = { pill: "999px", rounded: "0.4em", square: "0.12em" } as const;
/** Below this container width (em) the card view replaces the table (unless `narrowView` is "table"). */
const NARROW_EM = 40;
/** Below this width (em) the filters stack. */
const COMPACT_EM = 34;
/** Column widths (em). */
const REF_W = 4.6;
const ACT_MIN = 15;
const ROLE_W = { full: 7.4, short: 5.6 } as const;

function DefaultText({ value, className, as: Tag }: TextSlotProps) {
  if (!value.trim()) return null;
  return <Tag className={className}>{value}</Tag>;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One responsibility code: the code itself is shown; its full name is the accessible text. */
function Chip({ code, colors, decorative = false }: { code: ResponsibilityCode; colors: { bg: string; fg: string; border: string }; decorative?: boolean }) {
  return (
    <span
      className="rm-chip"
      data-code={code.id}
      title={code.description ? `${code.label}: ${code.description}` : code.label}
      aria-hidden={decorative || undefined}
      style={{ "--chip-bg": colors.bg, "--chip-fg": colors.fg, "--chip-border": colors.border } as CSSProperties}
    >
      <span aria-hidden="true">{code.id}</span>
      {!decorative && <span className="rm-vh">{code.label}</span>}
    </span>
  );
}

interface MatrixRowProps {
  activity: Activity;
  section: Section;
  /** Position in the full (unfiltered) section, and its size: for the move controls. */
  index: number;
  sectionSize: number;
  total: number;
  roles: Role[];
  codes: ResponsibilityCode[];
  colors: Record<string, { bg: string; fg: string; border: string }>;
  showRef: boolean;
  showDescriptions: boolean;
  highlightId: string | null;
  picked: boolean;
  slots: ResponsibilityMatrixSlots;
  Text: (props: TextSlotProps) => ReactNode;
}

/**
 * One activity row. Memoised: it re-renders only when its own data or a
 * setting that affects it changes (slot functions are recreated by every
 * editor render, so they are not compared), which keeps large matrices fast.
 */
const MatrixRow = memo(
  function MatrixRow({ activity: a, section: s, index, roles, codes, colors, showRef, showDescriptions, highlightId, picked, slots, Text }: MatrixRowProps) {
    const ref = activityReference(a, s);
    const pick = (e: MouseEvent) => {
      if (!slots.onPick || (e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
      slots.onPick({ kind: "activity", id: a.id });
    };
    return (
      <tr
        className={["rm-row", highlightId && !a.assignments[highlightId] && "is-dim", picked && "is-picked"].filter(Boolean).join(" ")}
        data-activity={a.id}
        onClick={pick}
        onFocus={slots.onPick ? () => slots.onPick?.({ kind: "activity", id: a.id }) : undefined}
      >
        {showRef && (
          <td className="rm-ref">
            {ref}
          </td>
        )}
        <th scope="row" className="rm-act">
          <div className="rm-act-inner">
            <div className="rm-act-text">
              <Text field={{ kind: "activityName", id: a.id }} value={a.name} className="rm-act-name" as="span" placeholder="Activity" />
              {showDescriptions && (
                <Text field={{ kind: "activityDescription", id: a.id }} value={a.description} className={`rm-act-desc${a.description.trim() ? "" : " is-empty"}`} as="span" placeholder="Add a description…" multiline />
              )}
            </div>
            {slots.activityToolbar?.(a, s, index)}
          </div>
        </th>
        {roles.map((r) => {
          const value = a.assignments[r.id] ?? "";
          const code = value ? codes.find((c) => c.id === value) : undefined;
          const chip = code ? <Chip code={code} colors={colors[code.id]} /> : null;
          return (
            <td key={r.id} className={["rm-cell", highlightId === r.id && "is-on"].filter(Boolean).join(" ")} data-role={r.id} data-code={value || undefined}>
              {slots.cell ? slots.cell({ activity: a, section: s, role: r, value, chip }) : chip}
            </td>
          );
        })}
      </tr>
    );
  },
  (a, b) =>
    a.activity === b.activity &&
    a.section.id === b.section.id &&
    a.section.reference === b.section.reference &&
    a.index === b.index &&
    a.sectionSize === b.sectionSize &&
    a.total === b.total &&
    a.roles === b.roles &&
    a.codes === b.codes &&
    a.colors === b.colors &&
    a.showRef === b.showRef &&
    a.showDescriptions === b.showDescriptions &&
    a.highlightId === b.highlightId &&
    a.picked === b.picked &&
    a.Text === b.Text &&
    Boolean(a.slots.cell) === Boolean(b.slots.cell),
);

/**
 * Responsibility Matrix (RACI): activities grouped by section (usually a
 * process) down the side, roles across the top, and in each cell the code of
 * what that role does for that activity. Highlight a role to see its part in
 * every activity, narrow the matrix to one section or a search, and check the
 * assignments (one accountable role per activity…). On narrow screens each
 * activity becomes a card listing only the roles involved.
 */
export function ResponsibilityMatrix({
  data,
  appearance: appearanceInput,
  theme: themeInput,
  limits = DEFAULT_MATRIX_LIMITS,
  filters: filtersInput,
  onFiltersChange,
  maxHeight,
  slots = {},
  className = "",
}: ResponsibilityMatrixProps) {
  const Text = slots.Text ?? DefaultText;
  const editable = Boolean(slots.Text);
  // Unchanged rows keep their objects between renders, so memoised rows skip re-rendering.
  const prevModel = useRef<ResponsibilityMatrixData | null>(null);
  const { data: model, issues } = useMemo(() => {
    const result = normalizeResponsibilityMatrix(data, limits);
    if (result.data) result.data = shareMatrix(prevModel.current, result.data);
    return result;
  }, [data, limits]);
  prevModel.current = model;
  const look = useMemo(() => resolveAppearance(appearanceInput), [appearanceInput]);
  const theme = useMemo(
    () => ({ ...paletteToMatrixTheme(generatePalette(look.base), { secondary: look.secondary, scheme: look.scheme, overrides: look.overrides }), ...themeInput }),
    [look, themeInput],
  );

  // ---- Filters (controlled or own) ----
  const [ownFilters, setOwnFilters] = useState<MatrixFilters>(EMPTY_FILTERS);
  const filters = model ? resolveFilters(model, filtersInput ?? ownFilters) : EMPTY_FILTERS;
  const [announcement, setAnnouncement] = useState("");
  const setFilters = useCallback(
    (patch: Partial<MatrixFilters>, message?: string) => {
      const next = { ...filters, ...patch };
      if (!next.roleId) next.onlyRole = false;
      if (filtersInput === undefined) setOwnFilters(next);
      onFiltersChange?.(next);
      if (message !== undefined) setAnnouncement(message);
    },
    [filters, filtersInput, onFiltersChange],
  );

  // ---- Width: the card view replaces the table in narrow containers ----
  const rootRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState<{ em: number; px: number }>({ em: 80, px: 0 });
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const em = parseFloat(cs.fontSize) || 16;
      const px = Math.round(el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
      setSize((s) => (s.px === px && Math.abs(s.em - el.clientWidth / em) < 0.01 ? s : { em: el.clientWidth / em, px }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [look.typography.scale]);
  const narrow = size.em < NARROW_EM;

  const summary = useMemo(() => (model ? summarizeMatrix(model) : null), [model]);
  const modelCodes = model?.codes;
  const colors = useMemo(() => codeColors(modelCodes ?? [], theme), [modelCodes, theme]);
  const checks = useMemo(() => (model && look.showChecks ? checkMatrix(model) : []), [model, look.showChecks]);

  if (!model || !summary) {
    const first = issues.find((i) => i.level === "error");
    return (
      <section className={`rm rm-invalid ${className}`.trim()} role="alert">
        <p>This responsibility matrix cannot be shown: {first ? `${first.path ? `${first.path}: ` : ""}${first.message}` : "invalid data"}.</p>
      </section>
    );
  }

  const { roles, codes } = model;
  const codeById = new Map(codes.map((c) => [c.id, c]));
  const view: "table" | "cards" = !editable && narrow && look.narrowView === "cards" ? "cards" : "table";
  const visible = filterMatrix(model, filters);
  const visibleCount = countActivities({ sections: visible });
  const total = summary.activities;
  const highlighted = filters.roleId ? roles.find((r) => r.id === filters.roleId) ?? null : null;
  const active = hasActiveFilters(filters);
  const groups = roleGroups(roles);
  const showRef = look.showReference;
  const lead = showRef ? 2 : 1;
  const roleName = (r: Role) => (look.roleHeader === "short" && r.shortName ? r.shortName : r.name) || "Untitled role";
  const sectionTitle = (s: Section) => `${s.reference ? `${s.reference} ` : ""}${s.name || "Untitled section"}`;

  const chipFor = (codeId: string | undefined) => {
    const code = codeId ? codeById.get(codeId) : undefined;
    return code ? <Chip code={code} colors={colors[code.id]} /> : null;
  };

  const highlightRole = (r: Role | null) => {
    if (!r || filters.roleId === r.id) {
      setFilters({ roleId: null }, "Showing all roles.");
      return;
    }
    const n = summary.roleActivities[r.id] ?? 0;
    setFilters({ roleId: r.id }, `Highlighting ${r.name}: takes part in ${n} of ${plural(total, "activity", "activities")}.`);
  };
  const clearFilters = () => setFilters(EMPTY_FILTERS, "Filters cleared. Showing every activity.");

  // In the editor a row or header is picked by clicking anywhere on it (its text is editable, so it can't be a button).
  const pick = (target: { kind: "role" | "section" | "activity"; id: string }) => (e: MouseEvent) => {
    if (!slots.onPick) return;
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    slots.onPick(target);
  };

  // Keyboard: arrows move between the role buttons; Esc clears the role highlight.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (["TEXTAREA", "INPUT", "SELECT"].includes(target.tagName)) {
      if (e.key === "Escape" && target.tagName === "INPUT" && (target as HTMLInputElement).type === "search" && filters.query) {
        e.preventDefault();
        setFilters({ query: "" }, "Search cleared.");
      }
      return;
    }
    if (e.key === "Escape" && filters.roleId) {
      e.preventDefault();
      highlightRole(null);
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

  const roleW = ROLE_W[look.roleHeader];
  const style = {
    ...matrixThemeToCssVars(theme),
    "--rm-scale": String(look.typography.scale),
    "--rm-title-weight": String(look.typography.titleWeight),
    "--rm-pad": DENSITY[look.density],
    "--rm-chip-radius": CHIP_RADIUS[look.chipShape],
    "--rm-ref-w": `${REF_W}em`,
    "--rm-role-w": `${roleW}em`,
    ...(size.px > 0 ? { "--rm-view-w": `${size.px}px` } : {}),
  } as CSSProperties;

  const dimmed = (a: Activity) => Boolean(highlighted && !a.assignments[highlighted.id]);
  const breakdown = highlighted ? roleBreakdown(model, highlighted.id) : {};

  // ---- Table ----
  const renderTable = () => (
    <div
      className="rm-scroll"
      style={maxHeight ? { maxHeight } : undefined}
      data-sticky-head={maxHeight ? "" : undefined}
      tabIndex={0}
      role="region"
      aria-label={`${model.title || "Responsibility matrix"}: ${plural(roles.length, "role")} across, scrolls sideways when wider than the screen`}
    >
      <table className={showRef ? "rm-table" : "rm-table no-ref"} style={{ minWidth: `${(showRef ? REF_W : 0) + ACT_MIN + roles.length * roleW}em` }}>
        <caption className="rm-vh">
          {model.title || "Responsibility matrix"}: {plural(visibleCount, "activity", "activities")} in rows, grouped by {model.sectionLabel.toLowerCase()}; {plural(roles.length, "role")} in columns.
        </caption>
        <colgroup>
          {showRef && <col className="rm-col-ref" />}
          <col className="rm-col-act" />
          {roles.map((r) => (
            <col key={r.id} className="rm-col-role" />
          ))}
        </colgroup>
        <thead>
          {groups && (
            <tr className="rm-group-row">
              <td className="rm-lead-blank" colSpan={lead} />
              {groups.map((g) => (
                <th key={g.start} scope="colgroup" colSpan={g.span} className={g.group ? "rm-group" : "rm-group is-blank"}>
                  {g.group}
                </th>
              ))}
            </tr>
          )}
          <tr className="rm-head-row">
            {showRef && (
              <th scope="col" className="rm-ref-h">
                <Text field={{ kind: "referenceLabel" }} value={model.referenceLabel} className="rm-colhead" as="span" placeholder="Ref." />
              </th>
            )}
            <th scope="col" className="rm-act-h">
              <Text field={{ kind: "activityLabel" }} value={model.activityLabel} className="rm-colhead" as="span" placeholder="Activity" />
            </th>
            {roles.map((r, i) => {
              const on = filters.roleId === r.id;
              return (
                <th
                  key={r.id}
                  scope="col"
                  className={["rm-role-h", on && "is-on", slots.pickedId === r.id && "is-picked"].filter(Boolean).join(" ")}
                  data-role={r.id}
                  title={r.description ? `${r.name}: ${r.description}` : r.name}
                  onClick={pick({ kind: "role", id: r.id })}
                >
                  {slots.roleToolbar?.(r, i, roles.length)}
                  {editable ? (
                    <Text field={{ kind: "roleName", id: r.id }} value={r.name} className="rm-role-name" as="span" placeholder="Role" />
                  ) : (
                    <button type="button" className="rm-role-btn" aria-pressed={on} onClick={() => highlightRole(r)}>
                      {roleName(r)}
                      {look.roleHeader === "short" && r.shortName && <span className="rm-vh"> ({r.name})</span>}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        {visible.map((s) => {
          const sectionIndex = model.sections.findIndex((x) => x.id === s.id);
          return (
            <tbody key={s.id} data-section={s.id}>
              <tr className={["rm-sec-row", slots.pickedId === s.id && "is-picked"].filter(Boolean).join(" ")} onClick={pick({ kind: "section", id: s.id })}>
                <th scope="colgroup" colSpan={lead + roles.length} className="rm-sec">
                  <div className="rm-sec-inner">
                    {editable ? (
                      <>
                        <Text field={{ kind: "sectionReference", id: s.id }} value={s.reference} className="rm-sec-ref" as="span" placeholder="Ref." />
                        <Text field={{ kind: "sectionName", id: s.id }} value={s.name} className="rm-sec-name" as="span" placeholder="Section name" />
                      </>
                    ) : (
                      <span className="rm-sec-title">
                        {s.reference && <span className="rm-sec-ref">{s.reference}</span>}
                        <span className="rm-sec-name">{s.name || "Untitled section"}</span>
                      </span>
                    )}
                    {!editable && look.showDescriptions && s.description && <span className="rm-sec-desc">{s.description}</span>}
                    <span className="rm-sec-count" aria-hidden="true">
                      {s.activities.length === model.sections[sectionIndex].activities.length ? plural(s.activities.length, "activity", "activities") : `${s.activities.length} of ${model.sections[sectionIndex].activities.length}`}
                    </span>
                    {slots.sectionToolbar?.(s, sectionIndex, model.sections.length)}
                  </div>
                </th>
              </tr>
              {s.activities.map((a) => {
                const full = model.sections[sectionIndex].activities;
                return (
                  <MatrixRow
                    key={a.id}
                    activity={a}
                    section={s}
                    index={full.findIndex((x) => x.id === a.id)}
                    sectionSize={full.length}
                    total={total}
                    roles={roles}
                    codes={codes}
                    colors={colors}
                    showRef={showRef}
                    showDescriptions={look.showDescriptions}
                    highlightId={filters.roleId}
                    picked={slots.pickedId === a.id}
                    slots={slots}
                    Text={Text}
                  />
                );
              })}
              {s.activities.length === 0 && !slots.addActivity && (
                <tr className="rm-empty-row">
                  <td colSpan={lead + roles.length} className="rm-empty">
                    No activities yet
                  </td>
                </tr>
              )}
              {slots.addActivity && model.sections[sectionIndex].activities.length < limits.maxActivitiesPerSection && (
                <tr className="rm-add-row">
                  <td colSpan={lead + roles.length} className="rm-add">
                    {slots.addActivity(s)}
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );

  // ---- Cards (narrow screens) ----
  const renderCards = () => (
    <div className="rm-cards">
      {visible.map((s) => (
        <section key={s.id} className="rm-card-sec" data-section={s.id} aria-label={sectionTitle(s)}>
          <h3 className="rm-card-sec-title">
            {s.reference && <span className="rm-sec-ref">{s.reference}</span>}
            <span>{s.name || "Untitled section"}</span>
          </h3>
          {s.activities.length === 0 ? (
            <p className="rm-empty">No activities yet</p>
          ) : (
            <ul className="rm-card-list">
              {s.activities.map((a) => {
                const ref = activityReference(a, s);
                const involved = roles.filter((r) => a.assignments[r.id]);
                return (
                  <li key={a.id} className={["rm-card", dimmed(a) && "is-dim"].filter(Boolean).join(" ")} data-activity={a.id}>
                    <p className="rm-card-name">
                      {showRef && ref && <span className="rm-card-ref">{ref}</span>}
                      {a.name || "Untitled activity"}
                    </p>
                    {look.showDescriptions && a.description && <p className="rm-act-desc">{a.description}</p>}
                    {involved.length ? (
                      <ul className="rm-card-roles" aria-label="Roles">
                        {involved.map((r) => (
                          <li key={r.id} className={filters.roleId === r.id ? "is-on" : undefined} data-role={r.id}>
                            {chipFor(a.assignments[r.id])}
                            <span className="rm-card-role">{r.name || "Untitled role"}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="rm-card-none">No roles assigned</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );

  return (
    <section
      ref={rootRef}
      className={["rm", editable && "is-editable", highlighted && "has-role", className].filter(Boolean).join(" ")}
      style={style}
      data-component="responsibility-matrix"
      data-view={view}
      data-compact={size.em < COMPACT_EM ? "" : undefined}
      data-scheme={look.scheme}
      data-density={look.density}
      data-grid={look.gridLines}
      data-chip={look.chipShape}
      aria-label={model.title || "Responsibility matrix"}
      onKeyDown={onKeyDown}
    >
      <header className="rm-head">
        {(editable || model.kicker) && <Text field={{ kind: "kicker" }} value={model.kicker} className={`rm-kicker${model.kicker ? "" : " is-empty"}`} as="p" placeholder="Kicker" />}
        <Text field={{ kind: "title" }} value={model.title} className="rm-title" as="h2" placeholder="Title" />
        <span className="rm-rule" aria-hidden="true" />
        <Text field={{ kind: "subtitle" }} value={model.subtitle} className={`rm-subtitle${model.subtitle ? "" : " is-empty"}`} as="p" placeholder="Add an introduction…" multiline />
      </header>

      {look.showLegend && (
        <ul className="rm-legend" aria-label="Legend">
          {codes.map((c) => (
            <li key={c.id} title={c.description || undefined}>
              <Chip code={c} colors={colors[c.id]} decorative />
              <span className="rm-legend-label">
                <span className="rm-vh">{c.id}: </span>
                {c.label}
              </span>
            </li>
          ))}
        </ul>
      )}

      {look.showFilters && (
        <div className="rm-filters">
          <div className="rm-role-chips" role="group" aria-label="Highlight a role">
            <button type="button" className="rm-role-chip" data-nav="role" aria-pressed={!filters.roleId} onClick={() => highlightRole(null)}>
              All roles
            </button>
            {roles.map((r) => (
              <button key={r.id} type="button" className="rm-role-chip" data-nav="role" data-role={r.id} aria-pressed={filters.roleId === r.id} title={r.name} onClick={() => highlightRole(r)}>
                {r.shortName || r.name || "Untitled role"}
                {r.shortName && r.shortName !== r.name && <span className="rm-vh"> ({r.name})</span>}
              </button>
            ))}
          </div>
          <div className="rm-filter-row">
            <label className="rm-field">
              <span className="rm-field-label">{model.sectionLabel}</span>
              <select
                className="rm-select"
                value={filters.sectionId ?? ""}
                onChange={(e) => {
                  const s = model.sections.find((x) => x.id === e.target.value);
                  setFilters({ sectionId: s?.id ?? null }, s ? `Showing ${sectionTitle(s)}.` : `Showing all ${model.sectionsLabel.toLowerCase()}.`);
                }}
              >
                <option value="">
                  All {model.sectionsLabel.toLowerCase()} ({model.sections.length})
                </option>
                {model.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {sectionTitle(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="rm-field rm-search">
              <span className="rm-field-label">Search</span>
              <input
                className="rm-input"
                type="search"
                placeholder="Search activities…"
                value={filters.query}
                onChange={(e) => setFilters({ query: e.target.value })}
              />
            </label>
            {highlighted && (
              <label className="rm-only">
                <input type="checkbox" checked={filters.onlyRole} onChange={(e) => setFilters({ onlyRole: e.target.checked }, e.target.checked ? `Showing only activities with ${highlighted.name}.` : "Showing every activity.")} />
                Only activities with {highlighted.shortName || highlighted.name}
              </label>
            )}
            {active && (
              <button type="button" className="rm-clear" data-action="clear-filters" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {(look.showSummary || active) && (
        <div className="rm-summary" aria-live="polite">
          {look.showSummary && (
            <p className="rm-stats">
              <span>
                <strong>{summary.sections}</strong> {summary.sections === 1 ? model.sectionLabel.toLowerCase() : model.sectionsLabel.toLowerCase()}
              </span>
              <span>
                <strong>{total}</strong> {total === 1 ? "activity" : "activities"}
              </span>
              <span>
                <strong>{roles.length}</strong> {roles.length === 1 ? "role" : "roles"}
              </span>
              {active && (
                <span className="rm-stats-shown">
                  Showing <strong>{visibleCount}</strong> of {total}
                </span>
              )}
            </p>
          )}
          {!look.showSummary && active && <p className="rm-stats">Showing {visibleCount} of {plural(total, "activity", "activities")}</p>}
          {highlighted && (
            <p className="rm-role-note" data-role-note={highlighted.id}>
              <strong>{highlighted.name || "Untitled role"}</strong> takes part in {summary.roleActivities[highlighted.id] ?? 0} of {plural(total, "activity", "activities")}
              {Object.keys(breakdown).length > 0 && (
                <>
                  {": "}
                  {codes
                    .filter((c) => breakdown[c.id])
                    .map((c) => `${breakdown[c.id]} ${c.label}`)
                    .join(", ")}
                </>
              )}
              .
            </p>
          )}
        </div>
      )}

      {look.showChecks && (
        <div className={`rm-checks ${checks.length ? "has-issues" : "is-ok"}`} data-checks={checks.length}>
          {checks.length === 0 ? (
            <p>✓ Every activity has exactly one accountable role and at least one responsible role, and every role has a part.</p>
          ) : (
            <details>
              <summary>
                ⚠ {plural(checks.length, "assignment check")} to review
              </summary>
              <ul>
                {checks.map((c) => (
                  <li key={`${c.kind}-${c.id}`} data-check={c.kind}>
                    {c.message}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {visible.length === 0 && active ? (
        <div className="rm-none" role="status">
          <p>No activities match the filters.</p>
          <button type="button" className="rm-clear" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      ) : view === "cards" ? (
        renderCards()
      ) : (
        renderTable()
      )}

      <p className="rm-vh" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
