/**
 * Working account rows used by the CPA mapping screen before a TaxSummaryJson is built.
 */
import type { AccountClass, NormalSide } from "../types.js";
import { formatDollarInput, parseDollarCents } from "./dollars.js";

/** One imported or hand-entered account before tax-category mapping. */
export interface IntakeAccount {
  readonly accountNumber: string;
  readonly accountName: string;
  readonly accountClass: AccountClass;
  readonly debitCents: string;
  readonly creditCents: string;
  readonly category: string;
}

const CLASS_SIDE: ReadonlyMap<AccountClass, NormalSide> = new Map([
  ["A", "D"],
  ["L", "C"],
  ["E", "C"],
  ["R", "C"],
  ["X", "D"],
]);

const CLASS_FROM_DIGIT: ReadonlyMap<string, AccountClass> = new Map([
  ["1", "A"],
  ["2", "L"],
  ["3", "E"],
  ["4", "R"],
]);

const LABEL_RULES: ReadonlyArray<readonly [AccountClass, readonly string[]]> = [
  ["A", ["asset", "a"]],
  ["L", ["liab", "l"]],
  ["E", ["equity", "capital", "e"]],
  ["R", ["income", "revenue", "sales", "r"]],
  ["X", ["exp", "cogs", "cost", "x"]],
];

function classFromLabel(label: string): AccountClass | undefined {
  if (label.length === 0) return undefined;
  for (const [accountClass, needles] of LABEL_RULES) {
    if (needles.some((needle) => label === needle || (needle.length > 1 && label.includes(needle)))) {
      return accountClass;
    }
  }
  return undefined;
}

/** Infers an account class from a type label or account number. */
export function inferAccountClass(rawClass: string, accountNumber: string): AccountClass {
  const fromLabel = classFromLabel(rawClass.trim().toLowerCase());
  if (fromLabel !== undefined) return fromLabel;
  return CLASS_FROM_DIGIT.get(accountNumber.trim().charAt(0)) ?? "X";
}

/** Normal balance side for an account class. */
export function normalSideFor(accountClass: AccountClass): NormalSide {
  return CLASS_SIDE.get(accountClass) ?? "D";
}

function centsOrZero(raw: string, field: string): bigint {
  return raw.trim().length === 0 ? 0n : parseDollarCents(raw, field);
}

/** Column amounts used to build debit and credit cents. */
export interface AmountColumns {
  readonly debitRaw: string;
  readonly creditRaw: string;
  readonly balanceRaw: string;
  readonly accountClass: AccountClass;
  readonly rowLabel: string;
}

/** Builds debit/credit cents from debit, credit, or a single balance column. */
export function amountsFromColumns(input: AmountColumns): { debitCents: string; creditCents: string } {
  if (input.debitRaw.length > 0 || input.creditRaw.length > 0) {
    return {
      debitCents: centsOrZero(input.debitRaw, input.rowLabel + " debit").toString(),
      creditCents: centsOrZero(input.creditRaw, input.rowLabel + " credit").toString(),
    };
  }
  const balance = centsOrZero(input.balanceRaw, input.rowLabel + " balance");
  const side = normalSideFor(input.accountClass);
  if (balance >= 0n) {
    return side === "D"
      ? { debitCents: balance.toString(), creditCents: "0" }
      : { debitCents: "0", creditCents: balance.toString() };
  }
  const abs = -balance;
  return side === "D"
    ? { debitCents: "0", creditCents: abs.toString() }
    : { debitCents: abs.toString(), creditCents: "0" };
}

/** Dollar display values for the mapping grid. */
export function accountDollarFields(account: IntakeAccount): { debit: string; credit: string } {
  return {
    debit: formatDollarInput(BigInt(account.debitCents)),
    credit: formatDollarInput(BigInt(account.creditCents)),
  };
}
