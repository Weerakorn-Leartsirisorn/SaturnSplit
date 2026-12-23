import { HORIZON_URL } from "./constants.js";
import { base64ToHex } from "./canonical.js";
import type { HorizonPaymentOp } from "./types.js";

export interface HorizonTransaction {
  hash: string;
  successful: boolean;
  ledger: number;
  created_at: string;
  source_account: string;
  memo_type: string;
  memo?: string;
}

export interface HorizonOperation {
  id: string;
  type: string;
  from?: string;
  to?: string;
  amount?: string;
  asset_type?: string;
  asset_code?: string;
  asset_issuer?: string;
  source_account?: string;
}

async function horizonGet<T>(path: string): Promise<T> {
  const response = await fetch(`${HORIZON_URL}${path}`);
  if (response.status === 404) {
    throw new Error("NOT_FOUND");
  }
  if (!response.ok) {
    throw new Error(`Horizon request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

export async function fetchHorizonTransaction(txHash: string): Promise<HorizonTransaction> {
  if (!/^[0-9a-fA-F]{64}$/.test(txHash)) {
    throw new Error("Transaction hash must be 64 hex characters");
  }
  return horizonGet<HorizonTransaction>(`/transactions/${txHash.toLowerCase()}`);
}

export async function fetchHorizonOperations(txHash: string): Promise<HorizonOperation[]> {
  const body = await horizonGet<{ _embedded: { records: HorizonOperation[] } }>(
    `/transactions/${txHash.toLowerCase()}/operations?limit=200`,
  );
  return body._embedded.records;
}

export function memoHexFromTransaction(tx: HorizonTransaction): string | null {
  if (tx.memo_type !== "hash" || !tx.memo) {
    return null;
  }
  return base64ToHex(tx.memo);
}

export function paymentOpsFromHorizon(ops: HorizonOperation[]): HorizonPaymentOp[] {
  return ops
    .filter((op) => op.type === "payment")
    .map((op) => ({
      id: op.id,
      type: op.type,
      from: op.from ?? op.source_account ?? "",
      to: op.to ?? "",
      amount: op.amount ?? "0.0000000",
      assetCode: op.asset_type === "native" ? "XLM" : (op.asset_code ?? ""),
      assetIssuer: op.asset_type === "native" ? null : (op.asset_issuer ?? null),
    }));
}

export async function fetchAccount(address: string): Promise<{
  balances: Array<{
    asset_type: string;
    asset_code?: string;
    asset_issuer?: string;
    balance: string;
  }>;
} | null> {
  try {
    return await horizonGet(`/accounts/${address}`);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return null;
    }
    throw error;
  }
}
