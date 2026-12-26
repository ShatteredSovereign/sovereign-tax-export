/**
 * Entity-to-taxonomy loader registry for 2025/2026 IRS form tables.
 */
import type { EntityType } from "../types.js";
import { getForm1041Taxonomy } from "./form-1041.js";
import { getForm1065Taxonomy } from "./form-1065.js";
import { getForm1120Taxonomy } from "./form-1120.js";
import { getForm1120STaxonomy } from "./form-1120s.js";
import { getForm990Taxonomy } from "./form-990.js";
import { getScheduleCTaxonomy } from "./sch-c.js";
import { getScheduleETaxonomy } from "./sch-e.js";
import { getScheduleFTaxonomy } from "./sch-f.js";
import type { TaxLineMapping } from "./types.js";

const ENTITY_FORM_LABELS: ReadonlyMap<EntityType, string> = new Map([
  ["1040-sch-c", "1040 Sch C"],
  ["1040-sch-e", "1040 Sch E"],
  ["1040-sch-f", "1040 Sch F"],
  ["1120s", "1120-S"],
  ["1065", "1065"],
  ["1120", "1120"],
  ["1041", "1041"],
  ["990", "990"],
]);

const TAXONOMY_LOADERS: ReadonlyMap<EntityType, () => readonly TaxLineMapping[]> = new Map([
  ["1040-sch-c", getScheduleCTaxonomy],
  ["1040-sch-e", getScheduleETaxonomy],
  ["1040-sch-f", getScheduleFTaxonomy],
  ["1120s", getForm1120STaxonomy],
  ["1065", getForm1065Taxonomy],
  ["1120", getForm1120Taxonomy],
  ["1041", getForm1041Taxonomy],
  ["990", getForm990Taxonomy],
]);

/** Returns the IRS form label used when a category is unmapped. */
export function formLabelForEntity(entityType: EntityType): string {
  return ENTITY_FORM_LABELS.get(entityType) ?? "1065";
}

/** Loads the taxonomy table for an entity, or undefined when the entity is unknown. */
export function loadTaxonomyTable(entityType: EntityType): readonly TaxLineMapping[] | undefined {
  const loader = TAXONOMY_LOADERS.get(entityType);
  return loader === undefined ? undefined : loader();
}
