/**
 * Collects plain-language problems a CPA should fix before downloading an export.
 */
import { collectRoundTripDiagnostics } from "../diagnostics.js";
import { TaxExportError } from "../errors.js";
import { formatCents } from "../sanitize.js";
import type { EntityType, TaxExportFormat, TaxSummaryJson, TaxYear } from "../types.js";
import { validateTaxSummary } from "../validate.js";
import { verifyBalanceSheetInvariant } from "../gate.js";
import type { IntakeAccount } from "./accounts.js";
import { filledAccountCount, withoutBlankAccounts } from "./blank-row.js";

/** One review finding shown on the workspace. */
export interface ReviewProblem {
  readonly severity: "error" | "warning";
  readonly message: string;
}

function pushImbalance(problems: ReviewProblem[], debit: bigint, credit: bigint): void {
  if (debit === credit) return;
  const diff = debit > credit ? debit - credit : credit - debit;
  problems.push({
    severity: "error",
    message: "The trial balance is out of balance by $" + formatCents(diff) + ". Debits must equal credits.",
  });
}

/** Reviews mapped accounts before a TaxSummaryJson exists. */
export function reviewIntakeAccounts(accounts: readonly IntakeAccount[]): readonly ReviewProblem[] {
  const problems: ReviewProblem[] = [];
  const rows = withoutBlankAccounts(accounts);
  if (filledAccountCount(accounts) === 0) {
    problems.push({ severity: "error", message: "Add accounts from a spreadsheet or by hand." });
    return problems;
  }
  let debit = 0n;
  let credit = 0n;
  for (const account of rows) {
    debit += BigInt(account.debitCents);
    credit += BigInt(account.creditCents);
    if (account.category.trim().length === 0) {
      problems.push({
        severity: "error",
        message: "Account " + account.accountNumber + " " + account.accountName + " is not mapped to a tax category.",
      });
    }
  }
  pushImbalance(problems, debit, credit);
  return problems;
}

function catchValidation(doc: TaxSummaryJson, problems: ReviewProblem[]): void {
  try {
    validateTaxSummary(doc, { allowUnsealed: true });
  } catch (err: unknown) {
    const message = err instanceof TaxExportError ? err.message : "The tax summary could not be validated.";
    problems.push({ severity: "error", message });
  }
}

/** Reviews a built tax summary, including balance-sheet and mapping diagnostics. */
export function reviewTaxSummary(
  doc: TaxSummaryJson,
  taxYear: TaxYear,
  entityType: EntityType,
  format: TaxExportFormat,
): readonly ReviewProblem[] {
  const problems: ReviewProblem[] = [];
  catchValidation(doc, problems);
  const sheet = verifyBalanceSheetInvariant(doc.totals);
  if (!sheet.balanced) {
    problems.push({
      severity: "error",
      message: "Assets do not equal liabilities plus equity (and current-year income on an unclosed trial balance).",
    });
  }
  try {
    const diag = collectRoundTripDiagnostics(doc, { format, taxYear, entityType, allowUnsealed: true });
    for (const account of diag.unmappedAccounts) {
      problems.push({
        severity: "warning",
        message: "Account " + account.accountNumber + " " + account.accountName + " does not map to a tax line.",
      });
    }
    for (const error of diag.errors) problems.push({ severity: "error", message: error });
  } catch (err: unknown) {
    const message = err instanceof TaxExportError ? err.message : "Diagnostics could not be completed.";
    problems.push({ severity: "error", message });
  }
  return problems;
}
