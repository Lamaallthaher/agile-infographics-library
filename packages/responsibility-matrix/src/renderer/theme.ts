import type { CSSProperties } from "react";
import { contrast, ensureReadable, hexToOklch, isLightColor, mixOklch, normalizeHex, oklchToHex, readableOn, withAlpha, type ThemePalette } from "@agile-infographics/core";
import type { CodeMeaning, ColorScheme, MatrixOverrides, ResponsibilityCode, ResponsibilityMatrixTheme } from "./types";

const FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const DARK_INK = "#10202f";

export interface MatrixThemeOptions {
  /** Secondary colour: the title rule and the accountable codes; null/omitted = derived from the primary. */
  secondary?: string | null;
  scheme?: ColorScheme;
  overrides?: MatrixOverrides;
}

/**
 * Maps a generated palette (see @agile-infographics/core) onto the
 * Responsibility Matrix. The light scheme (default) is a white report page:
 * deep column headers, light section rows, hairline rules. Text that was not
 * overridden is re-checked for contrast against its (possibly overridden)
 * background; text on every code chip is chosen per chip.
 */
export function paletteToMatrixTheme(p: ThemePalette, options: MatrixThemeOptions = {}): ResponsibilityMatrixTheme {
  const scheme = options.scheme ?? "light";
  const light = scheme === "light";
  const o = Object.fromEntries(
    Object.entries(options.overrides ?? {})
      .map(([k, v]) => [k, normalizeHex(v ?? "")])
      .filter(([, v]) => v),
  ) as MatrixOverrides;
  const base = hexToOklch(p.primary);
  const secondary = (options.secondary && normalizeHex(options.secondary)) || null;
  // A warm accent opposite the primary hue: the title rule and, by default, the accountable codes.
  const second = secondary ?? oklchToHex({ l: light ? 0.47 : 0.6, c: 0.17, h: (base.h + 135) % 360 });
  // A light tint of the primary hue with chroma `c` (less for a nearly grey primary, so greys stay grey).
  const tint = (l: number, c: number) => oklchToHex({ l, c: Math.min(c, base.c * 1.2), h: base.h });

  const background = o.background ?? (light ? "#ffffff" : p.canvas);
  const surface = light ? background : p.surface;
  const lightBg = isLightColor(background);
  const lightSurface = isLightColor(surface);
  const ink = lightSurface ? p.inkOnLight : p.text;
  const header = o.header ?? (light ? oklchToHex({ l: 0.3, c: Math.min(Math.max(base.c, 0.06), 0.1), h: base.h }) : p.primaryDark);
  const section = o.section ?? (light ? tint(0.955, 0.012) : p.surfaceRaised);
  const highlight = o.highlight ?? (light ? tint(0.93, 0.035) : mixOklch(p.surface, p.accent, 0.18));
  const textBase = o.text ?? (lightSurface ? mixOklch(p.inkOnLight, surface, 0.12) : p.text);

  return {
    background,
    heading: o.heading && contrast(o.heading, background) >= 4.5 ? o.heading : ensureReadable(lightBg ? p.inkOnLight : p.onCanvas, background, 7),
    subtitle: ensureReadable(lightBg ? mixOklch(p.inkOnLight, background, 0.2) : p.onCanvasMuted, background, 4.5),
    rule: ensureReadable(second, background, 3),
    surface,
    border: withAlpha(ink, lightSurface ? 0.16 : 0.22),
    gridLine: withAlpha(ink, lightSurface ? 0.1 : 0.14),
    // Body text must stay readable on the surface, the section rows and the highlighted column.
    text: ensureReadable(ensureReadable(ensureReadable(textBase, surface, 4.5), highlight, 4.5), section, 4.5),
    textMuted: ensureReadable(ensureReadable(lightSurface ? mixOklch(p.inkOnLight, surface, 0.38) : p.textMuted, surface, 4.5), highlight, 4.5),
    header,
    headerText: readableOn(header, "#ffffff", DARK_INK, 4.5).fg,
    section,
    sectionText: o.heading && contrast(o.heading, section) >= 4.5 ? o.heading : ensureReadable(lightSurface ? p.inkOnLight : p.text, section, 7),
    highlight,
    highlightText: ensureReadable(lightSurface ? p.inkOnLight : p.text, highlight, 4.5),
    accent: ensureReadable(light ? p.primary : p.accent, surface, 4.5),
    focus: ensureReadable(light ? p.primary : p.focus, background, 3),
    // Code chips: strong colours for A and R, light tints for C and I (as in a printed RACI chart).
    accountable: o.accountable ?? second,
    responsible: o.responsible ?? (light ? oklchToHex({ l: 0.42, c: Math.min(Math.max(base.c, 0.06), 0.1), h: base.h }) : p.primaryLight),
    consulted: o.consulted ?? (light ? tint(0.87, 0.05) : mixOklch(p.surfaceRaised, p.accent, 0.35)),
    informed: o.informed ?? (light ? tint(0.925, 0.012) : p.surfaceRaised),
    fontFamily: FONT,
  };
}

