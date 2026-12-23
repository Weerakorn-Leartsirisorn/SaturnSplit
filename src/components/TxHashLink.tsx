import { STELLAR_EXPERT_TX } from "../../shared/constants";

export default function TxHashLink({ txHash }: { txHash: string | null; network?: "testnet" | "public" }) {
  if (!txHash) {
    return <span className="awaiting">Awaiting payment</span>;
  }
  return (
    <a className="tx-link" href={`${STELLAR_EXPERT_TX}/${txHash}`} target="_blank" rel="noreferrer">
      {txHash.slice(0, 6)}...{txHash.slice(-4)} ↗
    </a>
  );
}
