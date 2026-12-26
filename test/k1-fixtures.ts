import type { ScheduleK1Package } from "../src/index.js";

export function makePartnershipK1(overrides: Partial<ScheduleK1Package> = {}): ScheduleK1Package {
  return {
    schemaVersion: "1.0",
    formType: "1065",
    taxYear: 2026,
    entityName: "Bayou Partners LLC",
    scheduleK: { "1": "200000", "4c": "40000", "19": "50000" },
    partners: [
      {
        recipientName: "Alice Partner",
        tinLast4: "1111",
        ownershipPercent: "60.00",
        profitPercent: "60.00",
        lossPercent: "60.00",
        capitalPercent: "60.00",
        boxes: { "1": "120000", "4c": "24000", "19": "30000" },
      },
      {
        recipientName: "Bob Partner",
        tinLast4: "2222",
        ownershipPercent: "40.00",
        profitPercent: "40.00",
        lossPercent: "40.00",
        capitalPercent: "40.00",
        boxes: { "1": "80000", "4c": "16000", "19": "20000" },
      },
    ],
    ...overrides,
  };
}

export function makeScorpK1(): ScheduleK1Package {
  return {
    schemaVersion: "1.0",
    formType: "1120-S",
    taxYear: 2026,
    entityName: "Delta S-Corp",
    scheduleK: { "1": "150000", "16d": "25000" },
    partners: [
      {
        recipientName: "Cara Shareholder",
        ownershipPercent: "70.00",
        boxes: { "1": "105000", "16d": "17500" },
      },
      {
        recipientName: "Drew Shareholder",
        ownershipPercent: "30.00",
        boxes: { "1": "45000", "16d": "7500" },
      },
    ],
  };
}

export const PARTNERSHIP_K1_CSV = [
  "formType,entityName,taxYear,recipientName,tinLast4,ownershipPercent,profitPercent,lossPercent,capitalPercent,boxCode,amountCents",
  "1065,Bayou Partners LLC,2026,__SCHEDULE_K__,,100.00,,,,1,200000",
  "1065,Bayou Partners LLC,2026,__SCHEDULE_K__,,100.00,,,,4c,40000",
  "1065,Bayou Partners LLC,2026,__SCHEDULE_K__,,100.00,,,,19,50000",
  "1065,Bayou Partners LLC,2026,Alice Partner,1111,60.00,60.00,60.00,60.00,1,120000",
  "1065,Bayou Partners LLC,2026,Alice Partner,1111,60.00,60.00,60.00,60.00,4c,24000",
  "1065,Bayou Partners LLC,2026,Alice Partner,1111,60.00,60.00,60.00,60.00,19,30000",
  "1065,Bayou Partners LLC,2026,Bob Partner,2222,40.00,40.00,40.00,40.00,1,80000",
  "1065,Bayou Partners LLC,2026,Bob Partner,2222,40.00,40.00,40.00,40.00,4c,16000",
  "1065,Bayou Partners LLC,2026,Bob Partner,2222,40.00,40.00,40.00,40.00,19,20000",
  "",
].join("\n");
