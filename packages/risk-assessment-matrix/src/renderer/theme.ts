import type { CSSProperties } from "react";
import { contrast, ensureReadable, hexToOklch, isLightColor, mixOklch, normalizeHex, oklchToHex, readableOn, withAlpha, type ThemePalette } from "@agile-infographics/core";
import { SEVERITY_COLOR_STOPS } from "./model";
import type { RiskMatrixTheme, RiskOverrides, SeverityLevel } from "./types";

const FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const DARK_INK = "#1b2533";

export interface RiskThemeOptions {
  overrides?: RiskOverrides;
}

/**
 * Maps a generated palette (see @agile-infographics/core) onto the Risk
 * Assessment Matrix: a light, report-style frame (white page, very light
 * panels, hairline rules) whose accent, focus and selection follow the
 * primary colour. Risk colours are not part of the theme: they come from the
 * severity levels. Text that was not overridden is re-checked for contrast.
 */
export function paletteToRiskTheme(p: ThemePalette, options: RiskThemeOptions = {}): RiskMatrixTheme {
  const o = Object.fromEntries(
    Object.entries(options.overrides ?? {})
      .map(([k, v]) => [k, normalizeHex(v ?? "")])
      .filter(([, v]) => v),
  ) as RiskOverrides;
  const base = hexToOklch(p.primary);
  // A light tint of the primary hue (less chroma for a nearly grey primary, so greys stay grey).
  const tint = (l: number, c: number) => oklchToHex({ l, c: Math.min(c, base.c * 1.2), h: base.h });

  const background = o.background ?? "#ffffff";
  const light = isLightColor(background);
  const ink = light ? p.inkOnLight : "#f3f5f8";
  const surface = light ? (o.background ? mixOklch(background, ink, 0.035) : tint(0.978, 0.006)) : mixOklch(background, "#ffffff", 0.07);
  const accentBase = o.accent ?? p.primary;
  const accent = ensureReadable(ensureReadable(accentBase, background, 4.5), surface, 4.5);
  const selected = light ? (o.accent ? mixOklch(background, accent, 0.1) : tint(0.95, 0.03)) : mixOklch(background, accent, 0.25);
  const readable = (fg: string, min = 4.5) => ensureReadable(ensureReadable(ensureReadable(fg, background, min), surface, min), selected, min);

  return {
    background,
    surface,
    heading: o.heading && contrast(o.heading, background) >= 4.5 ? o.heading : readable(ink, 7),
    text: readable(o.text ?? mixOklch(ink, background, 0.1)),
    textMuted: readable(mixOklch(ink, background, 0.38)),
    border: withAlpha(ink, light ? 0.14 : 0.24),
    gridLine: withAlpha(ink, light ? 0.08 : 0.16),
    accent,
    accentText: readableOn(accent, "#ffffff", DARK_INK, 4.5).fg,
    focus: ensureReadable(accent, background, 3),
    selected,
    selectedText: ensureReadable(ink, selected, 7),
    fontFamily: FONT,
  };
}

/** The default soft colour for the level at `index` of `count` (green → red, interpolated for other counts). */
export function defaultLevelColor(index: number, count: number): string {
  const stops = SEVERITY_COLOR_STOPS;
  if (count <= 1) return stops[2];
  const t = (index / (count - 1)) * (stops.length - 1);
  const lo = Math.floor(t);
  return lo >= stops.length - 1 ? stops[stops.length - 1] : mixOklch(stops[lo], stops[lo + 1], t - lo);
}

export interface LevelColors {
  /** Fill of cells, chips and bars. */
  bg: string;
  /** Text on the fill: the more readable of white and dark. */
  fg: string;
  /** A deeper shade of the same hue for markers and edges. */
  strong: string;
}

/** Colours of every severity level, by level id. */
export function levelColors(levels: readonly Pick<SeverityLevel, "id" | "color">[]): Record<string, LevelColors> {
  return Object.fromEntries(
    levels.map((l, i) => {
      const bg = l.color ?? defaultLevelColor(i, levels.length);
      const c = hexToOklch(bg);
      return [l.id, { bg, fg: readableOn(bg, "#ffffff", DARK_INK, 4.5).fg, strong: oklchToHex({ l: Math.min(c.l, 0.55), c: Math.max(c.c, 0.09), h: c.h }) }];
    }),
  );
}

/** Colours for a risk that is not rated yet. */
export const UNRATED_COLORS: LevelColors = { bg: "#eef0f3", fg: DARK_INK, strong: "#6b7280" };

const VAR_NAMES: Record<keyof RiskMatrixTheme, string> = {
  background: "--ra-background",
  surface: "--ra-surface",
  heading: "--ra-heading",
  text: "--ra-text",
  textMuted: "--ra-text-muted",
  border: "--ra-border",
  gridLine: "--ra-grid-line",
  accent: "--ra-accent",
  accentText: "--ra-accent-text",
  focus: "--ra-focus",
  selected: "--ra-selected",
  selectedText: "--ra-selected-text",
  fontFamily: "--ra-font",
};

export function riskThemeToCssVars(theme: RiskMatrixTheme): CSSProperties {
  const style: Record<string, string> = {};
  for (const key of Object.keys(VAR_NAMES) as (keyof RiskMatrixTheme)[]) style[VAR_NAMES[key]] = theme[key];
  return style as CSSProperties;
}

export interface ContrastCheck {
  name: string;
  ratio: number;
  min: number;
  passes: boolean;
}

/** Key text/background pairs of the theme plus the text on every severity colour, for warnings in an editor. */
export function checkRiskContrast(t: RiskMatrixTheme, levels?: readonly Pick<SeverityLevel, "id" | "label" | "color">[]): ContrastCheck[] {
  const pairs: [string, string, string, number][] = [
    ["Title", t.heading, t.background, 4.5],
    ["Body text", t.text, t.background, 4.5],
    ["Secondary text", t.textMuted, t.surface, 4.5],
    ["Accent text", t.accent, t.background, 4.5],
    ["Selected risk", t.selectedText, t.selected, 4.5],
    ["Text on accent", t.accentText, t.accent, 4.5],
  ];
  if (levels) {
    const colors = levelColors(levels);
    for (const l of levels) pairs.push([`Severity “${l.label || l.id}”`, colors[l.id].fg, colors[l.id].bg, 4.5]);
  }
  return pairs.map(([name, fg, bg, min]) => {
    const ratio = Math.round(contrast(fg, bg) * 100) / 100;
    return { name, ratio, min, passes: ratio >= min };
  });
}
