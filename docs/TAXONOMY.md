# IRS line codes and TXF v042 reference numbers

This catalog documents the 2025/2026 taxonomies added for Form 1041, Form 990, Schedule E, and Schedule F. Amounts stay in integer cents. TXF v042 reference numbers come from the official TXF v042 tables.

## TXF v042 coverage notes

- Schedule E and Schedule F use official TXF v042 reference numbers.
- Schedule C, Schedule E, and Schedule F balance-sheet rows are intentional `Memo-*` lines with `txfRef` `0` and `memoOnly: true`. TXF tracks them in `memoLines` / `skippedMemoCount` and does not flip `balanced` when the trial balance ties out.
- TXF v042 assigns **no** Form 1041 or Form 990 reference numbers. Those rows use `txfRef` `0`. Non-zero amounts on those lines are tracked as unmapped TXF lines and force `balanced: false`.
- TXF v042 assigns **no** Schedule E or Schedule F depreciation reference. Those rows use `txfRef` `0` and are never silently dropped behind a balanced TXF tie-out.
- Form 1065 Schedule K-1 box TXF refs use the official TXF v042 K-1 worksheet numbers where assigned.
- Form 1120-S Schedule K-1 boxes never reuse Form 1065 K-1 TXF refs; those boxes use `txfRef` `0`.
- Form 1065 guaranteed payments map TXF ref `455` only from box `4c` (or from `4a + 4b` when `4c` is absent). Boxes `4a` and `4b` use `txfRef` `0` so guaranteed payments are never double-counted.

## Form 1040 Schedule E

| Category | IRS line | TXF v042 |
|---|---|---|
| `income.rents` / `income_statement.revenue` | Line 3 Rents received | 326 |
| `income.royalties` | Line 4 Royalties received | 327 |
| `expense.advertising` | Line 5 Advertising | 328 |
| `expense.car_truck` / `expense.auto_travel` | Line 6 Auto and travel | 329 |
| `expense.cleaning` | Line 7 Cleaning and maintenance | 330 |
| `expense.commissions` | Line 8 Commissions | 331 |
| `expense.insurance` | Line 9 Insurance | 332 |
| `expense.legal_professional` | Line 10 Legal and other professional fees | 333 |
| `expense.management` | Line 11 Management fees | 502 |
| `expense.mortgage_interest` | Line 12 Mortgage interest | 334 |
| `expense.interest` | Line 13 Other interest | 335 |
| `expense.repairs` | Line 14 Repairs | 336 |
| `expense.supplies` | Line 15 Supplies | 337 |
| `expense.taxes_licenses` | Line 16 Taxes | 338 |
| `expense.utilities` | Line 17 Utilities | 339 |
| `expense.depreciation` | Line 18 Depreciation or depletion | 0 (no TXF v042 ref) |
| `expense.wages` | Line 19 Other (wages paid) | 340 |
| `income_statement.expenses` | Line 19 Other expenses | 341 |
| `income.k1_passthrough` | Line 28 Partnership / S corporation income | 448 |

## Form 1040 Schedule F

