import { useState } from "react";

export default function MemoHashBadge({
  hash,
  variant = "card",
  label = "TAMPER-PROOF MEMO_HASH STAMP",
  live = false,
}: {
  hash: string;
  variant?: "compact" | "card";
  label?: string;
  live?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!hash) return;
    await navigator.clipboard.writeText(hash);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  if (variant === "compact") {
    return <code className="memo-compact">{hash || "—"}</code>;
  }

  return (
    <div className="memo-card">
      <div className="memo-card-head">
        <span className="eyebrow">
          {!live ? <span className="memo-shield" aria-hidden="true">🛡</span> : null}
          {label}
        </span>
        {live ? <span className="live-pill">AUTO-UPDATED</span> : null}
      </div>
      <div className="memo-hash-box">
        <code>{hash || "Fill the form to compute the hash."}</code>
        {hash ? (
          <button type="button" className="btn-text" onClick={copy}>
            {copied ? "Copied ✓" : "Copy"}
          </button>
        ) : null}
      </div>
      <p>Canonical JSON hash stamped into the Stellar transaction memo. Altering even 1¢ invalidates verification.</p>
    </div>
  );
}
