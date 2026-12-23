import { canonicalizeInvoice, parseReceiptJson, sha256Hex } from "./canonical.js";
import {
  fetchHorizonOperations,
  fetchHorizonTransaction,
  memoHexFromTransaction,
  paymentOpsFromHorizon,
} from "./horizon.js";
import { normalizeAmount } from "./amounts.js";
import type { CanonicalInvoice, VerifyResult } from "./types.js";

function emptyResult(txHash: string, status: VerifyResult["status"], message: string): VerifyResult {
  return {
    ok: false,
    status,
    message,
    txHash,
    memoType: null,
    onChainMemoHex: null,
    computedMemoHex: null,
    ledger: null,
    createdAt: null,
    sourceAccount: null,
    payments: [],
    splitChecks: [],
  };
}

export async function verifyReceiptAgainstHorizon(
  txHash: string,
  receiptRaw: string,
): Promise<VerifyResult> {
  let receipt: CanonicalInvoice;
  try {
    receipt = parseReceiptJson(receiptRaw);
  } catch (error) {
    return emptyResult(
      txHash,
      "INVALID",
      error instanceof Error ? error.message : "Receipt JSON could not be parsed",
    );
  }

  const canonicalJson = canonicalizeInvoice(receipt);
  const computedMemoHex = await sha256Hex(canonicalJson);

  let tx;
  try {
    tx = await fetchHorizonTransaction(txHash);
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return emptyResult(txHash, "NOT_FOUND", "No Stellar Testnet transaction exists for that hash");
    }
    return emptyResult(
      txHash,
      "INVALID",
      error instanceof Error ? error.message : "Horizon lookup failed",
    );
  }

  const ops = await fetchHorizonOperations(tx.hash);
  const payments = paymentOpsFromHorizon(ops);
  const onChainMemoHex = memoHexFromTransaction(tx);
  const splitChecks = receipt.splits.map((split) => {
    const match = payments.find(
      (payment) =>
        payment.to === split.destination &&
        payment.assetCode === receipt.asset.code &&
        (receipt.asset.code === "XLM" || payment.assetIssuer === receipt.asset.issuer) &&
        normalizeAmount(payment.amount) === normalizeAmount(split.amount),
    );
    return {
      destination: split.destination,
      expectedAmount: split.amount,
      actualAmount: match?.amount ?? null,
      matched: Boolean(match),
    };
  });

  const memoMatches = onChainMemoHex === computedMemoHex;
  const splitsMatch =
    splitChecks.every((check) => check.matched) && payments.length === receipt.splits.length;
  const successful = tx.successful && tx.memo_type === "hash";

  let status: VerifyResult["status"] = "VERIFIED";
  let message = "On-chain MEMO_HASH matches the canonical invoice receipt and every split payment.";
  if (!successful) {
    status = "MISMATCH";
    message = "Transaction is missing a MEMO_HASH or did not succeed.";
  } else if (!memoMatches) {
    status = "TAMPERED";
    message =
      "TAMPERED / MISMATCH: the SHA-256 of this receipt does not match the on-chain MEMO_HASH. Even a 1-character or 1-cent change fails verification.";
  } else if (!splitsMatch) {
    status = "MISMATCH";
    message =
      "MEMO_HASH matches, but the atomic split payments on the ledger do not match the receipt amounts or destinations.";
  }

  return {
    ok: status === "VERIFIED",
    status,
    message,
    txHash: tx.hash,
    memoType: tx.memo_type,
    onChainMemoHex,
    computedMemoHex,
    ledger: tx.ledger,
    createdAt: tx.created_at,
    sourceAccount: tx.source_account,
    payments,
    splitChecks,
  };
}

export function receiptLooksTampered(originalCanonical: string, editedRaw: string): boolean {
  try {
    const edited = canonicalizeInvoice(parseReceiptJson(editedRaw));
    return edited !== originalCanonical;
  } catch {
    return true;
  }
}
