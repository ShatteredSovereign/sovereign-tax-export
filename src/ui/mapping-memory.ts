/**
 * Remembers account tax categories for each return type so a round trip restores them.
 */
import { suggestAccountCategories } from "../intake/suggest-map.js";
import { getTaxonomy } from "../taxonomy/index.js";
import type { EntityType } from "../types.js";
import type { WorkspaceSession } from "./session.js";

function memoryKey(accountNumber: string, accountName: string): string {
  return accountNumber + "\t" + accountName;
}

/** Stores the current account categories for one return type. */
export function rememberAccountCategories(session: WorkspaceSession, entityType: EntityType): void {
  const saved: Record<string, string> = {};
  for (const account of session.accounts) {
    if (account.category.trim().length === 0) continue;
    saved[memoryKey(account.accountNumber, account.accountName)] = account.category;
  }
  session.categoryMemory[entityType] = saved;
}

function rememberedCategory(session: WorkspaceSession, accountNumber: string, accountName: string): string {
  return session.categoryMemory[session.entityType]?.[memoryKey(accountNumber, accountName)] ?? "";
}

/** Restores remembered categories for the current return type, then suggests any that are still blank. */
export function restoreAccountCategories(session: WorkspaceSession): void {
  const allowed = new Set(getTaxonomy(session.taxYear, session.entityType).map((row) => row.category));
  const restored = session.accounts.map((account) => {
    const remembered = rememberedCategory(session, account.accountNumber, account.accountName);
    if (remembered.length > 0 && allowed.has(remembered)) return { ...account, category: remembered };
    if (allowed.has(account.category)) return account;
    return { ...account, category: "" };
  });
  session.accounts = [...suggestAccountCategories(restored, session.taxYear, session.entityType)];
}
