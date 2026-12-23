import { StrKey } from "@stellar/stellar-sdk";
import { MAX_LINE_ITEMS, MAX_SPLITS, USDC_ISSUER } from "./constants.js";
import { lineItemAmount, normalizeAmount, sumAmounts } from "./amounts.js";
import { allocateSplits } from "./splits.js";
import type { AssetCode, CanonicalInvoice, LineItemInput, SplitInput } from "./types.js";
import { CANONICAL_VERSION } from "./constants.js";

export function isStellarAddress(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value.trim());
}

export function assertStellarAddress(value: string, field: string): string {
  const trimmed = value.trim();
  if (!isStellarAddress(trimmed)) {
    throw new Error(`${field} must be a valid Stellar public key`);
  }
  return trimmed;
}

export function normalizeAsset(code: string): { code: AssetCode; issuer: string | null } {
  const upper = code.trim().toUpperCase();
  if (upper === "XLM" || upper === "NATIVE") {
    return { code: "XLM", issuer: null };
  }
  if (upper === "USDC") {
    return { code: "USDC", issuer: USDC_ISSUER };
  }
  throw new Error("Asset must be XLM or Testnet USDC");
}

export function buildCanonicalInvoice(input: {
  invoiceId: string;
  issuerName: string;
  issuer: string;
  client: string;
  asset: string;
  lineItems: LineItemInput[];
  splits: SplitInput[];
}): CanonicalInvoice {
  const issuerName = input.issuerName.trim();
  const client = input.client.trim();
  if (issuerName.length < 1 || issuerName.length > 120) {
    throw new Error("Issuer name is required");
  }
  if (client.length < 1 || client.length > 120) {
    throw new Error("Client name is required");
  }
  if (input.lineItems.length < 1 || input.lineItems.length > MAX_LINE_ITEMS) {
    throw new Error(`Provide between 1 and ${MAX_LINE_ITEMS} line items`);
  }
  if (input.splits.length < 1 || input.splits.length > MAX_SPLITS) {
    throw new Error(`Provide between 1 and ${MAX_SPLITS} split recipients`);
  }

  const issuer = assertStellarAddress(input.issuer, "Issuer address");
  const asset = normalizeAsset(input.asset);
  const lineItems = input.lineItems.map((item, index) => {
    const description = item.description.trim();
    if (description.length < 1 || description.length > 200) {
      throw new Error(`Line item ${index + 1} needs a description`);
    }
    const quantity = normalizeAmount(item.quantity);
    const unitPrice = normalizeAmount(item.unitPrice);
    return {
      description,
      quantity,
      unitPrice,
      amount: lineItemAmount(quantity, unitPrice),
    };
  });
  const total = sumAmounts(lineItems.map((item) => item.amount));
  const destinations = new Set<string>();
  const splits = input.splits.map((split, index) => {
    const label = split.label.trim();
    if (label.length < 1 || label.length > 80) {
      throw new Error(`Split ${index + 1} needs a label`);
    }
    const destination = assertStellarAddress(split.destination, `Split ${index + 1} destination`);
    if (destinations.has(destination)) {
      throw new Error("Split destinations must be unique");
    }
    destinations.add(destination);
    return { label, destination, percent: split.percent };
  });

  return {
    v: CANONICAL_VERSION,
    invoiceId: input.invoiceId,
    issuerName,
    issuer,
    client,
    lineItems,
    total,
    asset,
    splits: allocateSplits(total, splits),
  };
}
