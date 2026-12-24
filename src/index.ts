/**
 * sovereign-tax-export: Zero-dependency TypeScript US tax-prep export adapters
 * consuming standardized TaxSummaryJson v1.0 documents.
 */
export type {
  AccountClass,
  CapitalDisposition,
  EntityType,
  ExportTieOut,
  Form1099Summary,
  Form1099Type,
  Form8949Box,
  Form8949TermFilter,
  HoldingTerm,
  NormalSide,
  TaxCategoryRollup,
  TaxExportFormat,
  TaxExportOptions,
  TaxExportResult,
  TaxSummaryAccountLine,
  TaxSummaryAjeItem,
  TaxSummaryEntity,
  TaxSummaryIntegrity,
  TaxSummaryJson,
  TaxSummaryTotals,
  TaxYear,
  ValidationOptions,
  ValidationResult,
} from "./types.js";
export {
  MAX_PENNY_TOLERANCE_CENTS,
  PACKAGE_VERSION,
  SUPPORTED_ENTITY_TYPES,
  SUPPORTED_EXPORT_FORMATS,
  SUPPORTED_TAX_YEARS,
  TAX_SUMMARY_SCHEMA_VERSION,
} from "./types.js";
export {
  TaxExportError,
  detectBookkeepingFormatHint,
  detectPdfInputHint,
  fail,
  type TaxExportErrorCode,
} from "./errors.js";
export {
  canonicalize,
  sealTaxSummary,
  sha256Hex,
  verifyTaxSummarySeal,
} from "./canonical.js";
export {
  absBigInt,
  assertSafeObjectKeys,
  escapeCsvNumeric,
  escapeCsvText,
  formatCents,
  neutralizeFormula,
  parseCents,
  safeJsonParse,
  sanitizeTxfText,
} from "./sanitize.js";
export { validateTaxSummary } from "./validate.js";
export {
  assertEntityType,
  assertTaxYear,
  getForm1099Mappings,
  getForm8949Mapping,
  getTaxYearMetadata,
  getTaxonomy,
  resolveForm1099Mapping,
  resolveTaxLine,
  type Form1099Mapping,
  type Form8949Mapping,
  type TaxLineMapping,
  type TaxYearMetadata,
} from "./taxonomy/index.js";
export { assertExportFormat, exportTaxSummary } from "./formats/dispatch.js";
export { renderTxf, type TxfAdapterOutput } from "./formats/txf.js";
export { renderTaxSuiteCsv, type CsvSuiteFormat, type CsvSuiteOutput } from "./formats/csv-suites.js";
export { renderUltraTaxXlsx, type XlsxAdapterOutput } from "./formats/xlsx.js";
export { renderForm8949Csv, type Form8949Output } from "./formats/form8949.js";
export {
  buildFeedbackUrl,
  formatFeedbackOutput,
  parseCliArgs,
  redactSensitiveText,
  runCheckUpdate,
  runCli,
  type CheckUpdateResult,
  type CliIo,
  type FetchLike,
  type ParsedCommand,
} from "./cli/index.js";
export {
  BUILD_AGE_HINT_DAYS,
  TOOL_RELEASE_DATE,
  applyUpdate,
  buildAgeDays,
  buildAgeHintLine,
  classifyInstallPath,
  detectInstallMode,
  detectLocalPackageManager,
  executeUpdateCommand,
  isAgeHintSuppressed,
  isGlobalInstall,
  parseIsoDateUtc,
  spawnTarget,
  upgradeCommandFor,
  type ApplyUpdateOptions,
  type BuildAgeHintInput,
  type CommandRunner,
  type InstallDetectInput,
  type InstallMode,
  type PackageManager,
  type UpdateCommandIo,
  type UpdateCommandOptions,
  type UpdateOutcome,
} from "./cli/index.js";
