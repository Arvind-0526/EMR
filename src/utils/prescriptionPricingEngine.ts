import type {
  PharmacyInventoryItem,
  PharmacyMedicineNote,
  PrescriptionItem,
  PrescriptionLinePricing,
  PricingRuleTag,
} from '../types/emr';
export type { PricingRuleTag };
import { isValidCalendarDate } from './timezone';

export const FREE_BUYING_LIMIT = 2.0;
const FREE_BUYING_LIMIT_CENTS = 200;

export const REQUIRED_INVENTORY_CSV_HEADERS = [
  'medicine_code',
  'medicine_name',
  'generic_name',
  'category',
  'unit_type',
  'batch_number',
  'expiry_date',
  'available_stock',
  'buying_cost',
  'retail_price',
  'snapshot_date',
] as const;

export interface CsvInventoryRowPreview {
  rowNumber: number;
  medicineCode: string;
  medicineName: string;
  genericName: string;
  category: string;
  unitType: string;
  batchNumber: string;
  expiryDate: string;
  availableStock: number;
  buyingCost: number;
  retailPrice: number;
  snapshotDate: string;
  isValid: boolean;
  isExpired: boolean;
  isOutOfStock: boolean;
  errors: string[];
  warnings: string[];
}

export interface CsvInventoryParseResult {
  headersValid: boolean;
  missingHeaders: string[];
  headerError?: string;
  totalRows: number;
  validRowsCount: number;
  activeSellableCount: number;
  warningRowsCount: number;
  errorRowsCount: number;
  snapshotDate: string;
  rows: CsvInventoryRowPreview[];
}