/**
 * Background, text and border of one chip colour. The more readable of white
 * and dark text is used; a theme colour where neither reaches 4.5:1 is darkened
 * until white does (a custom colour is kept as chosen and reported instead).
 */
export function chipColors(color: string, page: string, custom = true): { bg: string; fg: string; border: string } {
  const best = readableOn(color, "#ffffff", DARK_INK, 4.5);
  const bg = best.passes || custom ? color : ensureReadable(color, "#ffffff", 4.5);
  const fg = best.passes || custom ? best.fg : "#ffffff";
  // Light chips on a light page get a hairline so they never disappear.
  const faint = contrast(bg, page) < 1.35;
  return { bg, fg, border: faint ? withAlpha(fg, 0.28) : bg };
}

/** The theme colour for a code: accountable first (A/R looks like A), then responsible, consulted, informed. */
const MEANING_ORDER: CodeMeaning[] = ["accountable", "responsible", "consulted", "informed"];

export function codeColor(code: Pick<ResponsibilityCode, "means" | "color">, theme: ResponsibilityMatrixTheme): string {
  if (code.color) return code.color;
  const m = MEANING_ORDER.find((x) => code.means.includes(x));
  return m ? theme[m] : theme.informed;
}

/** Colours of every code chip, by code id. */
export function codeColors(codes: readonly Pick<ResponsibilityCode, "id" | "means" | "color">[], theme: ResponsibilityMatrixTheme): Record<string, { bg: string; fg: string; border: string }> {
  return Object.fromEntries(codes.map((c) => [c.id, chipColors(codeColor(c, theme), theme.surface, Boolean(c.color))]));
}

const VAR_NAMES: Record<keyof ResponsibilityMatrixTheme, string> = {
  background: "--rm-background",
  heading: "--rm-heading",
  subtitle: "--rm-subtitle",
  rule: "--rm-rule",
  surface: "--rm-surface",
  border: "--rm-border",
  gridLine: "--rm-grid-line",
  text: "--rm-text",
  textMuted: "--rm-text-muted",
  header: "--rm-header",
  headerText: "--rm-header-text",
  section: "--rm-section",
  sectionText: "--rm-section-text",
  highlight: "--rm-highlight",
  highlightText: "--rm-highlight-text",
  accent: "--rm-accent",
  focus: "--rm-focus",
  accountable: "--rm-accountable",
  responsible: "--rm-responsible",
  consulted: "--rm-consulted",
  informed: "--rm-informed",
  fontFamily: "--rm-font",
};

export function matrixThemeToCssVars(theme: ResponsibilityMatrixTheme): CSSProperties {
  const style: Record<string, string> = {};
  for (const key of Object.keys(VAR_NAMES) as (keyof ResponsibilityMatrixTheme)[]) style[VAR_NAMES[key]] = theme[key];
  return style as CSSProperties;
}

export interface ContrastCheck {
  name: string;
  ratio: number;
  min: number;
  passes: boolean;
}

/** Key text/background pairs of the theme plus every code chip, for warnings in an editor. */
export function checkMatrixContrast(t: ResponsibilityMatrixTheme, codes?: readonly Pick<ResponsibilityCode, "id" | "label" | "means" | "color">[]): ContrastCheck[] {
  const pairs: [string, string, string, number][] = [
    ["Title", t.heading, t.background, 4.5],
    ["Introduction", t.subtitle, t.background, 4.5],
    ["Activity text", t.text, t.surface, 4.5],
    ["Secondary text", t.textMuted, t.surface, 4.5],
    ["Column headers", t.headerText, t.header, 4.5],
    ["Section rows", t.sectionText, t.section, 4.5],
    ["Highlighted role", t.highlightText, t.highlight, 4.5],
    ["Title rule", t.rule, t.background, 3],
  ];
  for (const c of codes ?? []) {
    const cc = chipColors(codeColor(c, t), t.surface, Boolean(c.color));
    pairs.push([`Code ${c.id} (${c.label})`, cc.fg, cc.bg, 4.5]);
  }
  return pairs.map(([name, fg, bg, min]) => {
    const ratio = Math.round(contrast(fg, bg) * 100) / 100;
    return { name, ratio, min, passes: ratio >= min };
  });
}
