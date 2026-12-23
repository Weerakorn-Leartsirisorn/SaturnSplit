import { parseAmountToStroops, parsePercentToBps, formatStroops, formatPercentFromBps } from "./amounts.js";
import type { CanonicalSplit, SplitInput } from "./types.js";

const BPS_TOTAL = 1_000_000; // 100% with 4 decimal places

export function validateSplitPercents(splits: SplitInput[]): void {
  if (splits.length === 0) {
    throw new Error("At least one split recipient is required");
  }
  const totalBps = splits.reduce((sum, split) => sum + parsePercentToBps(split.percent), 0);
  if (totalBps !== BPS_TOTAL) {
    throw new Error(`Split percentages must sum to exactly 100 (got ${totalBps / 10_000})`);
  }
}

export function allocateSplits(total: string, splits: SplitInput[]): CanonicalSplit[] {
  validateSplitPercents(splits);
  const totalStroops = parseAmountToStroops(total);
  if (totalStroops <= 0n) {
    throw new Error("Invoice total must be greater than zero");
  }

  const prepared = splits.map((split, index) => {
    const bps = parsePercentToBps(split.percent);
    const raw = totalStroops * BigInt(bps);
    return {
      index,
      label: split.label.trim(),
      destination: split.destination.trim(),
      percent: formatPercentFromBps(bps),
      floor: raw / BigInt(BPS_TOTAL),
      remainder: raw % BigInt(BPS_TOTAL),
    };
  });

  let allocated = prepared.reduce((sum, row) => sum + row.floor, 0n);
  let leftover = totalStroops - allocated;
  const order = [...prepared].sort((a, b) => {
    if (a.remainder === b.remainder) return a.index - b.index;
    return a.remainder > b.remainder ? -1 : 1;
  });

  const extras = new Map<number, bigint>();
  for (const row of order) {
    if (leftover <= 0n) break;
    extras.set(row.index, 1n);
    leftover -= 1n;
  }

  const result = prepared.map((row) => {
    const stroops = row.floor + (extras.get(row.index) ?? 0n);
    return {
      label: row.label,
      destination: row.destination,
      percent: row.percent,
      amount: formatStroops(stroops),
    };
  });

  const sum = result.reduce((acc, split) => acc + parseAmountToStroops(split.amount), 0n);
  if (sum !== totalStroops) {
    throw new Error("Split allocation drifted from the invoice total");
  }
  if (result.some((split) => parseAmountToStroops(split.amount) <= 0n)) {
    throw new Error("Each split recipient must receive a positive amount");
  }
  return result;
}
