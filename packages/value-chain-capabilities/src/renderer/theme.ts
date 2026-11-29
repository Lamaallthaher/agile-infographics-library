import type { CSSProperties } from "react";
import {
  colorRamp,
  contrast,
  ensureReadable,
  hexToOklch,
  isLightColor,
  mixOklch,
  normalizeHex,
  oklchToHex,
  readableOn,
  withAlpha,
  type ThemePalette,
} from "@agile-infographics/core";
import type { ColorScheme, Stage, StageColoring, ValueChainOverrides, ValueChainTheme } from "./types";

const FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
const DARK_INK = "#10202f";

export interface ValueChainThemeOptions {
  /** Secondary colour: the title rule, the accent and the end of the stage ramp; null/omitted = derived from the primary. */
  secondary?: string | null;
  scheme?: ColorScheme;
  overrides?: ValueChainOverrides;
}

/**
 * Maps a generated palette (see @agile-infographics/core) onto the Value Chain
 * & Capabilities infographic in a light (default) or dark scheme. Text colours
 * that were not overridden are re-checked for contrast against their (possibly
 * overridden) backgrounds; text on stage colours is chosen per stage.
 */
export function paletteToValueChainTheme(p: ThemePalette, options: ValueChainThemeOptions = {}): ValueChainTheme {
  const scheme = options.scheme ?? "light";
  const light = scheme === "light";
  const o = Object.fromEntries(
    Object.entries(options.overrides ?? {})
      .map(([k, v]) => [k, normalizeHex(v ?? "")])
      .filter(([, v]) => v),
  ) as ValueChainOverrides;
  const base = hexToOklch(p.primary);
  const secondary = (options.secondary && normalizeHex(options.secondary)) || null;
  // A warm accent opposite the primary hue, like a corporate rule under the title.
  const second = secondary ?? oklchToHex({ l: light ? 0.48 : 0.62, c: 0.17, h: (base.h + 135) % 360 });

  const background = o.background ?? (light ? "#ffffff" : p.canvas);
  const surface = o.surface ?? (light ? oklchToHex({ l: 0.962, c: Math.min(base.c * 0.12, 0.008), h: base.h }) : p.surfaceRaised);
  const lightBg = isLightColor(background);
  const lightSurface = isLightColor(surface);
  const inkBg = lightBg ? p.inkOnLight : p.onCanvas;
  const inkSurface = lightSurface ? p.inkOnLight : p.text;
  const header = o.header ?? (light ? oklchToHex({ l: 0.3, c: Math.min(Math.max(base.c, 0.06), 0.1), h: base.h }) : p.primaryDark);

  return {
    background,
    heading: o.heading && contrast(o.heading, background) >= 4.5 ? o.heading : ensureReadable(inkBg, background, 7),
    subtitle: ensureReadable(lightBg ? mixOklch(p.inkOnLight, background, 0.15) : p.onCanvasMuted, background, 4.5),
    rule: ensureReadable(o.accent ?? second, background, 3),
    surface,
    surfaceBorder: withAlpha(inkSurface, lightSurface ? 0.1 : 0.16),
    cardTitle: o.heading && contrast(o.heading, surface) >= 4.5 ? o.heading : ensureReadable(inkSurface, surface, 7),
    text: o.text ?? ensureReadable(lightSurface ? mixOklch(p.inkOnLight, surface, 0.3) : p.textMuted, surface, 4.5),
    textMuted: ensureReadable(lightSurface ? mixOklch(p.inkOnLight, surface, 0.4) : mixOklch(p.textMuted, surface, 0.15), surface, 4.5),
    accent: ensureReadable(o.accent ?? second, surface, 4.5),
    header,
    headerText: readableOn(header, "#ffffff", DARK_INK, 4.5).fg,
    // Stages run from the primary towards a calmer, lighter tone of it.
    stageFrom: o.stageFrom ?? (light ? oklchToHex({ l: 0.5, c: Math.min(Math.max(base.c, 0.08), 0.12), h: (base.h + 340) % 360 }) : mixOklch(p.primary, p.primaryLight, 0.35)),
    stageTo: o.stageTo ?? (light ? oklchToHex({ l: 0.62, c: Math.min(base.c * 0.4, 0.04), h: base.h }) : mixOklch(p.mutedStrong, p.primaryLight, 0.3)),
    empty: withAlpha(inkSurface, lightSurface ? 0.28 : 0.32),
    selected: ensureReadable(second, background, 3),
    focus: ensureReadable(light ? p.primary : p.focus, background, 3),
    fontFamily: FONT,
  };
}