function toCents(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Parses a single RFC-4180 CSV line supporting quoted fields and escaped quotes ("").
 */
function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses and validates a Billing Software stock snapshot CSV.
 */
export function parseAndValidateInventoryCsv(
  csvText: string,
  todayYmd: string
): CsvInventoryParseResult {
  const cleaned = (csvText || '').replace(/^\uFEFF/, '');
  const rawLines = cleaned
    .split(/\r\n|\n|\r/)
    .filter((line) => line.trim().length > 0);

  if (rawLines.length === 0) {
    return {
      headersValid: false,
      missingHeaders: [...REQUIRED_INVENTORY_CSV_HEADERS],
      headerError: 'CSV file is empty.',
      totalRows: 0,
      validRowsCount: 0,
      activeSellableCount: 0,
      warningRowsCount: 0,
      errorRowsCount: 0,
      snapshotDate: todayYmd,
      rows: [],
    };
  }

  const rawHeaders = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase().trim());
  const headerIndex = new Map<string, number>();
  rawHeaders.forEach((h, idx) => {
    if (!headerIndex.has(h)) headerIndex.set(h, idx);
  });

  const missingHeaders = REQUIRED_INVENTORY_CSV_HEADERS.filter(
    (req) => !headerIndex.has(req)
  );

  if (missingHeaders.length > 0) {
    return {
      headersValid: false,
      missingHeaders: [...missingHeaders],
      headerError: `Missing required CSV header(s): ${missingHeaders.join(', ')}`,
      totalRows: Math.max(0, rawLines.length - 1),
      validRowsCount: 0,
      activeSellableCount: 0,
      warningRowsCount: 0,
      errorRowsCount: Math.max(0, rawLines.length - 1),
      snapshotDate: todayYmd,
      rows: [],
    };
  }

  const rows: CsvInventoryRowPreview[] = [];
  const seenBatchKeys = new Map<string, number>();
  let latestSnapshotDate = '';

  for (let lineIdx = 1; lineIdx < rawLines.length; lineIdx += 1) {
    const cells = parseCsvLine(rawLines[lineIdx]);
    const getCell = (col: (typeof REQUIRED_INVENTORY_CSV_HEADERS)[number]): string => {
      const idx = headerIndex.get(col);
      return idx !== undefined ? (cells[idx] ?? '').trim() : '';
    };

    const medicineCode = getCell('medicine_code');
    const medicineName = getCell('medicine_name');
    const genericName = getCell('generic_name');
    const category = getCell('category') || 'General';
    const unitType = getCell('unit_type') || 'units';
    const batchNumber = getCell('batch_number');
    const expiryDate = getCell('expiry_date');
    const stockRaw = getCell('available_stock');
    const buyingRaw = getCell('buying_cost');
    const retailRaw = getCell('retail_price');
    const snapshotDate = getCell('snapshot_date') || todayYmd;

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!medicineCode) errors.push('Missing medicine_code');
    if (!medicineName) errors.push('Missing medicine_name');
    if (!batchNumber) errors.push('Missing batch_number');
    if (!unitType) errors.push('Missing unit_type');

    if (medicineCode && batchNumber) {
      const batchKey = `${medicineCode.toUpperCase()}||${batchNumber.toUpperCase()}`;
      const firstRow = seenBatchKeys.get(batchKey);
      if (firstRow !== undefined) {
        errors.push(`Duplicate medicine_code + batch_number in CSV (matches row #${firstRow})`);
      } else {
        seenBatchKeys.set(batchKey, lineIdx + 1);
      }
    }

    if (!isValidCalendarDate(expiryDate)) {
      errors.push(`Invalid expiry_date (${expiryDate || 'blank'}; expected YYYY-MM-DD)`);
    }
    if (!isValidCalendarDate(snapshotDate)) {
      errors.push(`Invalid snapshot_date (${snapshotDate}; expected YYYY-MM-DD)`);
    } else {
      latestSnapshotDate = snapshotDate;
    }

    const availableStock = Number(stockRaw);
    if (stockRaw === '' || !Number.isFinite(availableStock) || availableStock < 0) {
      errors.push(`Invalid available_stock (${stockRaw || 'blank'}; must be >= 0)`);
    }

    const buyingCost = Number(buyingRaw);
    if (buyingRaw === '' || !Number.isFinite(buyingCost) || buyingCost < 0) {
      errors.push(`Invalid buying_cost (${buyingRaw || 'blank'}; must be >= 0)`);
    }

    const retailPrice = Number(retailRaw);
    if (retailRaw === '' || !Number.isFinite(retailPrice) || retailPrice < 0) {
      errors.push(`Invalid retail_price (${retailRaw || 'blank'}; must be >= 0)`);
    }

    const isExpired = isValidCalendarDate(expiryDate) && expiryDate < todayYmd;
    const isOutOfStock = Number.isFinite(availableStock) && availableStock <= 0;

    if (isExpired) {
      warnings.push(`Expired on ${expiryDate}`);
    }
    if (isOutOfStock) {
      warnings.push('Zero / Out of stock (<= 0)');
    }

    rows.push({
      rowNumber: lineIdx + 1,
      medicineCode,
      medicineName,
      genericName,
      category,
      unitType,
      batchNumber,
      expiryDate,
      availableStock: Number.isFinite(availableStock) ? availableStock : 0,
      buyingCost: Number.isFinite(buyingCost) ? fromCents(toCents(buyingCost)) : 0,
      retailPrice: Number.isFinite(retailPrice) ? fromCents(toCents(retailPrice)) : 0,
      snapshotDate,
      isValid: errors.length === 0,
      isExpired,
      isOutOfStock,
      errors,
      warnings,
    });
  }

  const validRowsCount = rows.filter((r) => r.isValid).length;
  const warningRowsCount = rows.filter(
    (r) => r.isValid && (r.isExpired || r.isOutOfStock)
  ).length;
  const activeSellableCount = rows.filter(
    (r) => r.isValid && !r.isExpired && !r.isOutOfStock
  ).length;
  const errorRowsCount = rows.filter((r) => !r.isValid).length;

  return {
    headersValid: true,
    missingHeaders: [],
    totalRows: rows.length,
    validRowsCount,
    activeSellableCount,
    warningRowsCount,
    errorRowsCount,
    snapshotDate: latestSnapshotDate || todayYmd,
    rows,
  };
}

/**
 * Extracts a numeric unit count from a PrescriptionItem's prescribedQtyNum, quantity string, or dosage.
 */
