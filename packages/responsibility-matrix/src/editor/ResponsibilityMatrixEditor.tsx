import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { EditableText, generatePalette, readableOn } from "@agile-infographics/core";
import {
  codeColors,
  countActivities,
  DEFAULT_MATRIX_LIMITS,
  EMPTY_FILTERS,
  findActivity,
  paletteToMatrixTheme,
  resolveFilters,
  ResponsibilityMatrix,
  summarizeMatrix,
  type FieldRef,
  type MatrixFilters,
  type ResponsibilityMatrixAppearance,
  type ResponsibilityMatrixData,
  type ResponsibilityMatrixInput,
  type ResponsibilityMatrixLimits,
  type ResponsibilityMatrixSlots,
  type TextSlotProps,
} from "../renderer";
import { CodeMenu } from "./CodeMenu";
import { ActivityInspector, MatrixAppearancePanel, MatrixCodesPanel, MatrixDataPanel, RoleInspector, SectionInspector } from "./panels";
import { useMatrixAppearance, useResponsibilityMatrix } from "./useResponsibilityMatrix";
import "./responsibility-matrix-editor.css";

export interface ResponsibilityMatrixEditorProps {
  /** Initial content (used until the user edits it, and by "Reset to default"). */
  defaultData: ResponsibilityMatrixInput;
  /** Local Storage key for the content; the appearance uses `${storageKey}.appearance`. */
  storageKey: string;
  defaultAppearance?: Partial<ResponsibilityMatrixAppearance>;
  limits?: ResponsibilityMatrixLimits;
  /** Display only: the stored content and appearance with no editing controls (for viewers who may not edit). */
  readOnly?: boolean;
  /** Passed to the matrix: the table scrolls inside this height with its headers kept visible. */
  maxHeight?: string;
  onChange?: (data: ResponsibilityMatrixData) => void;
  onAppearanceChange?: (appearance: ResponsibilityMatrixAppearance) => void;
}

type Ctx = {
  actions: ReturnType<typeof useResponsibilityMatrix>["actions"];
  data: ResponsibilityMatrixData;
  limits: ResponsibilityMatrixLimits;
  register: (key: string, el: HTMLTextAreaElement | null) => void;
};
/** A stable ref, so the context never changes and memoised fields are not re-rendered by it. */
const EditorCtx = createContext<{ current: Ctx } | null>(null);

const fieldKey = (f: FieldRef) => ("id" in f ? `${f.kind}:${f.id}` : f.kind);

/** Accessible name, length limit and whether an empty value is restored, per field. */
function fieldInfo(field: FieldRef, L: ResponsibilityMatrixLimits["maxLength"]): { label: string; max: number; required: boolean } {
  switch (field.kind) {
    case "roleName":
      return { label: "Role name", max: L.roleName, required: true };
    case "sectionName":
      return { label: "Section name", max: L.sectionName, required: true };
    case "sectionReference":
      return { label: "Section reference", max: L.reference, required: false };
    case "activityName":
      return { label: "Activity", max: L.activityName, required: true };
    case "activityDescription":
      return { label: "Activity description", max: L.activityDescription, required: false };
    case "referenceLabel":
      return { label: "Reference column header", max: L.columnLabel, required: false };
    case "activityLabel":
      return { label: "Activity column header", max: L.columnLabel, required: false };
    case "kicker":
      return { label: "Kicker", max: L.kicker, required: false };
    case "title":
      return { label: "Matrix title", max: L.title, required: false };
    default:
      return { label: "Introduction", max: L.subtitle, required: false };
  }
}

/**
 * The editable Text slot: a stable, memoised component, so fields never remount
 * while typing and only a field whose text changed re-renders (and re-measures
 * its height): large matrices stay responsive.
 */
const EditorText = memo(
  function EditorText({ field, value, className, placeholder, multiline }: TextSlotProps) {
  const ctx = useContext(EditorCtx)!.current;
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
  },
  (a, b) => a.value === b.value && a.className === b.className && a.placeholder === b.placeholder && a.multiline === b.multiline && fieldKey(a.field) === fieldKey(b.field),
);