| Category | IRS line | TXF v042 |
|---|---|---|
| `income.resale` | Line 1a Sales of resale livestock/items | 369 |
| `income_statement.cogs` | Line 1b Cost of resale livestock/items | 378 |
| `income.raised` / `income_statement.revenue` | Line 2 Sales of raised products | 368 |
| `income.coop` | Line 3a Cooperative distributions | 371 |
| `income.ag_program` | Line 4a Agricultural program payments | 372 |
| `income.ccc_loan` | Line 5a CCC loans under election | 373 |
| `income.crop_insurance` | Line 6 Crop insurance proceeds | 375 |
| `income.custom_hire` | Line 7 Custom hire income | 370 |
| `income_statement.other_income` | Line 8 Other farm income | 377 |
| `expense.car_truck` | Line 10 Car and truck | 543 |
| `expense.chemicals` | Line 11 Chemicals | 366 |
| `expense.conservation` | Line 12 Conservation | 362 |
| `expense.custom_hire` | Line 13 Custom hire | 367 |
| `expense.depreciation` | Line 14 Depreciation and section 179 | 0 (no TXF v042 ref) |
| `expense.employee_benefits` | Line 15 Employee benefit programs | 364 |
| `expense.feed` | Line 16 Feed | 350 |
| `expense.fertilizer` | Line 17 Fertilizers and lime | 352 |
| `expense.freight` | Line 18 Freight and trucking | 361 |
| `expense.fuel` | Line 19 Gasoline, fuel, and oil | 356 |
| `expense.insurance` | Line 20 Insurance (other than health) | 359 |
| `expense.mortgage_interest` | Line 21a Mortgage interest | 346 |
| `expense.interest` | Line 21b Other interest | 347 |
| `expense.wages` | Line 22 Labor hired | 344 |
| `expense.pension` | Line 23 Pension and profit-sharing | 363 |
| `expense.rent_equipment` | Line 24a Rent: vehicles, machinery, equipment | 349 |
| `expense.rent` | Line 24b Rent: other | 348 |
| `expense.repairs` | Line 25 Repairs and maintenance | 345 |
| `expense.seeds` | Line 26 Seeds and plants | 351 |
| `expense.storage` | Line 27 Storage and warehousing | 357 |
| `expense.supplies` | Line 28 Supplies | 353 |
| `expense.taxes_licenses` | Line 29 Taxes | 358 |
| `expense.utilities` | Line 30 Utilities | 360 |
| `expense.veterinary` | Line 31 Veterinary, breeding, and medicine | 355 |
| `income_statement.expenses` | Line 32 Other expenses | 365 |

## Form 1041

TXF v042 ref is `0` for every Form 1041 line.

| Category | IRS line |
|---|---|
| `income.interest` | Line 1 Interest income |
| `income.dividends` | Line 2a Total ordinary dividends |
| `income.business` | Line 3 Business income or (loss) |
| `income.capital_gain` | Line 4 Capital gain or (loss) |
| `income.rents_royalties_passthrough` | Line 5 Rents, royalties, partnerships, estates and trusts |
| `income.farm` | Line 6 Farm income or (loss) |
| `income.ordinary_gain` | Line 7 Ordinary gain or (loss) |
| `income.other` / `income_statement.revenue` / `income_statement.other_income` | Line 8 Other income |
| `expense.interest` | Line 10 Interest |
| `expense.taxes_licenses` | Line 11 Taxes |
| `expense.fiduciary_fees` | Line 12 Fiduciary fees |
| `expense.charitable` | Line 13 Charitable deduction |
| `expense.legal_professional` | Line 14 Attorney, accountant, and return preparer fees |
| `expense.other` / `income_statement.expenses` | Line 15a Other deductions not subject to the 2% floor |
| `expense.nol` | Line 15b Net operating loss deduction |
| `deduction.distribution` | Line 18 Income distribution deduction |
| `deduction.exemption` | Line 20 Exemption (`$600` estate / `$300` simple trust / `$100` complex trust) |
| `income.dni` | Schedule B Line 8 Distributable net income |

## Form 990

TXF v042 ref is `0` for every Form 990 line.

