import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import type { ResponsibilityCode } from "../renderer";

export interface CodeMenuProps {
  /** The cell button the menu belongs to (focus returns to it). */
  anchor: HTMLElement;
  codes: readonly ResponsibilityCode[];
  colors: Record<string, { bg: string; fg: string; border: string }>;
  /** Current code id, or "". */
  value: string;
  /** For the accessible name: "Quality Assurance for “Run tests”". */
  label: string;
  onPick: (codeId: string) => void;
  onClose: () => void;
}

/**
 * The code picker shared by every cell: one small menu opened from the cell
 * button, instead of a native select in every cell (thousands of selects make
 * large matrices slow to build and lay out). Arrow keys move, Enter / Space
 * pick, Esc or a click outside closes; focus returns to the cell.
 */
export function CodeMenu({ anchor, codes, colors, value, label, onPick, onClose }: CodeMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const options = [...codes.map((c) => ({ id: c.id, label: c.label })), { id: "", label: "No part" }];

  // Placed beside its cell (below, or above when there is no room), then focused on the current code.
  // Written straight to the element so it is visible before focus moves into it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = anchor.getBoundingClientRect();
    const m = el.getBoundingClientRect();
    const below = a.bottom + 4 + m.height <= window.innerHeight || a.top - 4 - m.height < 0;
    el.style.top = `${below ? a.bottom + 4 : a.top - 4 - m.height}px`;
    el.style.left = `${Math.max(8, Math.min(a.left + a.width / 2 - m.width / 2, window.innerWidth - m.width - 8))}px`;
    el.style.visibility = "visible";
    (el.querySelector<HTMLButtonElement>('[aria-checked="true"]') ?? el.querySelector<HTMLButtonElement>("button"))?.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    const close = (e: Event) => {
      if (ref.current?.contains(e.target as Node) || anchor.contains(e.target as Node)) return;
      onClose();
    };
    const onScroll = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", close, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", close, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  const done = (codeId: string | null) => {
    if (codeId !== null) onPick(codeId);
    onClose();
    anchor.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      done(null);
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      const n = items.length;
      const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      items[to]?.focus();
    } else if (e.key.length === 1) {
      const match = codes.find((c) => c.id.toUpperCase() === e.key.toUpperCase());
      if (match) {
        e.preventDefault();
        done(match.id);
      }
    }
  };

  return (
    <div ref={ref} className="rme-menu" role="menu" aria-label={`Code: ${label}`} style={{ visibility: "hidden" }} onKeyDown={onKeyDown}>
      {options.map((o) => {
        const c = colors[o.id];
        return (
          <button key={o.id || "none"} type="button" role="menuitemradio" aria-checked={o.id === value} data-code-option={o.id} onClick={() => done(o.id)}>
            {o.id ? (
              <span className="rm-chip" aria-hidden="true" style={{ "--chip-bg": c?.bg, "--chip-fg": c?.fg, "--chip-border": c?.border } as CSSProperties}>
                {o.id}
              </span>
            ) : (
              <span className="rme-menu-none" aria-hidden="true">
                —
              </span>
            )}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