const PATH_D = {
  left: "M10 3.5 5.5 8l4.5 4.5",
  right: "M6 3.5 10.5 8 6 12.5",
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

type Picked = { kind: "role" | "section" | "activity"; id: string } | null;

/**
 * The Responsibility Matrix with everything editable in place: click any name
 * to change it, pick a code in any cell, use the small controls on each role,
 * section and activity to reorder, insert or delete, select an item for its
 * details, edit the codes and their colours, Undo any change, and tune the look
 * in the Appearance panel. With `readOnly` it renders the stored matrix with no
 * editing controls; the filters work in both.
 */
export function ResponsibilityMatrixEditor({ defaultData, storageKey, defaultAppearance, limits = DEFAULT_MATRIX_LIMITS, readOnly = false, maxHeight, onChange, onAppearanceChange }: ResponsibilityMatrixEditorProps) {
  const { data, saved, actions, canUndo, undoLabel } = useResponsibilityMatrix(defaultData, storageKey, limits, onChange);
  const look = useMatrixAppearance(defaultAppearance, `${storageKey}.appearance`, onAppearanceChange);
  const { appearance } = look;
  const theme = useMemo(
    () => paletteToMatrixTheme(generatePalette(appearance.base), { secondary: appearance.secondary, scheme: appearance.scheme, overrides: appearance.overrides }),
    [appearance.base, appearance.secondary, appearance.scheme, appearance.overrides],
  );

  // Filters and the picked item live here, so Edit / Display never resets them.
  const [rawFilters, setFilters] = useState<MatrixFilters>(EMPTY_FILTERS);
  const filters = resolveFilters(data, rawFilters);
  const [picked, setPicked] = useState<Picked>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [resetArmed, setResetArmed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const fields = useRef(new Map<string, HTMLTextAreaElement>());
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [pendingButton, setPendingButton] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ activityId: string; roleId: string; anchor: HTMLElement } | null>(null);
  const chipColors = useMemo(() => codeColors(data.codes, theme), [data.codes, theme]);
  const closeMenu = useCallback(() => setMenu(null), []);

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
    (el && !el.disabled ? el : el?.closest(".rme-tools")?.querySelector<HTMLButtonElement>("button:not(:disabled)"))?.focus();
    setPendingButton(null);
  }, [pendingButton, data]);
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
  ctxRef.current = {
    actions,
    data,
    limits,
    register: (key, el) => {
      if (el) fields.current.set(key, el);
      else fields.current.delete(key);
    },
  };

  if (readOnly) {
    return (
      <div className="rme-readonly" data-component="responsibility-matrix">
        <ResponsibilityMatrix data={data} appearance={appearance} limits={limits} filters={filters} onFiltersChange={setFilters} maxHeight={maxHeight} />
      </div>
    );
  }

  const { roles, sections } = data;
  const noun = data.sectionLabel;
  const nounLower = noun.toLowerCase();
  const total = countActivities(data);
  const summary = summarizeMatrix(data);

  function addRole(afterId?: string | null) {
    const id = actions.addRole(afterId);
    if (!id) return;
    setPicked({ kind: "role", id });
    setAnnouncement("Role added.");
    setPendingFocus(`roleName:${id}`);
  }
  function addSection(afterId?: string | null) {
    const id = actions.addSection(afterId);
    if (!id) return;
    setFilters((f) => ({ ...f, sectionId: null, query: "", onlyRole: false }));
    setPicked({ kind: "section", id });
    setAnnouncement(`${noun} added.`);
    setPendingFocus(`sectionName:${id}`);
  }
  function addActivity(sectionId: string, afterId?: string | null) {
    const id = actions.addActivity(sectionId, afterId);
    if (!id) return;
    // A new activity must be visible: drop the filters that would hide it.
    setFilters((f) => ({ ...f, query: "", onlyRole: false, sectionId: f.sectionId && f.sectionId !== sectionId ? null : f.sectionId }));
    setPicked({ kind: "activity", id });
    setAnnouncement("Activity added.");
    setPendingFocus(`activityName:${id}`);
  }
  function removeRole(id: string) {
    const removed = actions.removeRole(id);
    if (!removed) return;
    setPicked(null);
    setToast(`Delete role “${removed.name || "Untitled"}”`);
    setAnnouncement(`Role “${removed.name}” deleted with its assignments. Undo is available.`);
  }
  function removeSection(id: string) {
    const removed = actions.removeSection(id);
    if (!removed) return;
    setPicked(null);
    setToast(`Delete ${nounLower} “${removed.name || "Untitled"}”`);
    setAnnouncement(`${noun} “${removed.name}” deleted with ${removed.activities.length} activities. Undo is available.`);
  }
  function removeActivity(id: string) {
    const removed = actions.removeActivity(id);
    if (!removed) return;
    setPicked(null);
    setToast(`Delete activity “${removed.name || "Untitled"}”`);
    setAnnouncement(`Activity “${removed.name}” deleted. Undo is available.`);
  }
  function undo() {
    const label = actions.undo();
    setToast(null);
    setAnnouncement(label ? `Undone: ${label}.` : "Nothing to undo.");
  }
  function moveRole(id: string, delta: number, action: string) {
    actions.moveRole(id, delta);
    setPendingButton(`[data-tools-for="${id}"] [data-action="${action}"]`);
    setAnnouncement(delta < 0 ? "Role moved left." : "Role moved right.");
  }
  function moveSection(id: string, delta: number, action: string) {
    actions.moveSection(id, delta);
    setPendingButton(`[data-tools-for="${id}"] [data-action="${action}"]`);
    setAnnouncement(delta < 0 ? `${noun} moved up.` : `${noun} moved down.`);
  }
  function moveActivity(id: string, delta: number, action: string) {
    actions.moveActivity(id, delta);
    setPendingButton(`[data-tools-for="${id}"] [data-action="${action}"]`);
    setAnnouncement(delta < 0 ? "Activity moved up." : "Activity moved down.");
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
    setPicked(null);
    setFilters(EMPTY_FILTERS);
    setAnnouncement("Reset to the default content and appearance. Undo brings the content back.");
  }

  /** Sets one cell from the latest data (row slots may be memoised from an earlier render). */
  function setCell(activityId: string, roleId: string, codeId: string) {
    const { actions: act, data: cur } = ctxRef.current;
    act.setCell(activityId, roleId, codeId);
    const role = cur.roles.find((r) => r.id === roleId);
    const code = cur.codes.find((c) => c.id === codeId);
    setAnnouncement(`${role?.name ?? "Role"}: ${code ? code.label : "no part"}.`);
  }
  /** Spreadsheet keys on a cell: a code letter sets it, Delete clears it, arrows move between cells. */
  function onCellKey(e: KeyboardEvent<HTMLButtonElement>, activityId: string, roleId: string) {
    const cur = ctxRef.current.data;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      setCell(activityId, roleId, "");
      return;
    }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (arrows[e.key]) {
      e.preventDefault();
      const td = e.currentTarget.closest("td");
      const tr = td?.closest("tr");
      if (!td || !tr) return;
      const [dr, dc] = arrows[e.key];
      let target: Element | null | undefined = null;
      if (dc) target = (dc > 0 ? td.nextElementSibling : td.previousElementSibling)?.querySelector("[data-cell]");
      else {
        const rowsList = [...(rootRef.current?.querySelectorAll(".rm-row") ?? [])];
        target = rowsList[rowsList.indexOf(tr) + dr]?.querySelector(`td[data-role="${td.dataset.role}"] [data-cell]`);
      }
      (target as HTMLElement | null)?.focus();
      return;
    }
    if (e.key.length === 1) {
      const code = cur.codes.find((c) => c.id.toUpperCase() === e.key.toUpperCase());
      if (code) {
        e.preventDefault();
        setCell(activityId, roleId, code.id);
      }
    }
  }

  const slots: ResponsibilityMatrixSlots = {
    Text: EditorText,
    pickedId: picked?.id ?? null,
    onPick: (target) => setPicked(target),
    cell: ({ activity, role, value, chip }) => {
      const code = data.codes.find((c) => c.id === value);
      return (
        <button
          type="button"
          className={`rme-cell ${value ? "" : "is-empty"}`}
          data-cell=""
          aria-haspopup="menu"
          aria-label={`${role.name || "Role"}: ${code ? code.label : "no part"} in “${activity.name || "activity"}”. Type a code letter, or press Enter for the list.`}
          onClick={(e) => setMenu({ activityId: activity.id, roleId: role.id, anchor: e.currentTarget })}
          onKeyDown={(e) => onCellKey(e, activity.id, role.id)}
        >
          {chip ?? (
            <span className="rme-cell-add" aria-hidden="true">
              +
            </span>
          )}
        </button>
      );
    },
    roleToolbar: (r, i, count) => (
      <div className="rme-tools rme-role-tools" role="group" aria-label={`Role ${i + 1} actions`} data-tools-for={r.id}>
        <button type="button" data-action="left" aria-label="Move role left" title="Move left" disabled={i <= 0} onClick={() => moveRole(r.id, -1, "left")}>
          <Svg d={PATH_D.left} />
        </button>
        <button type="button" data-action="right" aria-label="Move role right" title="Move right" disabled={i >= count - 1} onClick={() => moveRole(r.id, 1, "right")}>
          <Svg d={PATH_D.right} />
        </button>
        <button type="button" data-action="insert" aria-label="Add a role after this one" title="Add role after" disabled={count >= limits.maxRoles} onClick={() => addRole(r.id)}>
          <Svg d={PATH_D.plus} />
        </button>
        <button
          type="button"
          data-action="delete"
          className="is-danger"
          aria-label={`Delete role ${r.name}`}
          title={count <= limits.minRoles ? "At least one role is needed" : "Delete role and its assignments"}
          disabled={count <= limits.minRoles}
          onClick={() => removeRole(r.id)}
        >
          <Svg d={PATH_D.trash} />
        </button>
      </div>
    ),
    sectionToolbar: (s, i, count) => (
      <div className="rme-tools" role="group" aria-label={`${noun} ${i + 1} actions`} data-tools-for={s.id}>
        <button type="button" data-action="up" aria-label={`Move ${nounLower} up`} title="Move up" disabled={i <= 0} onClick={() => moveSection(s.id, -1, "up")}>
          <Svg d={PATH_D.up} />
        </button>
        <button type="button" data-action="down" aria-label={`Move ${nounLower} down`} title="Move down" disabled={i >= count - 1} onClick={() => moveSection(s.id, 1, "down")}>
          <Svg d={PATH_D.down} />
        </button>
        <button type="button" data-action="insert" aria-label={`Add a ${nounLower} after this one`} title={`Add ${nounLower} after`} disabled={count >= limits.maxSections} onClick={() => addSection(s.id)}>
          <Svg d={PATH_D.plus} />
        </button>
        <button
          type="button"
          data-action="delete"
          className="is-danger"
          aria-label={`Delete ${nounLower} ${s.name}`}
          title={count <= limits.minSections ? `At least one ${nounLower} is needed` : `Delete ${nounLower} and its activities`}
          disabled={count <= limits.minSections}
          onClick={() => removeSection(s.id)}
        >
          <Svg d={PATH_D.trash} />
        </button>
      </div>
    ),
    activityToolbar: (a, s, index) => {
      const full = sections.find((x) => x.id === s.id)!;
      return (
        <div className="rme-tools rme-row-tools" role="group" aria-label="Activity actions" data-tools-for={a.id}>
          <button type="button" data-action="up" aria-label="Move activity up" title="Move up" disabled={index <= 0} onClick={() => moveActivity(a.id, -1, "up")}>
            <Svg d={PATH_D.up} />
          </button>
          <button type="button" data-action="down" aria-label="Move activity down" title="Move down" disabled={index >= full.activities.length - 1} onClick={() => moveActivity(a.id, 1, "down")}>
            <Svg d={PATH_D.down} />
          </button>
          <button
            type="button"
            data-action="insert"
            aria-label="Add an activity after this one"
            title="Add activity after"
            disabled={full.activities.length >= limits.maxActivitiesPerSection || total >= limits.maxActivities}
            onClick={() => addActivity(s.id, a.id)}
          >
            <Svg d={PATH_D.plus} />
          </button>
          <button type="button" data-action="delete" className="is-danger" aria-label={`Delete activity ${a.name}`} title="Delete activity" onClick={() => removeActivity(a.id)}>
            <Svg d={PATH_D.trash} />
          </button>
        </div>
      );
    },
    addActivity: (s) => (
      <button type="button" className="rme-add" data-action="add-activity" data-section-add={s.id} disabled={total >= limits.maxActivities} onClick={() => addActivity(s.id)}>
        <Svg d={PATH_D.plus} /> Add activity
        <span className="rme-vh"> to {s.name}</span>
      </button>
    ),
  };

  const pickedRoleIndex = picked?.kind === "role" ? roles.findIndex((r) => r.id === picked.id) : -1;
  const pickedSectionIndex = picked?.kind === "section" ? sections.findIndex((s) => s.id === picked.id) : -1;
  const pickedActivity = picked?.kind === "activity" ? findActivity(data, picked.id) : null;

  const edVars = {
    "--ed-border": theme.border,
    "--ed-accent": theme.accent,
    "--ed-surface": theme.background,
    "--ed-surface-raised": theme.background,
    "--ed-text": theme.text,
    "--ed-text-muted": theme.textMuted,
    "--ed-focus": theme.focus,
    "--ed-selected-bg": theme.header,
    "--ed-selected-fg": readableOn(theme.header, "#ffffff", "#10202f", 3).fg,
    "--rme-bg": theme.section,
    "--rme-panel": theme.background,
    "--rme-text": theme.text,
    "--rme-muted": theme.textMuted,
    "--rme-heading": theme.heading,
    "--rme-accent": theme.accent,
    "--rme-border": theme.border,
    "--rme-focus": theme.focus,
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
      <div ref={rootRef} className="ed-scope rme" style={edVars} data-component="responsibility-matrix" data-scheme={appearance.scheme} onKeyDown={onKeyDown}>
        <div className="rme-toolbar" role="toolbar" aria-label="Responsibility matrix">
          <span className="rme-count">
            <strong>{roles.length}</strong> role{roles.length === 1 ? "" : "s"} · <strong>{sections.length}</strong> {sections.length === 1 ? nounLower : data.sectionsLabel.toLowerCase()} · <strong>{total}</strong>{" "}
            {total === 1 ? "activity" : "activities"}
          </span>
          <div className="rme-toolbar-end">
            <button type="button" className="rme-btn" data-action="add-role" disabled={roles.length >= limits.maxRoles} onClick={() => addRole(null)}>
              <Svg d={PATH_D.plus} /> Add role
            </button>
            <button type="button" className="rme-btn" data-action="add-section" disabled={sections.length >= limits.maxSections} onClick={() => addSection(null)}>
              <Svg d={PATH_D.plus} /> Add {nounLower}
            </button>
            <button type="button" className="rme-btn" data-action="undo" disabled={!canUndo} onClick={undo} title={undoLabel ? `Undo: ${undoLabel}` : "Nothing to undo"}>
              <Svg d={PATH_D.undo} /> Undo
              {undoLabel && <span className="rme-vh">: {undoLabel}</span>}
            </button>
            <span className={`rme-saved ${saved ? "" : "is-error"}`}>
              <Svg d={saved ? PATH_D.check : PATH_D.close} />
              {saved ? "Saved in this browser" : "Changes cannot be saved in this browser"}
            </span>
            <button type="button" className={`te-link ${resetArmed ? "is-armed" : ""}`} data-action="reset" onClick={reset}>
              {resetArmed ? "Click again to reset" : "Reset to default"}
            </button>
          </div>
        </div>
        {toast && (
          <div className="rme-toast">
            <span>{toast.replace(/^Delete/, "Deleted")}.</span>
            <button type="button" className="te-link" data-action="toast-undo" onClick={undo}>
              Undo
            </button>
          </div>
        )}
        <p className="rme-vh" role="status" aria-live="polite">
          {announcement}
        </p>

        <ResponsibilityMatrix data={data} appearance={appearance} limits={limits} filters={filters} onFiltersChange={setFilters} maxHeight={maxHeight} slots={slots} />
        {menu && (
          <CodeMenu
            anchor={menu.anchor}
            codes={data.codes}
            colors={chipColors}
            value={findActivity(data, menu.activityId)?.activity.assignments[menu.roleId] ?? ""}
            label={`${roles.find((r) => r.id === menu.roleId)?.name ?? ""} for “${findActivity(data, menu.activityId)?.activity.name ?? ""}”`}
            onPick={(codeId) => setCell(menu.activityId, menu.roleId, codeId)}
            onClose={closeMenu}
          />
        )}

        {pickedActivity ? (
          <ActivityInspector
            activity={pickedActivity.activity}
            section={pickedActivity.section}
            sections={sections}
            noun={noun}
            limits={limits}
            onChange={(patch) => actions.updateActivity(pickedActivity.activity.id, patch)}
            onMoveToSection={(sectionId) => {
              if (actions.moveActivityToSection(pickedActivity.activity.id, sectionId)) {
                setFilters((f) => ({ ...f, sectionId: f.sectionId ? sectionId : null }));
                setAnnouncement(`Activity moved to “${sections.find((s) => s.id === sectionId)?.name ?? ""}”.`);
              }
            }}
          />
        ) : pickedSectionIndex >= 0 ? (
          <SectionInspector
            section={sections[pickedSectionIndex]}
            index={pickedSectionIndex}
            count={sections.length}
            noun={noun}
            limits={limits}
            onChange={(patch) => actions.updateSection(sections[pickedSectionIndex].id, patch)}
            onAddActivity={() => addActivity(sections[pickedSectionIndex].id)}
          />
        ) : pickedRoleIndex >= 0 ? (
          <RoleInspector
            role={roles[pickedRoleIndex]}
            index={pickedRoleIndex}
            count={roles.length}
            activities={summary.roleActivities[roles[pickedRoleIndex].id] ?? 0}
            limits={limits}
            onChange={(patch) => actions.updateRole(roles[pickedRoleIndex].id, patch)}
          />
        ) : (
          <p className="rme-hint-panel">Select a role, a {nounLower} or an activity to edit its details. Pick a code in any cell to assign it.</p>
        )}
        <MatrixAppearancePanel appearance={appearance} theme={theme} codes={data.codes} onChange={look.set} onReset={look.reset} />
        <MatrixCodesPanel
          data={data}
          theme={theme}
          limits={limits}
          onCode={actions.updateCode}
          onAddCode={() => {
            if (actions.addCode()) setAnnouncement("Code added.");
          }}
          onRemoveCode={(id) => {
            const cleared = actions.removeCode(id);
            if (cleared === null) return;
            setToast(`Delete code “${id}”`);
            setAnnouncement(`Code ${id} deleted; ${cleared} cells cleared. Undo is available.`);
          }}
          onLabels={actions.setLabels}
        />
        <MatrixDataPanel
          data={data}
          limits={limits}
          onImport={(next) => {
            actions.replace(next);
            setPicked(null);
            setFilters(EMPTY_FILTERS);
            setToast(null);
            setAnnouncement(`Imported ${next.roles.length} roles and ${countActivities(next)} activities.`);
          }}
        />
      </div>
    </EditorCtx.Provider>
  );
}