| Category | IRS line |
|---|---|
| `income.contributions` | Part VIII Line 1h Contributions, gifts, grants |
| `income.program_service` / `income_statement.revenue` | Part VIII Line 2g Program service revenue |
| `income.investment` | Part VIII Line 3 Investment income |
| `income.bond_proceeds` | Part VIII Line 4 Tax-exempt bond proceeds income |
| `income.royalties` | Part VIII Line 5 Royalties |
| `income.rents` | Part VIII Line 6a Gross rents |
| `income.asset_sales` | Part VIII Line 7a Sales of assets other than inventory |
| `income.fundraising` | Part VIII Line 8a Fundraising events |
| `income.gaming` | Part VIII Line 9a Gaming |
| `income.inventory_sales` | Part VIII Line 10a Inventory sales |
| `income.other` / `income_statement.other_income` | Part VIII Line 11e Other revenue |
| `expense.officer_compensation` | Part IX Line 5 Officer compensation |
| `expense.wages` | Part IX Line 7 Other salaries and wages |
| `expense.legal_professional` | Part IX Line 11 Fees for services |
| `expense.advertising` | Part IX Line 12 Advertising and promotion |
| `expense.office` | Part IX Line 13 Office expenses |
| `expense.occupancy` | Part IX Line 16 Occupancy |
| `expense.travel` | Part IX Line 17 Travel |
| `expense.interest` | Part IX Line 20 Interest |
| `expense.depreciation` | Part IX Line 22 Depreciation, depletion, amortization |
| `income_statement.expenses` | Part IX Line 24e Other expenses |
| `balance_sheet.assets` | Part X Line 16 Total assets |
| `balance_sheet.liabilities` | Part X Line 26 Total liabilities |
| `expense.program_services` | Part IX Line 25 Col B Program service expenses |
| `expense.management_general` | Part IX Line 25 Col C Management and general expenses |
| `expense.fundraising_expense` | Part IX Line 25 Col D Fundraising expenses |
| `balance_sheet.net_assets_without_donor_restrictions` | Part X Line 27 Net assets without donor restrictions |
| `balance_sheet.net_assets_with_donor_restrictions` | Part X Line 28 Net assets with donor restrictions |
| `balance_sheet.equity` | Part X Line 32 Total net assets or fund balances |

## Schedule K-1 TXF v042 refs

Form 1065 K-1 boxes use official TXF v042 K-1 worksheet refs where assigned. Form 1120-S K-1 boxes never reuse those Form 1065 refs. Form 1041 K-1 boxes have no TXF v042 refs. Boxes with no TXF v042 ref use `0`.

| 1065 box | 1120-S box | 1041 box | Description | 1065 TXF v042 |
|---|---|---|---|---|
| 1 | 1 | 6 | Ordinary business income (loss) | 448 |
| 2 | 2 | 7 | Net rental real estate income (loss) | 449 |
| 3 | 3 | 8 | Other net rental income (loss) | 450 |
| 4c | — | — | Total guaranteed payments | 455 |
| 4a / 4b | — | — | Guaranteed payments for services / capital | 0 (rolled into 4c) |
| 5 | 4 | 1 | Interest income | 451 |
| 6a | 5a | 2a | Ordinary dividends | 452 |
| 6b | 5b | 2b | Qualified dividends | 0 |
| 7 | 6 | — | Royalties | 527 |
| 8 | 7 | 3 | Net short-term capital gain (loss) | 453 |
| 9a | 8a | 4a | Net long-term capital gain (loss) | 454 |
| 10 | 9 | — | Net section 1231 gain (loss) | 456 |
| 11 | 10 | 5 | Other income (loss) | 676 |
| 12 | 11 | — | Section 179 deduction | 0 |
| 13 | 12 | 9 | Other / directly apportioned deductions | 0 |
| 14 | — | — | Self-employment earnings (loss) | 0 |
| 18 | 16 | — | Tax-exempt income and nondeductible expenses | 528 |
| 19 | 16d | — | Distributions | 0 |
| 20Z | 17V | — | Section 199A qualified business income | 0 |

## Adapter field widths

| Adapter | Account | Description / payee |
|---|---|---|
| TXF v042 | 20 | 80 |
| UltraTax CS CSV/XLSX | 20 | 40 |
| CCH Axcess / ProSystem fx | 15 | 40 |
| Lacerte | 10 | 30 |
| ProConnect | 20 | 40 |
| Drake Tax | 10 | 30 |
| TaxAct | 20 | 40 |
| Form 8949 CSV | 20 | 80 |

Truncation is reported by `diagnose` and never applied to amounts.
