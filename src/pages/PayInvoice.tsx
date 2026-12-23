import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getInvoice, preparePayment, reconcilePayment } from "../api";
import MemoHashBadge from "../components/MemoHashBadge";
import QrCode from "../components/QrCode";
import SplitBar, { segmentsFromSplits } from "../components/SplitBar";
import StatusBadge from "../components/StatusBadge";
import TxHashLink from "../components/TxHashLink";
import WalletPayActions from "../components/WalletPayActions";
import { addDays, formatAmount, formatDate, splitColor, truncateKey } from "../format";
import type { InvoiceRecord } from "../../shared/types";
import {
  connectBrowserWallet,
  detectBrowserWallet,
  ensureDemoUsdc,
  fundDemoAccount,
  getOrCreateDemoKeypair,
  signWithBrowserWallet,
  signWithDemoWallet,
  submitSignedXdr,
} from "../wallet";

export default function PayInvoice() {
  const { id = "" } = useParams();
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState<"wallet" | "demo" | null>(null);
  const [walletAvailable, setWalletAvailable] = useState(false);

  useEffect(() => {
    detectBrowserWallet().then(setWalletAvailable).catch(() => setWalletAvailable(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      getInvoice(id)
        .then((data) => {
          if (!cancelled) setInvoice(data.invoice);
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Invoice not found");
        });
    };
    load();
    const timer = window.setInterval(load, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [id]);

  async function pay(mode: "wallet" | "demo") {
    if (!invoice) return;
    setSubmitting(mode);
    setError("");
    setStep(1);
    try {
      let payer = "";
      if (mode === "wallet") {
        payer = await connectBrowserWallet();
      } else {
        const demo = getOrCreateDemoKeypair();
        payer = demo.publicKey();
        await fundDemoAccount(payer);
        if (invoice.assetCode === "USDC") {
          await ensureDemoUsdc(demo, invoice.total);
        }
      }
      setStep(2);
      const prepared = await preparePayment(invoice.id, payer);
      const signedXdr =
        mode === "wallet"
          ? await signWithBrowserWallet(prepared.xdr, payer)
          : (await signWithDemoWallet(prepared.xdr)).signedXdr;
      const hash = await submitSignedXdr(signedXdr);
      setStep(3);
      const reconciled = await reconcilePayment(invoice.id, hash);
      setInvoice(reconciled.invoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed");
      setStep(0);
    } finally {
      setSubmitting(null);
    }
  }

  if (!invoice) {
    return <main className="page checkout"><p className="subtitle">{error || "Loading invoice…"}</p></main>;
  }

  const paid = invoice.status === "PAID";

  return (
    <main className="page checkout">
      <section className="card invoice-hero">
        <div>
          <div className="status-row">
            <span className="eyebrow">Invoice {invoice.id}</span>
            <StatusBadge status={invoice.status} size="md" />
          </div>
          <h1 style={{ fontSize: 22, marginTop: 8 }}>{invoice.issuerName} → {invoice.clientName}</h1>
          <p className="caption">
            Issued {formatDate(invoice.createdAt)} · Due {formatDate(addDays(invoice.createdAt, 7))} · Issuer {truncateKey(invoice.issuerAddress, 4, 4)}
          </p>
        </div>
        <div>
          <div className="eyebrow">Amount Due</div>
          <div className="hero-amount mono">{formatAmount(invoice.total, invoice.assetCode)}</div>
          <div className="settle-note">Stellar Testnet · ~5s settlement</div>
        </div>
      </section>

      <div className="pay-grid">
        <div className="stack">
          <section className="card">
            <h2>Invoice Breakdown</h2>
            {invoice.lineItems.map((item) => (
              <div className="breakdown-row" key={item.description}>
                <span>{item.description}</span>
                <strong className="mono">{formatAmount(item.amount, invoice.assetCode)}</strong>
              </div>
            ))}
            <div className="total-row">
              <strong>Total Due</strong>
              <strong className="mono">{formatAmount(invoice.total, invoice.assetCode)}</strong>
            </div>
          </section>

          <section className="card split-card">
            <div className="card-head">
              <h2>Atomic Split Flow</h2>
              <span className="ops-pill">1 Single Tx · {invoice.splits.length} Ops</span>
            </div>
            <div className="source-pill">
              <span>Your Single Payment</span>
              <span className="mono">{formatAmount(invoice.total, invoice.assetCode)}</span>
            </div>
            <div className="flow-label">↓ Splits atomically on Stellar Horizon into {invoice.splits.length} wallets ↓</div>
            <SplitBar segments={segmentsFromSplits(invoice.splits)} height="md" />
            {invoice.splits.map((split, index) => (
              <div className="dest-card" key={split.destination}>
                <div>
                  <div><i style={{ background: splitColor(index) }} /> {split.label} · {split.percent}%</div>
                  <div className="cell-sub mono">{truncateKey(split.destination, 6, 4)}</div>
                </div>
                <strong className="mono">{formatAmount(split.amount, invoice.assetCode)}</strong>
              </div>
            ))}
          </section>

          <MemoHashBadge hash={invoice.memoHash} />
        </div>

        <aside className="card summary-card">
          {paid ? (
            <div className="paid-card">
              <StatusBadge status="PAID" size="md" />
              <h2>PAID & SETTLED</h2>
              <TxHashLink txHash={invoice.txHash} />
              <Link className="btn-primary wide" to={`/verify?tx=${invoice.txHash}`}>
                Verify Receipt Proof →
              </Link>
            </div>
          ) : (
            <>
              <h2>Pay with Stellar Wallet</h2>
              <div className="qr-wrap">
                <QrCode value={`${window.location.origin}/pay/${invoice.id}`} />
                <p className="caption">Scan with any Stellar SEP-0007 wallet</p>
              </div>
              <div className="or-line">— or pay directly in browser —</div>
              {error ? <div className="alert error">{error}</div> : null}
              <WalletPayActions
                invoiceId={invoice.id}
                amount={invoice.total}
                asset={invoice.assetCode}
                walletAvailable={walletAvailable}
                isSubmitting={submitting}
                onPayWallet={() => pay("wallet")}
                onJudgeDemo={() => pay("demo")}
              />
              {step > 0 ? (
                <div className="steps">
                  <div className={`step ${step === 1 ? "active" : step > 1 ? "done" : ""}`}>1. Funding Testnet keypair via Friendbot</div>
                  <div className={`step ${step === 2 ? "active" : step > 2 ? "done" : ""}`}>2. Submitting {invoice.splits.length}-op atomic split + MEMO_HASH</div>
                  <div className={`step ${step === 3 ? "active" : ""}`}>3. Confirmed on Horizon</div>
                </div>
              ) : null}
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
