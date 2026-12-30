/**
 * sovereign-tax-export: Zero-dependency TypeScript US tax-prep export adapters
 * consuming standardized TaxSummaryJson v1.0 documents (standalone or via sovereign.module.v1).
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
  Form1041Completeness,
  Form1041EntityKind,
  Form990Completeness,
  FormW2Summary,
  HoldingTerm,
  NormalSide,
  ScheduleK1FormType,
  ScheduleK1Summary,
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
export { assertEin, assertSsn, assertTin, assertTinLast4 } from "./validate-tin.js";
export {
  computeForm1041DniCents,
  statutoryForm1041ExemptionCents,
  validateForm1041Completeness,
  validateForm990Completeness,
} from "./validate-completeness.js";
export {
  EXPORT_MANIFEST_SCHEMA_VERSION,
  buildExportManifest,
  buildReconciliationSummary,
  exportTaxSummaryWithGate,
  runPreExportGate,
  verifyBalanceSheetInvariant,
  verifyExportManifest,
  type BalanceSheetBasis,
  type BalanceSheetCheck,
  type ExportAttestation,
  type ExportAttestationInput,
  type ExportManifest,
  type Form1099Reconciliation,
  type GatedExportOptions,
  type GatedExportResult,
  type K1Reconciliation,
  type PreExportGateOptions,
  type PreExportVerification,
  type ReconciliationSummary,
  type W2Reconciliation,
} from "./gate.js";
export {
  SOVEREIGN_MODULE_CONTRACT,
  TAX_EXPORT_MODULE_CONTRACT_TAG,
  TAX_EXPORT_MODULE_ID,
  TAX_EXPORT_MODULE_MANIFEST,
  TAX_EXPORT_STORAGE_SUBDIR,
  createTaxExportModuleAdapter,
  resolveTaxExportStorageDir,
  type ContextSeatRole,
  type ModuleExportOptions,
  type ModuleExportResult,
  type SovereignModuleManifest,
  type SuiteContextPatch,
  type SuiteContextState,
  type TaxExportModuleAdapter,
} from "./module.js";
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
export { renderTxf, type TxfAdapterOutput, type TxfMemoLine, type TxfUnmappedLine } from "./formats/txf.js";
export { renderTaxSuiteCsv, type CsvSuiteFormat, type CsvSuiteOutput } from "./formats/csv-suites.js";
export { renderUltraTaxXlsx, type XlsxAdapterOutput } from "./formats/xlsx.js";
export { renderForm8949Csv, type Form8949Output } from "./formats/form8949.js";
export {
  getAdapterFieldWidths,
  truncateField,
  truncationWarning,
  type AdapterFieldWidths,
  type TruncatedFieldWarning,
} from "./formats/field-width.js";
export {
  assertDiagnosticsTieOut,
  collectRoundTripDiagnostics,
  type DiagnosticsOptions,
  type RoundTripDiagnostics,
  type ScheduleLTieOut,
  type UnmappedAccountDiagnostic,
} from "./diagnostics.js";
export {
  assertK1CrossFoot,
  assertK1FormType,
  assertGuaranteedPaymentCrossFoot,
  crossFootScheduleK1,
  exportScheduleK1,
  getK1BoxCatalog,
  guaranteedPaymentTxfCents,
  selectK1TxfEntries,
  assertK1IoFormat,
  importScheduleK1,
  parseK1Cents,
  summarizeK1Package,
  parseK1Csv,
  parsePercentTenThousandths,
  resolveK1Box,
  K1_PACKAGE_SCHEMA_VERSION,
  type K1BoxMapping,
  type K1BoxMismatch,
  type K1CrossFootResult,
  type K1ExportResult,
  type K1IoFormat,
  type K1Recipient,
  type K1TxfEntry,
  type ScheduleK1Package,
} from "./k1/index.js";
export {
  parseDollarCents,
  formatDollarInput,
  parseCsvTable,
  parseXlsxTable,
  loadUploadedSheet,
  parseTrialBalanceTable,
  parseTransactionTable,
  suggestAccountCategories,
  assembleTaxSummary,
  reviewIntakeAccounts,
  reviewTaxSummary,
  listWorkingFormats,
  inferAccountClass,
  amountsFromColumns,
  accountDollarFields,
  type IntakeAccount,
  type AssembleInput,
  type ReviewProblem,
  type AvailableFormat,
  type LoadedSheet,
  type SheetTable,
} from "./intake/index.js";
export { startTaxExportUi, closeActiveTaxExportUi, workspaceListenUrl, isWorkspaceLoopback, resolveWorkspacePort, type TaxExportUiHandle } from "./ui/start.js";
export {
  computeChangelogDelta,
  changelogDeltaHasNotes,
  type ChangelogDelta,
} from "./changelog/delta.js";
export { parseChangelogMarkdown, type ChangelogRelease, type ChangelogGroup } from "./changelog/parse.js";
export { formatChangelogDelta, formatChangelogDeltaJson } from "./changelog/format.js";
export { compareSemver, normalizeVersion } from "./changelog/semver.js";
export { SOVEREIGN_CROWN_SVG, formatPreviewJson, formatPreviewText } from "./cli/preview.js";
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