export function parsePrescribedUnitCount(
  item: Pick<PrescriptionItem, 'prescribedQtyNum' | 'quantity' | 'dosage'>
): number {
  if (
    typeof item.prescribedQtyNum === 'number' &&
    Number.isFinite(item.prescribedQtyNum) &&
    item.prescribedQtyNum >= 0
  ) {
    return item.prescribedQtyNum;
  }

  const raw = (item.quantity || '').trim();
  if (raw) {
    const match = /^(\d+(?:\.\d+)?)/.exec(raw);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }

  const doseRaw = (item.dosage || '')
    .trim()
    .replace(/½/g, '0.5')
    .replace(/¼/g, '0.25');
  const doseMatch = /^(\d+(?:\.\d+)?)/.exec(doseRaw);
  if (doseMatch) {
    const d = Number(doseMatch[1]);
    if (Number.isFinite(d) && d > 0) return d;
  }

  return 1;
}

export interface PricingEngineLineInput {
  medicineCode: string;
  medicineName: string;
  genericName?: string;
  batchNumber: string;
  unitType: string;
  prescribedQty: number;
  buyingCost: number;
  retailUnitPrice: number;
}

export interface PrescriptionPricingSummary {
  lines: PrescriptionLinePricing[];
  freeBuyingLimit: number;
  freeAllowanceUsedBuyingCost: number;
  remainingFreeQuota: number;
  totalRetailValue: number;
  totalDiscountSubsidy: number;
  netAmountPayable: number;
}

/**
 * Evaluates a patient's prescribed medicines strictly in order under the 4 pricing rules:
 *  - Rule 1: Only 1st unit per medicine eligible for $2.00 buying-cost free pool if buyingCost <= 2.00 and buyingCost <= remainingQuota.
 *  - Rule 2: Additional units (2nd+) of same medicine charged at 50% OFF RETAIL.
 *  - Rule 3: New medicines after $2.00 quota is exhausted (or remainingQuota < buyingCost) charged at 50% OFF RETAIL.
 *  - Rule 4: Medicines with buyingCost > $2.00 excluded from both free pool and 50% discount -> 100% FULL PRICE.
 */
