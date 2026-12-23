import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { listInvoices, verifyReceipt } from "../api";
import JsonEditor from "../components/JsonEditor";
import SplitBar, { segmentsFromSplits } from "../components/SplitBar";
import { formatAmount, formatSettled, splitColor, truncateKey } from "../format";
import { parseReceiptJson } from "../../shared/canonical";
import { verifyReceiptAgainstHorizon } from "../../shared/verify";
import type { VerifyResult } from "../../shared/types";
import { STELLAR_EXPERT_TX } from "../../shared/constants";

function pretty(value: unknown): string {
  const receipt = value as {
    invoiceId?: string;
    issuer?: string;
    issuerName?: string;
    client?: string;
    asset?: unknown;
    total?: string;
    splits?: unknown;
    lineItems?: unknown;
    v?: number;
  };
  return JSON.stringify(
    {
      invoiceId: receipt.invoiceId,
      issuer: receipt.issuer,
      client: receipt.client,
      asset: receipt.asset,
      total: receipt.total,
      splits: receipt.splits,
      lineItems: receipt.lineItems,
      issuerName: receipt.issuerName,
      v: receipt.v,
    },
    null,
    2,
  );
}

export default function Verify() {
  const [params] = useSearchParams();
  const [txHash, setTxHash] = useState(params.get("tx") ?? "");
  const [receipt, setReceipt] = useState("");
  const [original, setOriginal] = useState("");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState("");
  const [jsonError, setJsonError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadReceiptForHash(hash: string) {
    const data = await listInvoices();
    const match = data.invoices.find((invoice) => invoice.txHash === hash);
    if (match) {
      const formatted = pretty(JSON.parse(match.canonicalJson));
      setReceipt(formatted);
      setOriginal(formatted);
      return formatted;
    }
    return "";
  }

  async function runVerify(hash: string, json: string) {
    setBusy(true);
    setError("");
    try {
      parseReceiptJson(json);
      setJsonError("");
    } catch {
      setJsonError("Invalid JSON syntax — fix syntax to recompute SHA-256");
      setBusy(false);
      return;
    }
    try {
      const live = await verifyReceiptAgainstHorizon(hash.trim(), json);
      setResult(live);
    } catch {
      try {
        setResult(await verifyReceipt(hash.trim(), json));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Verification failed");
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const hash = params.get("tx");
    if (!hash) return;
    setTxHash(hash);
    loadReceiptForHash(hash)
      .then((json) => {
        if (json) return runVerify(hash, json);
        return undefined;
      })
      .catch(() => undefined);
  }, [params]);

  useEffect(() => {
    if (!txHash || !receipt || !result) return;
    const timer = window.setTimeout(() => {
      runVerify(txHash, receipt).catch(() => undefined);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  const parsed = useMemo(() => {
    try {
      return parseReceiptJson(receipt);
    } catch {
      return null;
    }
  }, [receipt]);

  const tampered = result?.status === "TAMPERED" || result?.status === "MISMATCH";
  const verified = result?.ok === true;

  async function loadDemo() {
    const data = await listInvoices();
    const paid = data.invoices.find((invoice) => invoice.status === "PAID" && invoice.txHash);
    if (!paid?.txHash) {
      setError("No paid invoice is available yet. Pay a sample invoice first.");
      return;
    }
    setTxHash(paid.txHash);
    const json = pretty(JSON.parse(paid.canonicalJson));
    setReceipt(json);
    setOriginal(json);
    await runVerify(paid.txHash, json);
  }

  function editOneCent() {
    if (!parsed) return;
    const decimals = parsed.total.includes(".") ? parsed.total.split(".")[1]?.length ?? 2 : 2;
    const next = { ...parsed, total: (Number(parsed.total) + 0.01).toFixed(Math.max(decimals, 2)) };
    setReceipt(pretty(next));
  }

  const onChainTotal = result?.payments.reduce((sum, payment) => sum + Number(payment.amount), 0) ?? 0;

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Tamper-Proof Receipt Verification</h1>
          <p className="subtitle">Compare any SaturnSplit receipt JSON against its immutable on-chain MEMO_HASH on live Stellar Horizon Testnet.</p>
        </div>
      </div>

      <section className="card verify-bar">
        <label className="field">
          Stellar Testnet Transaction Hash
          <input className="mono" value={txHash} onChange={(e) => setTxHash(e.target.value)} />
        </label>
        <button className="btn-primary" type="button" disabled={busy} onClick={() => runVerify(txHash, receipt)}>
          {busy ? "Querying Horizon…" : "Verify on Horizon"}
        </button>
      </section>

      {!result && !receipt ? (
        <button className="btn-secondary" type="button" onClick={loadDemo}>Load Demo Verified Receipt</button>
      ) : null}
      {error ? <div className="alert error">{error}</div> : null}
      {jsonError ? <div className="alert warn">{jsonError}</div> : null}
      {result?.status === "NOT_FOUND" ? (
        <div className="alert error">Transaction not found on Stellar Testnet Horizon</div>
      ) : null}

      {result && (verified || tampered) ? (
        <section className={`status-banner ${verified ? "verified" : "tampered"}`}>
          <div className="banner-head">
            <div className="banner-title">
              <span className={`icon-circle ${verified ? "ok" : "bad"}`}>{verified ? "✓" : "✕"}</span>
              <div>
                <h2>{verified ? "VERIFIED ON STELLAR" : "TAMPERED / HASH MISMATCH"}</h2>
                <p className="caption">
                  {verified
                    ? `Cryptographic proof confirmed · Ledger #${result.ledger}${result.createdAt ? ` · Settled ${formatSettled(result.createdAt)}` : ""}`
                    : `Receipt JSON was modified${parsed ? ` (+0.01 ${parsed.asset.code})` : ""} — computed SHA-256 does not match the immutable on-chain MEMO_HASH.`}
                </p>
              </div>
            </div>
            {verified ? (
              <a className="btn-secondary" href={`${STELLAR_EXPERT_TX}/${result.txHash}`} target="_blank" rel="noreferrer">
                View on Stellar Expert ↗
              </a>
            ) : (
              <button className="btn-secondary" type="button" onClick={() => setReceipt(original)}>
                Reset Original Receipt
              </button>
            )}
          </div>
          <div className="hash-compare">
            <div className="hash-box">
              <div className="card-head">
                <span className="eyebrow">On-chain MEMO_HASH (Horizon)</span>
                <span className="mini-pill green">IMMUTABLE</span>
              </div>
              <code>{result.onChainMemoHex}</code>
            </div>
            <div className={`hash-box ${verified ? "" : "mismatch"}`}>
              <div className="card-head">
                <span className="eyebrow">Computed Receipt SHA-256</span>
                <span className={`mini-pill ${verified ? "green" : ""}`} style={verified ? undefined : { background: "#fef2f2", color: "#dc2626" }}>
                  {verified ? "EXACT MATCH ✓" : "MISMATCH ✕"}
                </span>
              </div>
              <code>{result.computedMemoHex}</code>
            </div>
          </div>
        </section>
      ) : null}

      {receipt ? (
      <div className="verify-grid">
        <section className="card">
          <div className="card-head">
            <h2>Editable Receipt JSON</h2>
            {tampered ? (
              <span className="mini-pill" style={{ background: "#fef2f2", color: "#dc2626" }}>1 cent edited (+0.01)</span>
            ) : (
              <button className="btn-text" type="button" onClick={editOneCent}>Edit 1¢ to test tamper detection</button>
            )}
          </div>
          <JsonEditor value={receipt} original={original || receipt} onChange={setReceipt} />
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Parsed On-Chain Split Transfers</h2>
            <span className="count-pill">
              {result?.payments.length ?? 0} Ops · {formatAmount(onChainTotal.toFixed(7), parsed?.asset.code ?? "XLM")}
            </span>
          </div>
          {parsed ? <SplitBar segments={segmentsFromSplits(parsed.splits)} height="md" /> : null}
          <table className="split-table">
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Destination</th>
                <th>Share</th>
                <th>Settled</th>
              </tr>
            </thead>
            <tbody>
              {(parsed?.splits ?? []).map((split, index) => {
                const payment = result?.payments.find((item) => item.to === split.destination);
                return (
                  <tr key={split.destination}>
                    <td><i style={{ background: splitColor(index) }} /> {split.label}</td>
                    <td className="mono">{truncateKey(split.destination, 6, 4)}</td>
                    <td>{split.percent}%</td>
                    <td className="mono">{formatAmount(payment?.amount ?? split.amount, parsed?.asset.code ?? "XLM")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {verified ? (
            <div className="callout ok split-callout">
              <span>All {result?.payments.length} operations confirmed in 1 atomic transaction.</span>
              <a href={`${STELLAR_EXPERT_TX}/${result?.txHash}`} target="_blank" rel="noreferrer">Stellar Expert ↗</a>
            </div>
          ) : null}
          {tampered && parsed ? (
            <div className="callout bad">
              On-chain immutable settlement ({formatAmount(onChainTotal.toFixed(7), parsed.asset.code)}) does not match edited receipt ({formatAmount(parsed.total, parsed.asset.code)}).
            </div>
          ) : null}
        </section>
      </div>
      ) : null}
    </main>
  );
}