/**
 * Colour and label colour of a stage. Theme-generated colours are darkened
 * just enough for white labels to reach 4.5:1; a custom colour is kept as
 * chosen and gets the more readable of white and dark text.
 */
export function stageNodeColors(bg: string, custom = false): { bg: string; fg: string } {
  const best = readableOn(bg, "#ffffff", DARK_INK, 4.5);
  if (best.passes || custom) return { bg, fg: best.fg };
  return { bg: ensureReadable(bg, "#ffffff", 4.5), fg: "#ffffff" };
}

/** The colour of every stage, in order: a custom colour, else the theme ramp (or the first stage colour when uniform). */
export function stageColors(stages: readonly Pick<Stage, "id" | "color">[], theme: ValueChainTheme, coloring: StageColoring = "progressive"): { bg: string; fg: string }[] {
  const ramp = coloring === "uniform" ? stages.map(() => theme.stageFrom) : colorRamp(theme.stageFrom, theme.stageTo, stages.length);
  return stages.map((s, i) => (s.color ? stageNodeColors(s.color, true) : stageNodeColors(ramp[i])));
}

const VAR_NAMES: Record<keyof ValueChainTheme, string> = {
  background: "--vcc-background",
  heading: "--vcc-heading",
  subtitle: "--vcc-subtitle",
  rule: "--vcc-rule",
  surface: "--vcc-surface",
  surfaceBorder: "--vcc-surface-border",
  cardTitle: "--vcc-card-title",
  text: "--vcc-text",
  textMuted: "--vcc-text-muted",
  accent: "--vcc-accent",
  header: "--vcc-header",
  headerText: "--vcc-header-text",
  stageFrom: "--vcc-stage-from",
  stageTo: "--vcc-stage-to",
  empty: "--vcc-empty",
  selected: "--vcc-selected",
  focus: "--vcc-focus",
  fontFamily: "--vcc-font",
};

export function valueChainThemeToCssVars(theme: ValueChainTheme): CSSProperties {
  const style: Record<string, string> = {};
  for (const key of Object.keys(VAR_NAMES) as (keyof ValueChainTheme)[]) style[VAR_NAMES[key]] = theme[key];
  return style as CSSProperties;
}

export interface ContrastCheck {
  name: string;
  ratio: number;
  min: number;
  passes: boolean;
}

/** Key text/background pairs of the theme (plus each stage when given), for warnings in an editor. */
export function checkValueChainContrast(t: ValueChainTheme, stages?: readonly Pick<Stage, "id" | "color" | "title">[], coloring?: StageColoring): ContrastCheck[] {
  const pairs: [string, string, string, number][] = [
    ["Title", t.heading, t.background, 4.5],
    ["Introduction", t.subtitle, t.background, 4.5],
    ["Card titles", t.cardTitle, t.surface, 4.5],
    ["Card text", t.text, t.surface, 4.5],
    ["Card details", t.textMuted, t.surface, 4.5],
    ["Accent text", t.accent, t.surface, 4.5],
    ["Row headers", t.headerText, t.header, 4.5],
    ["Title rule", t.rule, t.background, 3],
  ];
  const ends = [stageNodeColors(t.stageFrom), stageNodeColors(t.stageTo)];
  pairs.push(["First stage colour", ends[0].fg, ends[0].bg, 4.5], ["Last stage colour", ends[1].fg, ends[1].bg, 4.5]);
  if (stages) stageColors(stages, t, coloring).forEach((c, i) => pairs.push([`Stage ${i + 1}${stages[i].title ? ` (${stages[i].title})` : ""}`, c.fg, c.bg, 4.5]));
  return pairs.map(([name, fg, bg, min]) => {
    const ratio = Math.round(contrast(fg, bg) * 100) / 100;
    return { name, ratio, min, passes: ratio >= min };
  });
}
