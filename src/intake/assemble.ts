/**
 * Builds an unsealed TaxSummaryJson v1.0 document from mapped intake accounts.
 */
import { fail } from "../errors.js";
import { formatCents } from "../sanitize.js";
import type {
  AccountClass,
  CapitalDisposition,
  EntityType,
  Form1041Completeness,
  Form990Completeness,
  ScheduleK1Summary,
  TaxCategoryRollup,
  TaxSummaryAccountLine,
  TaxSummaryJson,
  TaxYear,
} from "../types.js";
import { TAX_SUMMARY_SCHEMA_VERSION } from "../types.js";
import { normalSideFor, type IntakeAccount } from "./accounts.js";
import { withoutBlankAccounts } from "./blank-row.js";

/** Header fields collected on the workspace before export. */
export interface AssembleInput {
  readonly entityName: string;
  readonly taxYear: TaxYear;
  readonly entityType: EntityType;
  readonly accounts: readonly IntakeAccount[];
  readonly dispositions?: readonly CapitalDisposition[];
  readonly k1Summaries?: readonly ScheduleK1Summary[];
  readonly form990?: Form990Completeness;
  readonly form1041?: Form1041Completeness;
}

function netBalance(debit: bigint, credit: bigint, accountClass: AccountClass): bigint {
  return normalSideFor(accountClass) === "D" ? debit - credit : credit - debit;
}

function toLine(account: IntakeAccount): TaxSummaryAccountLine {
  if (account.accountNumber.trim().length === 0 || account.accountName.trim().length === 0) {
    fail("INVALID_INPUT", "Every account needs a number and a name");
  }
  const debit = BigInt(account.debitCents);
  const credit = BigInt(account.creditCents);
  const net = netBalance(debit, credit, account.accountClass);
  return {
    accountNumber: account.accountNumber.trim(),
    accountName: account.accountName.trim(),
    accountClass: account.accountClass,
    normalSide: normalSideFor(account.accountClass),
    debitCents: debit.toString(),
    creditCents: credit.toString(),
    netBalanceCents: net.toString(),
    netBalance: formatCents(net),
  };
}

function rollupFrom(category: string, lines: readonly TaxSummaryAccountLine[]): TaxCategoryRollup {
  let debit = 0n;
  let credit = 0n;
  let net = 0n;
  for (const line of lines) {
    debit += BigInt(line.debitCents);
    credit += BigInt(line.creditCents);
    net += BigInt(line.netBalanceCents);
  }
  const accountClass = lines[0]?.accountClass ?? "X";
  return {
    category,
    accountClass,
    debitCents: debit.toString(),
    creditCents: credit.toString(),
    netBalanceCents: net.toString(),
    netBalance: formatCents(net),
    accounts: lines,
  };
}

function classTotal(accounts: readonly IntakeAccount[], accountClass: AccountClass): bigint {
  let total = 0n;
  for (const account of accounts) {
    if (account.accountClass !== accountClass) continue;
    total += netBalance(BigInt(account.debitCents), BigInt(account.creditCents), accountClass);
  }
  return total;
}

function attachExtras(doc: TaxSummaryJson, input: AssembleInput): TaxSummaryJson {
  return {
    ...doc,
    ...(input.dispositions !== undefined && input.dispositions.length > 0 ? { dispositions: input.dispositions } : {}),
    ...(input.k1Summaries !== undefined && input.k1Summaries.length > 0 ? { k1Summaries: input.k1Summaries } : {}),
    ...(input.form990 !== undefined ? { form990: input.form990 } : {}),
    ...(input.form1041 !== undefined ? { form1041: input.form1041 } : {}),
  };
}

/** Assembles a balanced TaxSummaryJson from mapped accounts. Does not seal the document. */
export function assembleTaxSummary(input: AssembleInput): TaxSummaryJson {
  if (input.entityName.trim().length === 0) fail("INVALID_INPUT", "Enter the business name");
  const accounts = withoutBlankAccounts(input.accounts);
  if (accounts.length === 0) fail("INVALID_INPUT", "Add at least one account");
  const groups = new Map<string, TaxSummaryAccountLine[]>();
  let totalDebit = 0n;
  let totalCredit = 0n;
  for (const account of accounts) {
    if (account.category.trim().length === 0) {
      fail("INVALID_INPUT", "Map every account to a tax category before export");
    }
    const line = toLine(account);
    totalDebit += BigInt(line.debitCents);
    totalCredit += BigInt(line.creditCents);
    const list = groups.get(account.category) ?? [];
    list.push(line);
    groups.set(account.category, list);
  }
  const revenue = classTotal(accounts, "R");
  const expense = classTotal(accounts, "X");
  const netIncome = revenue - expense;
  const year = String(input.taxYear);
  return attachExtras({
    schemaVersion: TAX_SUMMARY_SCHEMA_VERSION,
    entity: { name: input.entityName.trim(), entityType: input.entityType },
    taxYear: input.taxYear,
    period: { startDate: year + "-01-01", endDate: year + "-12-31" },
    currency: "USD",
    balanced: totalDebit === totalCredit,
    totals: {
      totalDebitCents: totalDebit.toString(),
      totalCreditCents: totalCredit.toString(),
      totalAssetsCents: classTotal(accounts, "A").toString(),
      totalLiabilitiesCents: classTotal(accounts, "L").toString(),
      totalEquityCents: classTotal(accounts, "E").toString(),
      totalRevenueCents: revenue.toString(),
      totalExpenseCents: expense.toString(),
      netIncomeCents: netIncome.toString(),
      netIncome: formatCents(netIncome),
    },
    rollups: [...groups.entries()].map(([category, lines]) => rollupFrom(category, lines)),
    ajeSummary: { count: 0, totalDebitCents: "0", totalCreditCents: "0", entries: [] },
  }, input);
}
