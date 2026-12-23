import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK_PASSPHRASE } from "../shared/constants";
import { verifyReceiptAgainstHorizon } from "../shared/verify";

const base = process.env.INVOICESYNC_URL ?? "http://127.0.0.1:8787";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `${path} failed (${response.status})`);
  }
  return body;
}

async function friendbot(address: string) {
  const response = await fetch(`https://friendbot.stellar.org?addr=${address}`);
  if (!response.ok) throw new Error(`Friendbot failed for ${address}`);
}

async function main() {
  const wallets = await api<{ freelancer: string; subcontractor: string; taxReserve: string }>(
    "/api/demo/wallets",
    { method: "POST", body: JSON.stringify({ asset: "XLM" }) },
  );

  const created = await api<{ invoice: { id: string; memoHash: string; canonicalJson: string; total: string } }>(
    "/api/invoices",
    {
      method: "POST",
      body: JSON.stringify({
        issuerName: "Northwind Studio",
        issuerAddress: wallets.freelancer,
        clientName: "Orbit Client LLC",
        asset: "XLM",
        lineItems: [
          { description: "Brand identity sprint", quantity: "1", unitPrice: "8" },
          { description: "Launch landing page", quantity: "1", unitPrice: "2" },
        ],
        splits: [
          { label: "Freelancer", destination: wallets.freelancer, percent: "70" },
          { label: "Subcontractor", destination: wallets.subcontractor, percent: "20" },
          { label: "Tax Reserve", destination: wallets.taxReserve, percent: "10" },
        ],
      }),
    },
  );

  const payer = Keypair.random();
  await friendbot(payer.publicKey());
  const prepared = await api<{ xdr: string }>(`/api/invoices/${created.invoice.id}/prepare-payment`, {
    method: "POST",
    body: JSON.stringify({ payer: payer.publicKey() }),
  });
  const tx = TransactionBuilder.fromXDR(prepared.xdr, NETWORK_PASSPHRASE);
  tx.sign(payer);
  const { Horizon } = await import("@stellar/stellar-sdk");
  const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
  const submitted = await horizon.submitTransaction(tx);

  const reconciled = await api<{ invoice: { status: string; txHash: string | null } }>(
    `/api/invoices/${created.invoice.id}/reconcile`,
    { method: "POST", body: JSON.stringify({ txHash: submitted.hash }) },
  );
  if (reconciled.invoice.status !== "PAID") {
    throw new Error("Invoice did not reconcile to PAID");
  }

  const verified = await verifyReceiptAgainstHorizon(submitted.hash, created.invoice.canonicalJson);
  if (!verified.ok) {
    throw new Error(`Verification failed: ${verified.message}`);
  }

  const tampered = created.invoice.canonicalJson.replace(created.invoice.total, "10.0100000");
  const failed = await verifyReceiptAgainstHorizon(submitted.hash, tampered);
  if (failed.ok || failed.status !== "TAMPERED") {
    throw new Error("Tamper detection did not flag the edited receipt");
  }

  console.log(
    JSON.stringify(
      {
        invoiceId: created.invoice.id,
        txHash: submitted.hash,
        memoHash: created.invoice.memoHash,
        verified: verified.status,
        tamper: failed.status,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
