import { normalizeAmount } from "../shared/amounts.js";
import {
  fetchHorizonOperations,
  fetchHorizonTransaction,
  memoHexFromTransaction,
  paymentOpsFromHorizon,
} from "../shared/horizon.js";
import type { InvoiceRecord } from "../shared/types.js";
import { getInvoice, listPendingInvoices, markInvoicePaid } from "./invoices.js";
import { horizon } from "./stellar.js";

export async function invoiceMatchesTransaction(
  invoice: InvoiceRecord,
  txHash: string,
): Promise<{ ledger: number; paidAt: string } | null> {
  const tx = await fetchHorizonTransaction(txHash);
  if (!tx.successful) return null;
  const memoHex = memoHexFromTransaction(tx);
  if (memoHex !== invoice.memoHash) return null;

  const payments = paymentOpsFromHorizon(await fetchHorizonOperations(tx.hash));
  if (payments.length !== invoice.splits.length) return null;

  const allMatched = invoice.splits.every((split) =>
    payments.some(
      (payment) =>
        payment.to === split.destination &&
        payment.assetCode === invoice.assetCode &&
        (invoice.assetCode === "XLM" || payment.assetIssuer === invoice.assetIssuer) &&
        normalizeAmount(payment.amount) === normalizeAmount(split.amount),
    ),
  );
  if (!allMatched) return null;
  return { ledger: tx.ledger, paidAt: tx.created_at };
}

export async function reconcileInvoiceByHash(
  invoiceId: string,
  txHash: string,
): Promise<InvoiceRecord | null> {
  const invoice = await getInvoice(invoiceId);
  if (!invoice) return null;
  if (invoice.status === "PAID") return invoice;
  const match = await invoiceMatchesTransaction(invoice, txHash);
  if (!match) return invoice;
  return markInvoicePaid({
    id: invoice.id,
    txHash: txHash.toLowerCase(),
    ledger: match.ledger,
    paidAt: match.paidAt,
  });
}

async function findPaymentHashForInvoice(invoice: InvoiceRecord): Promise<string | null> {
  const destination = invoice.splits[0]?.destination;
  if (!destination) return null;
  try {
    const page = await horizon.payments().forAccount(destination).order("desc").limit(50).call();
    for (const record of page.records) {
      if (record.type !== "payment" && record.type !== "create_account") continue;
      const txHash = record.transaction_hash;
      const match = await invoiceMatchesTransaction(invoice, txHash);
      if (match) return txHash;
    }
  } catch {
    return null;
  }
  return null;
}

export async function reconcilePendingInvoices(): Promise<number> {
  const pending = await listPendingInvoices();
  let updated = 0;
  for (const invoice of pending) {
    const txHash = await findPaymentHashForInvoice(invoice);
    if (!txHash) continue;
    const match = await invoiceMatchesTransaction(invoice, txHash);
    if (!match) continue;
    await markInvoicePaid({
      id: invoice.id,
      txHash,
      ledger: match.ledger,
      paidAt: match.paidAt,
    });
    updated += 1;
  }
  return updated;
}

export function startWatcher(intervalMs = 8000): NodeJS.Timeout {
  const tick = () => {
    reconcilePendingInvoices().catch((error: unknown) => {
      console.error("watcher error", error instanceof Error ? error.message : error);
    });
  };
  tick();
  return setInterval(tick, intervalMs);
}
