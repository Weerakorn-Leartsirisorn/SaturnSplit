import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createDemoWallets, createInvoice, listInvoices } from "../api";
import MemoHashBadge from "../components/MemoHashBadge";
import QrCode from "../components/QrCode";
import SplitBar, { segmentsFromSplits } from "../components/SplitBar";
import { DEFAULT_DUE_DATE } from "../../shared/dates";
import { formatAmount, formatDate, nextInvoiceNumber, splitColor, truncateKey } from "../format";
import { rangeFillCss } from "../range";
import { hashCanonicalInvoice } from "../../shared/canonical";
import { allocateSplits } from "../../shared/splits";
import { lineItemAmount, sumAmounts } from "../../shared/amounts";
import { buildCanonicalInvoice, isStellarAddress } from "../../shared/validate";
import { MAX_SPLITS } from "../../shared/constants";
import type { InvoiceRecord, LineItemInput, SplitInput } from "../../shared/types";

const emptyItem = (): LineItemInput => ({ description: "", quantity: "1", unitPrice: "" });

export default function CreateInvoice() {
  const [issuerName] = useState("Weerakorn Studio");
  const [issuerAddress, setIssuerAddress] = useState("");
  const [clientName, setClientName] = useState("Kestrel Labs Pte. Ltd.");
  const [clientEmail, setClientEmail] = useState("ap@kestrellabs.sg");
  const dueDate = DEFAULT_DUE_DATE;
  const [asset, setAsset] = useState<"USDC" | "XLM">("USDC");
  const [lineItems, setLineItems] = useState<LineItemInput[]>([
    { description: "Full-Stack Design System & Frontend MVP", quantity: "1", unitPrice: "2000" },
    { description: "Stellar Horizon Multi-Op Integration & QA", quantity: "1", unitPrice: "500" },
  ]);
  const [splits, setSplits] = useState<SplitInput[]>([
    { label: "Freelancer", destination: "", percent: "70" },
    { label: "Subcontractor", destination: "", percent: "20" },
    { label: "Tax Reserve", destination: "", percent: "10" },
  ]);
  const [previewHash, setPreviewHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<InvoiceRecord | null>(null);
  const [invoiceId, setInvoiceId] = useState("INV-2026-0042");
  const [focusedAddress, setFocusedAddress] = useState<number | null>(null);
  const bootstrapped = useRef(false);

  const percentSum = splits.reduce((sum, split) => sum + (Number(split.percent) || 0), 0);
  const allocated = Math.abs(percentSum - 100) < 0.0001;

  const totals = useMemo(() => {
    try {
      const amounts = lineItems.map((item) =>
        item.quantity && item.unitPrice ? lineItemAmount(item.quantity, item.unitPrice) : "0.0000000",
      );
      return { amounts, total: sumAmounts(amounts) };
    } catch {
      return { amounts: lineItems.map(() => "0.0000000"), total: "0.0000000" };
    }
  }, [lineItems]);

  const payouts = useMemo(() => {
    try {
      if (!allocated || Number(totals.total) <= 0) return splits.map(() => "0.00");
      return allocateSplits(
        totals.total,
        splits.map((split) => ({ ...split, destination: split.destination || issuerAddress || "G" })),
      ).map((split) => split.amount);
    } catch {
      return splits.map(() => "—");
    }
  }, [allocated, issuerAddress, splits, totals.total]);

  useEffect(() => {
    listInvoices()
      .then((data) => setInvoiceId(nextInvoiceNumber(data.invoices.map((invoice) => invoice.id))))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        if (!allocated || !clientName || !issuerAddress || !isStellarAddress(issuerAddress)) {
          setPreviewHash("");
          return;
        }
        if (splits.some((split) => !isStellarAddress(split.destination))) {
          setPreviewHash("");
          return;
        }
        const canonical = buildCanonicalInvoice({
          invoiceId,
          issuerName,
          issuer: issuerAddress,
          client: clientName,
          asset,
          lineItems,
          splits,
        });
        const { memoHash } = await hashCanonicalInvoice(canonical);
        if (!cancelled) setPreviewHash(memoHash);
      } catch {
        if (!cancelled) setPreviewHash("");
      }
    };
    const timer = window.setTimeout(run, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allocated, asset, clientName, invoiceId, issuerAddress, issuerName, lineItems, splits, totals]);

  async function loadSample() {
    setBusy(true);
    setError("");
    try {
      const wallets = await createDemoWallets(asset);
      setIssuerAddress(wallets.freelancer);
      setSplits([
        { label: "Freelancer", destination: wallets.freelancer, percent: "70" },
        { label: "Subcontractor", destination: wallets.subcontractor, percent: "20" },
        { label: "Tax Reserve", destination: wallets.taxReserve, percent: "10" },
      ]);
      sessionStorage.setItem(`invoicesync.recipients.${asset}`, JSON.stringify(wallets));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample invoice");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (bootstrapped.current) return;
    bootstrapped.current = true;
    const cached = sessionStorage.getItem(`invoicesync.recipients.${asset}`);
    if (cached) {
      try {
        const wallets = JSON.parse(cached) as { freelancer: string; subcontractor: string; taxReserve: string };
        setIssuerAddress(wallets.freelancer);
        setSplits([
          { label: "Freelancer", destination: wallets.freelancer, percent: "70" },
          { label: "Subcontractor", destination: wallets.subcontractor, percent: "20" },
          { label: "Tax Reserve", destination: wallets.taxReserve, percent: "10" },
        ]);
        return;
      } catch {
        sessionStorage.removeItem(`invoicesync.recipients.${asset}`);
      }
    }
    loadSample().catch(() => undefined);
    // Fund demo recipients once so the split builder matches the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit() {
    setBusy(true);
    setError("");
    try {
      const freelancer = splits[0]?.destination || issuerAddress;
      const { invoice } = await createInvoice({
        invoiceId,
        issuerName,
        issuerAddress: freelancer,
        clientName,
        asset,
        dueDate,
        lineItems,
        splits,
      });
      setCreated(invoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create invoice");
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    const payUrl = `${window.location.origin}/pay/${created.id}`;
    return (
      <main className="page">
        <div className="page-header">
          <div>
            <h1>Invoice ready</h1>
            <p className="subtitle">Share the client pay link. The MEMO_HASH is stamped when the invoice is paid.</p>
          </div>
        </div>
        <section className="card stack">
          <MemoHashBadge hash={created.memoHash} />
          <SplitBar segments={segmentsFromSplits(created.splits)} height="lg" showLegend />
          <label className="field">
            Client pay link
            <input readOnly value={payUrl} />
          </label>
          <div className="header-actions">
            <a className="btn-primary" href={payUrl}>Open pay page</a>
            <Link className="btn-secondary" to="/">Back to Dashboard</Link>
            <QrCode value={payUrl} />
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <Link className="back-link" to="/">← Back to Dashboard</Link>
      <div className="page-header">
        <div>
          <h1>Create Invoice</h1>
          <p className="subtitle">Add line items, configure atomic multi-wallet splits, and preview the canonical SHA-256 MEMO_HASH.</p>
        </div>
        <button className="btn-secondary" type="button" onClick={loadSample} disabled={busy}>
          {busy ? "Funding Testnet wallets…" : "Load Sample Invoice"}
        </button>
      </div>
      {error ? <div className="alert error">{error}</div> : null}

      <div className="create-grid">
        <div className="stack">
          <section className="card">
            <div className="card-head"><h2>1. Client & Invoice Details</h2></div>
            <div className="form-grid">
              <label className="field">Invoice Number<input className="mono" readOnly value={invoiceId} /></label>
              <label className="field">Due Date<input value={formatDate(dueDate)} readOnly /></label>
              <label className="field">Client Name<input value={clientName} onChange={(e) => setClientName(e.target.value)} /></label>
              <label className="field">Client Email<input value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="ap@company.com" /></label>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>2. Line Items & Settlement Asset</h2>
              <div className="asset-toggle">
                <button type="button" className={asset === "USDC" ? "active" : ""} onClick={() => setAsset("USDC")}>USDC (Testnet)</button>
                <button type="button" className={asset === "XLM" ? "active" : ""} onClick={() => setAsset("XLM")}>XLM (Native)</button>
              </div>
            </div>
            {lineItems.map((item, index) => (
              <div className="line-item" key={index}>
                <input
                  placeholder="Description"
                  value={item.description}
                  onChange={(e) => setLineItems((rows) => rows.map((row, i) => i === index ? { ...row, description: e.target.value } : row))}
                />
                <input
                  className="qty"
                  value={item.quantity}
                  onChange={(e) => setLineItems((rows) => rows.map((row, i) => i === index ? { ...row, quantity: e.target.value } : row))}
                />
                <input
                  className="rate"
                  value={item.unitPrice}
                  onChange={(e) => setLineItems((rows) => rows.map((row, i) => i === index ? { ...row, unitPrice: e.target.value } : row))}
                />
                <div className="line-total">{formatAmount(totals.amounts[index] ?? "0", asset)}</div>
                <button className="btn-ghost" type="button" onClick={() => setLineItems((rows) => rows.filter((_, i) => i !== index))} disabled={lineItems.length === 1}>✕</button>
              </div>
            ))}
            <div className="subtotal-row">
              <button className="btn-ghost" type="button" onClick={() => setLineItems((rows) => [...rows, emptyItem()])}>+ Add Line Item</button>
              <strong className="mono">Subtotal: {formatAmount(totals.total, asset)}</strong>
            </div>
          </section>

          <section className="card split-card">
            <div className="card-head">
              <div>
                <h2>3. Atomic Auto-Split Builder (Multi-Op Transaction)</h2>
                <p className="caption">All recipients receive their exact share simultaneously in one Stellar transaction.</p>
              </div>
              <span className={allocated ? "alloc-ok" : "alloc-bad"}>
                {allocated ? "100% Allocated ✓" : `${percentSum}% — Must equal 100%`}
              </span>
            </div>
            <SplitBar segments={segmentsFromSplits(splits)} height="lg" showLegend />
            {splits.map((split, index) => (
              <div className="recipient-card" key={index}>
                <div className="recipient-top">
                  <i style={{ background: splitColor(index) }} />
                  <input
                    value={split.label}
                    onChange={(e) => setSplits((rows) => rows.map((row, i) => i === index ? { ...row, label: e.target.value } : row))}
                  />
                  <input
                    className={`mono ${split.destination && !isStellarAddress(split.destination) ? "invalid" : ""}`}
                    value={
                      focusedAddress === index || !split.destination
                        ? split.destination
                        : truncateKey(split.destination, 16, 4)
                    }
                    placeholder="G..."
                    onFocus={() => setFocusedAddress(index)}
                    onBlur={() => setFocusedAddress(null)}
                    onChange={(e) => setSplits((rows) => rows.map((row, i) => i === index ? { ...row, destination: e.target.value } : row))}
                  />
                  <label className="pct-wrap">
                    <input
                      className="pct"
                      value={split.percent}
                      onChange={(e) => setSplits((rows) => rows.map((row, i) => i === index ? { ...row, percent: e.target.value } : row))}
                    />
                    <span>%</span>
                  </label>
                  <div className="payout">{payouts[index] === "—" ? "—" : formatAmount(payouts[index], asset)}</div>
                  <button className="btn-ghost" type="button" disabled={splits.length === 1} onClick={() => setSplits((rows) => rows.filter((_, i) => i !== index))}>✕</button>
                </div>
                {split.destination && !isStellarAddress(split.destination) ? (
                  <span className="field-error">Enter a valid 56-char Stellar public key (G...)</span>
                ) : null}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Number(split.percent) || 0}
                  style={{
                    accentColor: splitColor(index),
                    ["--range-color" as string]: splitColor(index),
                    ["--range-fill" as string]: rangeFillCss(Number(split.percent) || 0),
                  }}
                  onChange={(e) => setSplits((rows) => rows.map((row, i) => i === index ? { ...row, percent: e.target.value } : row))}
                />
                <div className="range-scale"><span>0%</span><span>100%</span></div>
              </div>
            ))}
            <button
              className="btn-ghost"
              type="button"
              disabled={splits.length >= MAX_SPLITS}
              onClick={() => setSplits((rows) => [...rows, { label: "Recipient", destination: "", percent: "0" }])}
            >
              + Add Recipient
            </button>
          </section>
        </div>

        <aside className="card summary-card">
          <div className="eyebrow">Live Invoice Summary</div>
          <div className="summary-total mono">{formatAmount(totals.total, asset)}</div>
          <p className="caption">{splits.length} atomic payment ops · Est. fee {(splits.length * 0.00001).toFixed(5)} XLM</p>
          <hr className="hairline" />
          <div className="eyebrow">Payout Breakdown</div>
          {splits.map((split, index) => (
            <div className="payout-row" key={index}>
              <span><i style={{ background: splitColor(index) }} /> {split.label} ({split.percent || 0}%)</span>
              <strong className="mono">{payouts[index] === "—" ? "—" : formatAmount(payouts[index], asset)}</strong>
            </div>
          ))}
          <MemoHashBadge hash={previewHash} live />
          <button
            className="btn-primary wide"
            type="button"
            disabled={busy || !allocated || Number(totals.total) <= 0 || splits.some((split) => !isStellarAddress(split.destination))}
            onClick={onSubmit}
            style={{ marginTop: 16 }}
          >
            Create & Generate Pay Link →
          </button>
        </aside>
      </div>
    </main>
  );
}
