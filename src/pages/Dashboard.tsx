import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createDemoWallets, createInvoice, listInvoices } from "../api";
import SplitPill from "../components/SplitPill";
import StatusBadge from "../components/StatusBadge";
import Toast from "../components/Toast";
import TxHashLink from "../components/TxHashLink";
import { segmentsFromSplits } from "../components/SplitBar";
import { DEFAULT_DUE_DATE } from "../../shared/dates";
import { formatAmount, formatDate, nextInvoiceNumber } from "../format";
import type { InvoiceRecord } from "../../shared/types";

type Filter = "all" | "paid" | "pending";

export default function Dashboard() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const load = () => {
    listInvoices()
      .then((data) => {
        setInvoices(data.invoices);
        setError("");
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to sync Horizon Testnet");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const visible = useMemo(() => {
    if (filter === "paid") return invoices.filter((invoice) => invoice.status === "PAID");
    if (filter === "pending") return invoices.filter((invoice) => invoice.status === "PENDING");
    return invoices;
  }, [filter, invoices]);

  const paid = invoices.filter((invoice) => invoice.status === "PAID");
  const pending = invoices.filter((invoice) => invoice.status === "PENDING");
  const sumLabel = (rows: InvoiceRecord[]) => {
    const totals = { USDC: 0, XLM: 0 };
    for (const invoice of rows) totals[invoice.assetCode] += Number(invoice.total);
    const parts = (["USDC", "XLM"] as const)
      .filter((code) => totals[code] > 0)
      .map((code) => formatAmount(totals[code].toFixed(2), code));
    return parts.join(" · ") || formatAmount("0", "USDC");
  };

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 1800);
  }

  async function copyPayLink(id: string) {
    await navigator.clipboard.writeText(`${window.location.origin}/pay/${id}`);
    showToast("Pay link copied ✓");
  }

  async function loadSample() {
    setBusy(true);
    setError("");
    try {
      const wallets = await createDemoWallets("USDC");
      const { invoice } = await createInvoice({
        invoiceId: nextInvoiceNumber(invoices.map((item) => item.id)),
        issuerName: "Weerakorn Studio",
        issuerAddress: wallets.freelancer,
        clientName: "Kestrel Labs Pte. Ltd.",
        asset: "USDC",
        dueDate: DEFAULT_DUE_DATE,
        lineItems: [
          { description: "Full-Stack Design System & Frontend MVP", quantity: "1", unitPrice: "2000" },
          { description: "Stellar Horizon Multi-Op Integration & QA", quantity: "1", unitPrice: "500" },
        ],
        splits: [
          { label: "Freelancer", destination: wallets.freelancer, percent: "70" },
          { label: "Subcontractor", destination: wallets.subcontractor, percent: "20" },
          { label: "Tax Reserve", destination: wallets.taxReserve, percent: "10" },
        ],
      });
      navigate(`/pay/${invoice.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample invoice");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Invoices</h1>
          <p className="subtitle">Cross-border USDC invoicing with atomic multi-wallet splits & tamper-proof MEMO_HASH proofs.</p>
        </div>
        <div className="header-actions">
          <button className="btn-secondary" type="button" onClick={loadSample} disabled={busy}>
            {busy ? "Funding Testnet wallets…" : "Load Sample Invoice"}
          </button>
          <Link className="btn-primary" to="/create">
            + Create Invoice
          </Link>
        </div>
      </div>

      {error ? (
        <div className="alert error">
          Failed to sync Horizon Testnet. {error}{" "}
          <button className="btn-text" type="button" onClick={load}>
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="kpi-grid">
          <div className="card skeleton" style={{ height: 132 }} />
          <div className="card skeleton" style={{ height: 132 }} />
          <div className="card skeleton" style={{ height: 132 }} />
        </div>
      ) : (
        <div className="kpi-grid">
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="caption">Total Invoiced</span>
              <span className="mini-pill blue">{invoices.length} invoices</span>
            </div>
            <div className="kpi-value mono">{sumLabel(invoices)}</div>
            <p className="caption">{invoices.filter((invoice) => invoice.splits.length > 1).length} multi-wallet atomic splits configured</p>
          </article>
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="caption">Paid & Settled</span>
              <span className="mini-pill green">
                {invoices.length ? Math.round((paid.length / invoices.length) * 100) : 0}% settled
              </span>
            </div>
            <div className="kpi-value mono">{sumLabel(paid)}</div>
            <p className="caption">{paid.length} confirmed on Stellar Horizon Testnet</p>
          </article>
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="caption">Pending</span>
              <span className="mini-pill amber">{pending.length} awaiting</span>
            </div>
            <div className="kpi-value mono">{sumLabel(pending)}</div>
            <p className="caption">Avg. on-chain finality ~5 seconds</p>
          </article>
        </div>
      )}

      <section className="card table-card">
        <div className="table-toolbar">
          <div className="header-actions">
            <h2>Recent Invoices</h2>
            <span className="count-pill">{invoices.length} total</span>
          </div>
          <div className="filter-pills">
            <button type="button" className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>
              All ({invoices.length})
            </button>
            <button type="button" className={filter === "paid" ? "active" : ""} onClick={() => setFilter("paid")}>
              Paid ({paid.length})
            </button>
            <button type="button" className={filter === "pending" ? "active" : ""} onClick={() => setFilter("pending")}>
              Pending ({pending.length})
            </button>
          </div>
        </div>

        {invoices.length === 0 && !loading ? (
          <div className="empty-state">
            <h2>No invoices yet</h2>
            <p className="subtitle">Load a sample invoice or create one to try the full Testnet flow.</p>
            <div className="header-actions">
              <button className="btn-secondary" type="button" onClick={loadSample} disabled={busy}>
                Load Sample Invoice
              </button>
              <Link className="btn-primary" to="/create">
                + Create Invoice
              </Link>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="invoices">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th>Amount</th>
                  <th>Atomic Split</th>
                  <th>Status</th>
                  <th>Stellar Tx</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <div className="cell-title mono nowrap">
                        <Link to={`/pay/${invoice.id}`}>{invoice.id}</Link>
                      </div>
                      <div className="cell-sub">{formatDate(invoice.createdAt)}</div>
                    </td>
                    <td>
                      <div className="cell-title truncate">{invoice.clientName}</div>
                      <div className="cell-sub truncate">{invoice.issuerName}</div>
                    </td>
                    <td className="mono nowrap">{formatAmount(invoice.total, invoice.assetCode)}</td>
                    <td>
                      <SplitPill segments={segmentsFromSplits(invoice.splits)} />
                    </td>
                    <td>
                      <StatusBadge status={invoice.status} />
                    </td>
                    <td className="nowrap">
                      <TxHashLink txHash={invoice.txHash} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <button className="btn-secondary btn-sm" type="button" onClick={() => copyPayLink(invoice.id)}>
                          Copy Pay Link
                        </button>
                        <Link
                          className="btn-soft btn-sm"
                          to={invoice.txHash ? `/verify?tx=${invoice.txHash}` : "/verify"}
                        >
                          Verify
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-footer">
          <div className="split-palette">
            <span>Split palette:</span>
            <span><i style={{ background: "var(--split-1)" }} />Freelancer</span>
            <span><i style={{ background: "var(--split-2)" }} />Subcontractor</span>
            <span><i style={{ background: "var(--split-3)" }} />Tax Reserve</span>
          </div>
          <span>Synced with Stellar Horizon Testnet</span>
        </div>
      </section>
      <Toast message={toast} />
    </main>
  );
}
