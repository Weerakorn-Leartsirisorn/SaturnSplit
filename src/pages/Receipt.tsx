import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getInvoice, getReceipt } from "../api";
import MemoHashBadge from "../components/MemoHashBadge";
import SplitBar, { segmentsFromSplits } from "../components/SplitBar";
import TxHashLink from "../components/TxHashLink";
import { formatAmount, formatDate } from "../format";
import type { InvoiceRecord } from "../../shared/types";

export default function Receipt() {
  const { id = "" } = useParams();
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [receiptJson, setReceiptJson] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    getInvoice(id)
      .then(async (data) => {
        setInvoice(data.invoice);
        if (data.invoice.status === "PAID") {
          const receipt = await getReceipt(id);
          setReceiptJson(JSON.stringify(receipt.invoice, null, 2));
        }
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load receipt"));
  }, [id]);

  if (!invoice) return <main className="page checkout"><p className="subtitle">{error || "Loading receipt…"}</p></main>;

  function download() {
    const blob = new Blob([invoice!.canonicalJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${invoice!.id}-receipt.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="page checkout">
      <div className="page-header">
        <div>
          <h1>Verifiable receipt</h1>
          <p className="subtitle">{invoice.clientName} · {formatAmount(invoice.total, invoice.assetCode)} · Due {formatDate(invoice.dueDate)}</p>
        </div>
      </div>
      <section className="card stack">
        {invoice.status !== "PAID" ? (
          <p className="subtitle">This invoice is still pending. The receipt appears after Horizon reconciliation.</p>
        ) : (
          <>
            <TxHashLink txHash={invoice.txHash} />
            <SplitBar segments={segmentsFromSplits(invoice.splits)} height="md" showLegend />
            <MemoHashBadge hash={invoice.memoHash} />
            <pre className="receipt">{receiptJson || invoice.canonicalJson}</pre>
            <div className="header-actions">
              <button className="btn-primary" type="button" onClick={download}>Download receipt JSON</button>
              <Link className="btn-secondary" to={`/verify?tx=${invoice.txHash}`}>Verify on Horizon</Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
