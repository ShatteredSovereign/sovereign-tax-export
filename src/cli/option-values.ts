/**
 * CLI option-value parsers that fail closed with CLI_USAGE_ERROR.
 */

import { fail } from "../errors.js";
import { assertEntityType, assertTaxYear } from "../taxonomy/index.js";
import { SUPPORTED_ENTITY_TYPES, SUPPORTED_TAX_YEARS, type EntityType, type TaxYear } from "../types.js";

/** Parse a CLI `--tax-year` value. */
export function parseCliTaxYear(raw: string): TaxYear {
  const year = Number(raw);
  if (!Number.isInteger(year)) fail("CLI_USAGE_ERROR", "--tax-year must be an integer");
  try {
    return assertTaxYear(year);
  } catch {
    // intentional-fallback: taxonomy throws a domain error; CLI usage must exit 2.
    fail(
      "CLI_USAGE_ERROR",
      "Unsupported tax year " + raw + ". Supported tax years: " + SUPPORTED_TAX_YEARS.join(", "),
    );
  }
}

/** Parse a CLI `--entity-type` value. */
export function parseCliEntityType(raw: string): EntityType {
  try {
    return assertEntityType(raw);
  } catch {
    // intentional-fallback: taxonomy throws a domain error; CLI usage must exit 2.
    fail(
      "CLI_USAGE_ERROR",
      'Unsupported entity type "' + raw + '". Supported: ' + SUPPORTED_ENTITY_TYPES.join(", "),
    );
  }
}
