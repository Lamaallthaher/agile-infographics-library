export { RiskAssessmentMatrix } from "./RiskAssessmentMatrix";
export type { RiskAssessmentMatrixProps } from "./RiskAssessmentMatrix";
export {
  cellKey,
  DEFAULT_IMPACT_SCALE,
  DEFAULT_LABELS,
  DEFAULT_LIKELIHOOD_SCALE,
  DEFAULT_RISK_APPEARANCE,
  DEFAULT_RISK_LIMITS,
  DEFAULT_SEVERITY_LEVELS,
  DEFAULT_SORT,
  distinctValues,
  EMPTY_FILTERS,
  filterRisks,
  hasActiveFilters,
  levelFor,
  levelRanges,
  nextReference,
  normalizeRiskMatrix,
  parseAppearance,
  parseRiskMatrix,
  possibleScores,
  resolveAppearance,
  resolveFilters,
  RISK_OVERRIDE_KEYS,
  RISK_OVERRIDE_LABELS,
  riskLevel,
  riskScore,
  SCORE_METHODS,
  scoreOf,
  scoreRange,
  SEVERITY_COLOR_STOPS,
  sortRisks,
  suggestThresholds,
  summarizeRisks,
  TITLE_WEIGHTS,
  TYPE_SCALES,
  validateRiskMatrix,
} from "./model";
export type { NormalizeResult, RiskIssue, RiskSummary } from "./model";
export { checkRiskContrast, defaultLevelColor, levelColors, paletteToRiskTheme, riskThemeToCssVars, UNRATED_COLORS } from "./theme";
export type { ContrastCheck, LevelColors, RiskThemeOptions } from "./theme";
export type {
  CellContent,
  Density,
  FieldRef,
  MatrixCell,
  MatrixLayout,
  NarrowView,
  Risk,
  RiskFilters,
  RiskInput,
  RiskMatrixAppearance,
  RiskMatrixData,
  RiskMatrixInput,
  RiskMatrixLabels,
  RiskMatrixLimits,
  RiskMatrixSlots,
  RiskMatrixTheme,
  RiskOverrideKey,
  RiskOverrides,
  RiskSort,
  ScaleLevel,
  ScaleLevelInput,
  ScoreMethod,
  SeverityLevel,
  SeverityLevelInput,
  SortKey,
  TextSlotProps,
} from "./types";

// Core utilities a client needs to theme this component, re-exported so a
// client imports everything from this one package (works with npm, pnpm and
// yarn without installing @agile-infographics/core directly).
export { DEFAULT_PRIMARY, generatePalette, THEME_PRESETS } from "@agile-infographics/core";
export type { ThemePalette, ThemePreset } from "@agile-infographics/core";