export function calculatePrescriptionPricing(
  items: PricingEngineLineInput[]
): PrescriptionPricingSummary {
  let remainingQuotaCents = FREE_BUYING_LIMIT_CENTS;
  let totalRetailCents = 0;
  let totalPayableCents = 0;

  const lines: PrescriptionLinePricing[] = items.map((item) => {
    const qty =
      typeof item.prescribedQty === 'number' &&
        Number.isFinite(item.prescribedQty) &&
        item.prescribedQty > 0
        ? item.prescribedQty
        : 0;

    const buyingCents = toCents(item.buyingCost);
    const retailCents = toCents(item.retailUnitPrice);
    const lineRetailCents = Math.round(qty * retailCents);

    let freeUnitsCount = 0;
    let discountedUnitsCount = 0;
    let fullPriceUnitsCount = 0;
    let freeBuyingCostUsedCents = 0;
    let linePayableCents = 0;
    let primaryTag: PricingRuleTag = 'FULL PRICE';
    let unitBreakdown = '';

    if (qty <= 0) {
      unitBreakdown = '0 units prescribed';
    } else if (buyingCents > FREE_BUYING_LIMIT_CENTS) {
      // Rule 4: Single-unit buying cost > $2.00 -> excluded from free pool & 50% discount
      fullPriceUnitsCount = qty;
      linePayableCents = lineRetailCents;
      primaryTag = 'FULL PRICE';
      unitBreakdown = `${qty} × $${fromCents(retailCents).toFixed(2)} = $${fromCents(
        linePayableCents
      ).toFixed(2)} (FULL PRICE)`;
    } else {
      // buying_cost <= $2.00
      const firstUnitCount = Math.min(1, qty);
      const additionalUnitsCount = Math.max(0, qty - firstUnitCount);
      const firstUnitBuyingUsedCents = Math.round(firstUnitCount * buyingCents);

      if (firstUnitCount > 0 && buyingCents <= remainingQuotaCents) {
        // Rule 1: 1st unit enters $2.00 free allowance pool
        freeUnitsCount = firstUnitCount;
        freeBuyingCostUsedCents = firstUnitBuyingUsedCents;
        remainingQuotaCents -= freeBuyingCostUsedCents;

        // Rule 2: 2nd+ units of the same medicine charged at 50% of retail price
        discountedUnitsCount = additionalUnitsCount;
        const discountedUnitPriceCents = retailCents * 0.5;
        linePayableCents = Math.round(discountedUnitsCount * discountedUnitPriceCents);

        primaryTag = 'FREE ($2.00 Rule)';
        if (additionalUnitsCount > 0) {
          unitBreakdown = `${firstUnitCount} FREE ($2.00 Rule) + ${additionalUnitsCount} @ 50% OFF RETAIL ($${fromCents(
            Math.round(discountedUnitPriceCents)
          ).toFixed(2)} ea)`;
        } else {
          unitBreakdown = `${firstUnitCount} × $0.00 (FREE $2.00 Rule · Cost $${fromCents(
            freeBuyingCostUsedCents
          ).toFixed(2)})`;
        }
      } else {
        // Rule 3: Free quota exhausted or insufficient for buying_cost -> 50% off retail on all units
        discountedUnitsCount = qty;
        const discountedUnitPriceCents = retailCents * 0.5;
        linePayableCents = Math.round(qty * discountedUnitPriceCents);
        primaryTag = '50% OFF RETAIL';
        unitBreakdown = `${qty} × $${fromCents(Math.round(discountedUnitPriceCents)).toFixed(
          2
        )} (50% OFF RETAIL)`;
      }
    }

    const lineDiscountCents = Math.max(0, lineRetailCents - linePayableCents);
    const patientUnitPrice = qty > 0 ? fromCents(Math.round(linePayableCents / qty)) : 0;

    totalRetailCents += lineRetailCents;
    totalPayableCents += linePayableCents;

    return {
      medicineCode: item.medicineCode,
      medicineName: item.medicineName,
      genericName: item.genericName,
      batchNumber: item.batchNumber,
      unitType: item.unitType,
      prescribedQty: qty,
      buyingCost: fromCents(buyingCents),
      retailUnitPrice: fromCents(retailCents),
      freeUnitsCount,
      discountedUnitsCount,
      fullPriceUnitsCount,
      freeBuyingCostUsed: fromCents(freeBuyingCostUsedCents),
      patientUnitPrice,
      linePayableTotal: fromCents(linePayableCents),
      lineRetailTotal: fromCents(lineRetailCents),
      lineDiscountTotal: fromCents(lineDiscountCents),
      primaryTag,
      unitBreakdown,
    };
  });

  return {
    lines,
    freeBuyingLimit: FREE_BUYING_LIMIT,
    freeAllowanceUsedBuyingCost: fromCents(FREE_BUYING_LIMIT_CENTS - remainingQuotaCents),
    remainingFreeQuota: fromCents(remainingQuotaCents),
    totalRetailValue: fromCents(totalRetailCents),
    totalDiscountSubsidy: fromCents(Math.max(0, totalRetailCents - totalPayableCents)),
    netAmountPayable: fromCents(totalPayableCents),
  };
}

/**
 * Computes eligibility tag for the NEXT candidate medicine given remaining free quota.
 */
export function previewCandidateEligibility(
  buyingCost: number,
  remainingFreeQuota: number
): PricingRuleTag {
  const buyingCents = toCents(buyingCost);
  const quotaCents = toCents(remainingFreeQuota);
  if (buyingCents > FREE_BUYING_LIMIT_CENTS) return 'FULL PRICE';
  if (buyingCents <= quotaCents) return 'FREE ($2.00 Rule)';
  return '50% OFF RETAIL';
}

/**
 * Selects earliest non-expired batch with stock > 0 (FEFO). Falls back to earliest non-expired batch,
 * or earliest batch overall if all are expired so UI can show expired/out-of-stock warning.
 */
