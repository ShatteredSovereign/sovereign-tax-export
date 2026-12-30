/**
 * Parsed CLI command union for sovereign-tax-export.
 */

import type { EntityType, Form8949TermFilter, TaxExportFormat, TaxYear } from "../types.js";
import type { DiagnoseCommand, K1ExportCommand, K1ImportCommand } from "./expansion-args.js";
import type { CheckUpdateNotesCommand, WhatsNewCommand } from "./notes-commands.js";

/** Parsed CLI command union. */
export type ParsedCommand =
  | { readonly kind: "help" }
  | { readonly kind: "version" }
  | CheckUpdateNotesCommand
  | WhatsNewCommand
  | { readonly kind: "update"; readonly json: boolean; readonly dryRun: boolean }
  | { readonly kind: "feedback"; readonly mode: "bug" | "feature" | "general"; readonly note?: string }
  | {
      readonly kind: "taxonomy";
      readonly taxYear: TaxYear;
      readonly entityType: EntityType;
      readonly json: boolean;
    }
  | {
      readonly kind: "validate";
      readonly inputPath: string;
      readonly verifySeal: boolean;
      readonly allowUnsealed: boolean;
      readonly pennyTolerance: boolean;
      readonly json: boolean;
    }
  | {
      readonly kind: "preview";
      readonly inputPath: string;
      readonly format: TaxExportFormat;
      readonly taxYear?: TaxYear;
      readonly entityType?: EntityType;
      readonly verifySeal: boolean;
      readonly allowUnsealed: boolean;
      readonly pennyTolerance: boolean;
      readonly skipBalanceSheet: boolean;
      readonly termFilter: Form8949TermFilter;
      readonly exportDate?: string;
      readonly rows: number;
      readonly json: boolean;
    }
  | {
      readonly kind: "export";
      readonly inputPath: string;
      readonly outputPath?: string;
      readonly manifestPath?: string;
      readonly storeDir?: string;
      readonly attestBy?: string;
      readonly attestRole?: string;
      readonly format: TaxExportFormat;
      readonly taxYear?: TaxYear;
      readonly entityType?: EntityType;
      readonly verifySeal: boolean;
      readonly allowUnsealed: boolean;
      readonly pennyTolerance: boolean;
      readonly skipBalanceSheet: boolean;
      readonly termFilter: Form8949TermFilter;
      readonly exportDate?: string;
      readonly json: boolean;
    }
  | DiagnoseCommand
  | K1ImportCommand
  | K1ExportCommand
  | {
      readonly kind: "ui";
      readonly port: number;
      readonly dataDir?: string;
    };
