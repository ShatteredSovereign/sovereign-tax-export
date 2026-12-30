/**
 * Detects mapping rows a preparer added but never filled in.
 */
import type { IntakeAccount } from "./accounts.js";

function isBlankText(value: string): boolean {
  return value.trim().length === 0;
}

function isZeroAmount(cents: string): boolean {
  return cents === "0";
}

/** True when a row has no account identity, category, or amount. */
export function isBlankAccount(account: IntakeAccount): boolean {
  return (
    isBlankText(account.accountNumber) &&
    isBlankText(account.accountName) &&
    isBlankText(account.category) &&
    isZeroAmount(account.debitCents) &&
    isZeroAmount(account.creditCents)
  );
}

/** Drops fully blank rows so they cannot block review or export. */
export function withoutBlankAccounts(accounts: readonly IntakeAccount[]): IntakeAccount[] {
  return accounts.filter((account) => !isBlankAccount(account));
}

/** Counts mapping rows that still need review. */
export function filledAccountCount(accounts: readonly IntakeAccount[]): number {
  return withoutBlankAccounts(accounts).length;
}