export function selectBestBatchForMedicine(
  batches: PharmacyInventoryItem[],
  todayYmd: string
): PharmacyInventoryItem | undefined {
  if (!batches || batches.length === 0) return undefined;
  const sorted = [...batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const nonExpiredInStock = sorted.find(
    (b) => b.expiryDate >= todayYmd && b.availableStock > 0
  );
  if (nonExpiredInStock) return nonExpiredInStock;
  const nonExpired = sorted.find((b) => b.expiryDate >= todayYmd);
  if (nonExpired) return nonExpired;
  return sorted[0];
}

export interface GroupedMedicineInventory {
  key: string;
  medicineCode: string;
  medicineName: string;
  genericName: string;
  category: string;
  unitType: string;
  bestBatch: PharmacyInventoryItem;
  allBatches: PharmacyInventoryItem[];
  totalAvailableStock: number; // sum of non-expired batches
}

export function groupInventoryByMedicine(
  inventory: PharmacyInventoryItem[],
  todayYmd: string
): GroupedMedicineInventory[] {
  const byMed = new Map<string, PharmacyInventoryItem[]>();
  inventory.forEach((item) => {
    const key = (item.medicineCode || item.medicineName).trim().toLowerCase();
    const list = byMed.get(key) || [];
    list.push(item);
    byMed.set(key, list);
  });

  const grouped: GroupedMedicineInventory[] = [];
  byMed.forEach((batches, key) => {
    const bestBatch = selectBestBatchForMedicine(batches, todayYmd);
    if (!bestBatch) return;
    const totalAvailableStock = batches
      .filter((b) => b.expiryDate >= todayYmd && b.availableStock > 0)
      .reduce((acc, b) => acc + b.availableStock, 0);

    grouped.push({
      key,
      medicineCode: bestBatch.medicineCode,
      medicineName: bestBatch.medicineName,
      genericName: bestBatch.genericName,
      category: bestBatch.category,
      unitType: bestBatch.unitType,
      bestBatch,
      allBatches: [...batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
      totalAvailableStock,
    });
  });

  return grouped.sort((a, b) => a.medicineName.localeCompare(b.medicineName));
}

export function formatUsd(amount: number): string {
  return `$${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
}

export function buildPharmacyMedicineNote(params: {
  id?: string;
  patientId: string;
  patientNumber: string;
  patientName: string;
  visitId: string;
  doctorName: string;
  doctorId?: string;
  generatedAt?: string;
  prescriptions: PrescriptionItem[];
}): PharmacyMedicineNote {
  const pricing = calculatePrescriptionPricing(
    params.prescriptions.map((rx) => ({
      medicineCode: rx.medicineCode || 'MANUAL',
      medicineName: rx.medicine,
      genericName: rx.genericName,
      batchNumber: rx.batchNumber || 'UNBATCHED',
      unitType: rx.unitType || rx.form || 'units',
      prescribedQty: parsePrescribedUnitCount(rx),
      buyingCost: typeof rx.buyingCost === 'number' ? rx.buyingCost : 0,
      retailUnitPrice: typeof rx.retailUnitPrice === 'number' ? rx.retailUnitPrice : 0,
    }))
  );

  return {
    id: params.id || `PHARM-NOTE-${params.patientId}-${Date.now()}`,
    patientId: params.patientId,
    patientNumber: params.patientNumber,
    patientName: params.patientName,
    visitId: params.visitId,
    doctorName: params.doctorName,
    doctorId: params.doctorId,
    generatedAt: params.generatedAt || new Date().toISOString(),
    ...pricing,
  };
}

export interface StockDeductionEntry {
  inventoryId: string;
  medicineCode: string;
  medicineName: string;
  batchNumber: string;
  unitType: string;
  previousStock: number;
  deductedQty: number;
  remainingStock: number;
}

export interface StockDeductionResult {
  success: boolean;
  error?: string;
  code?: 'ALREADY_DISPENSED' | 'INSUFFICIENT_STOCK' | 'BATCH_NOT_FOUND' | 'INVALID_QUANTITY';
  deductions: StockDeductionEntry[];
  updatedInventory: PharmacyInventoryItem[];
}

/**
 * Validates and deducts dispensed prescription quantities from pharmacy inventory.
 * Aggregates multi-line batch demand, prevents negative stock, and blocks duplicate deductions.
 */
export function deductInventoryForPrescription(params: {
  inventory: PharmacyInventoryItem[];
  prescriptions: PrescriptionItem[];
  todayYmd: string;
  alreadyDispensed?: boolean;
}): StockDeductionResult {
  const { inventory, prescriptions, todayYmd, alreadyDispensed } = params;

  if (alreadyDispensed) {
    return {
      success: false,
      code: 'ALREADY_DISPENSED',
      error: 'This prescription order has already been dispensed. Duplicate stock deduction prevented.',
      deductions: [],
      updatedInventory: inventory,
    };
  }

  const requestedByInvId = new Map<string, number>();

  for (const rx of prescriptions) {
    const medCode = (rx.medicineCode || '').trim();
    const medName = (rx.medicine || '').trim();
    const batchNum = (rx.batchNumber || '').trim();

    let matchedItem: PharmacyInventoryItem | undefined;

    if (medCode && batchNum) {
      matchedItem = inventory.find(
        (it) =>
          it.medicineCode.trim().toLowerCase() === medCode.toLowerCase() &&
          it.batchNumber.trim().toLowerCase() === batchNum.toLowerCase()
      );
      if (!matchedItem) {
        const medExistsInInventory = inventory.some(
          (it) =>
            it.medicineCode.trim().toLowerCase() === medCode.toLowerCase() ||
            (medName !== '' && it.medicineName.trim().toLowerCase() === medName.toLowerCase())
        );
        if (medExistsInInventory) {
          return {
            success: false,
            code: 'BATCH_NOT_FOUND',
            error: `Batch ${batchNum} for "${medName || medCode}" was not found in pharmacy inventory.`,
            deductions: [],
            updatedInventory: inventory,
          };
        }
        continue;
      }
    } else {
      const candidateBatches = inventory.filter(
        (it) =>
          (medCode !== '' && it.medicineCode.trim().toLowerCase() === medCode.toLowerCase()) ||
          (medName !== '' && it.medicineName.trim().toLowerCase() === medName.toLowerCase())
      );
      if (candidateBatches.length === 0) {
        continue;
      }
      matchedItem = selectBestBatchForMedicine(candidateBatches, todayYmd) || candidateBatches[0];
    }

    const rawQty = parsePrescribedUnitCount(rx);
    const deductQty = Number.isInteger(rawQty) ? rawQty : Math.ceil(rawQty);
    if (!Number.isFinite(deductQty) || deductQty <= 0) {
      return {
        success: false,
        code: 'INVALID_QUANTITY',
        error: `Invalid prescribed quantity for "${medName || matchedItem.medicineName}".`,
        deductions: [],
        updatedInventory: inventory,
      };
    }

    requestedByInvId.set(matchedItem.id, (requestedByInvId.get(matchedItem.id) || 0) + deductQty);
  }

  const deductions: StockDeductionEntry[] = [];
  for (const [invId, reqQty] of requestedByInvId.entries()) {
    const invItem = inventory.find((it) => it.id === invId);
    if (!invItem) {
      return {
        success: false,
        code: 'BATCH_NOT_FOUND',
        error: 'Matched inventory batch could not be found.',
        deductions: [],
        updatedInventory: inventory,
      };
    }

    const available = Number(invItem.availableStock);
    if (!Number.isFinite(available) || available <= 0) {
      return {
        success: false,
        code: 'INSUFFICIENT_STOCK',
        error: `"${invItem.medicineName}" (Batch ${invItem.batchNumber}) is out of stock (0 ${invItem.unitType}).`,
        deductions: [],
        updatedInventory: inventory,
      };
    }

    if (reqQty > available) {
      return {
        success: false,
        code: 'INSUFFICIENT_STOCK',
        error: `Requested quantity (${reqQty} ${invItem.unitType}) for "${invItem.medicineName}" (Batch ${invItem.batchNumber}) exceeds available stock (${available} ${invItem.unitType}).`,
        deductions: [],
        updatedInventory: inventory,
      };
    }

    const remainingStock = available - reqQty;
    if (remainingStock < 0) {
      return {
        success: false,
        code: 'INSUFFICIENT_STOCK',
        error: `Insufficient stock for "${invItem.medicineName}" (Batch ${invItem.batchNumber}).`,
        deductions: [],
        updatedInventory: inventory,
      };
    }

    deductions.push({
      inventoryId: invItem.id,
      medicineCode: invItem.medicineCode,
      medicineName: invItem.medicineName,
      batchNumber: invItem.batchNumber,
      unitType: invItem.unitType,
      previousStock: available,
      deductedQty: reqQty,
      remainingStock,
    });
  }

  const nowIso = new Date().toISOString();
  const updatedInventory = inventory.map((item) => {
    const deductQty = requestedByInvId.get(item.id);
    if (!deductQty) return item;
    return {
      ...item,
      availableStock: Math.max(0, item.availableStock - deductQty),
      updatedAt: nowIso,
    };
  });

  return {
    success: true,
    deductions,
    updatedInventory,
  };
}
