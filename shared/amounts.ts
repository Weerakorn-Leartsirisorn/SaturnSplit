import { STROOPS_PER_UNIT } from "./constants.js";

const AMOUNT_RE = /^(?:0|[1-9]\d*)(?:\.\d{1,7})?$/;
const PERCENT_RE = /^(?:0|[1-9]\d*)(?:\.\d{1,4})?$/;

export function parseAmountToStroops(amount: string): bigint {
  const trimmed = amount.trim();
  if (!AMOUNT_RE.test(trimmed)) {
    throw new Error(`Invalid Stellar amount: ${amount}`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  const padded = (frac + "0000000").slice(0, 7);
  return BigInt(whole) * STROOPS_PER_UNIT + BigInt(padded);
}

export function formatStroops(stroops: bigint): string {
  if (stroops < 0n) {
    throw new Error("Amount cannot be negative");
  }
  const whole = stroops / STROOPS_PER_UNIT;
  const frac = (stroops % STROOPS_PER_UNIT).toString().padStart(7, "0");
  return `${whole.toString()}.${frac}`;
}

export function normalizeAmount(amount: string): string {
  return formatStroops(parseAmountToStroops(amount));
}

export function parsePercentToBps(percent: string): number {
  const trimmed = percent.trim();
  if (!PERCENT_RE.test(trimmed)) {
    throw new Error(`Invalid percent: ${percent}`);
  }
  const [whole, frac = ""] = trimmed.split(".");
  const padded = (frac + "0000").slice(0, 4);
  return Number(whole) * 10_000 + Number(padded);
}

export function formatPercentFromBps(bps: number): string {
  const whole = Math.floor(bps / 10_000);
  const frac = (bps % 10_000).toString().padStart(4, "0").replace(/0+$/, "");
  return frac.length === 0 ? `${whole}` : `${whole}.${frac}`;
}

export function lineItemAmount(quantity: string, unitPrice: string): string {
  const qty = parseAmountToStroops(quantity);
  const price = parseAmountToStroops(unitPrice);
  const product = qty * price;
  if (product % STROOPS_PER_UNIT !== 0n) {
    throw new Error("Line item quantity × unit price must land on a 7-decimal Stellar amount");
  }
  return formatStroops(product / STROOPS_PER_UNIT);
}

export function sumAmounts(amounts: string[]): string {
  const total = amounts.reduce((acc, amount) => acc + parseAmountToStroops(amount), 0n);
  return formatStroops(total);
}
