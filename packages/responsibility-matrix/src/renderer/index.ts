export { ResponsibilityMatrix } from "./ResponsibilityMatrix";
export type { ResponsibilityMatrixProps } from "./ResponsibilityMatrix";
export {
  activityReference,
  CHECK_LABELS,
  CODE_MEANINGS,
  checkMatrix,
  countActivities,
  DEFAULT_ACTIVITY_LABEL,
  DEFAULT_MATRIX_APPEARANCE,
  DEFAULT_MATRIX_LIMITS,
  DEFAULT_REFERENCE_LABEL,
  DEFAULT_RESPONSIBILITY_CODES,
  DEFAULT_SECTION_LABEL,
  DEFAULT_SECTIONS_LABEL,
  EMPTY_FILTERS,
  filterMatrix,
  findActivity,
  hasActiveFilters,
  MATRIX_OVERRIDE_KEYS,
  MATRIX_OVERRIDE_LABELS,
  normalizeResponsibilityMatrix,
  parseAppearance,
  parseResponsibilityMatrix,
  resolveAppearance,
  resolveFilters,
  roleBreakdown,
  roleGroups,
  summarizeMatrix,
  TITLE_WEIGHTS,
  TYPE_SCALES,
  validateResponsibilityMatrix,
} from "./model";
export type { FoundActivity, MatrixCheck, MatrixCheckKind, MatrixIssue, MatrixSummary, NormalizeResult } from "./model";
export { checkMatrixContrast, chipColors, codeColor, codeColors, matrixThemeToCssVars, paletteToMatrixTheme } from "./theme";
export type { ContrastCheck, MatrixThemeOptions } from "./theme";
export type {
  Activity,
  ActivityInput,
  Assignments,
  CellSlotProps,
  ChipShape,
  CodeMeaning,
  ColorScheme,
  Density,
  FieldRef,
  GridLines,
  MatrixFilters,
  MatrixOverrideKey,
  MatrixOverrides,
  NarrowView,
  ResponsibilityCode,
  ResponsibilityCodeInput,
  ResponsibilityMatrixAppearance,
  ResponsibilityMatrixData,
  ResponsibilityMatrixInput,
  ResponsibilityMatrixLimits,
  ResponsibilityMatrixSlots,
  ResponsibilityMatrixTheme,
  Role,
  RoleHeader,
  RoleInput,
  Section,
  SectionInput,
  TextSlotProps,
} from "./types";

// Core utilities a client needs to theme this component, re-exported so a
// client imports everything from this one package (works with npm, pnpm and
// yarn without installing @agile-infographics/core directly).
export { DEFAULT_PRIMARY, generatePalette, THEME_PRESETS } from "@agile-infographics/core";
export type { ThemePalette, ThemePreset } from "@agile-infographics/core";
