export default function WalletPayActions({
  onPayWallet,
  onJudgeDemo,
  isSubmitting = null,
  walletAvailable,
}: {
  invoiceId: string;
  amount: string;
  asset: "USDC" | "XLM";
  onPayWallet: () => Promise<void>;
  onJudgeDemo: () => Promise<void>;
  isSubmitting?: "wallet" | "demo" | null;
  walletAvailable: boolean;
}) {
  const busy = isSubmitting !== null;
  return (
    <div className="wallet-actions">
      <button
        className="btn-primary wide"
        type="button"
        disabled={busy}
        title={walletAvailable ? undefined : "Install Varial or Freighter, or use the judge demo"}
        onClick={() => onPayWallet()}
      >
        {isSubmitting === "wallet" ? "Waiting for wallet…" : "Pay with Freighter / Varial Wallet"}
      </button>
      <div className="demo-box">
        <button className="btn-secondary wide" type="button" disabled={busy} onClick={() => onJudgeDemo()}>
          {isSubmitting === "demo" ? "Running judge demo…" : "⚡ 1-Click Judge Demo (Friendbot Wallet)"}
        </button>
        <p>Zero-setup testing: auto-funds a Testnet keypair via Friendbot, executes the 3-op split, and stamps MEMO_HASH in ~5s.</p>
      </div>
    </div>
  );
}
