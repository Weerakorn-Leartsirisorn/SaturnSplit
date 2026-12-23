import { describe, expect, it } from "vitest";
import { Keypair, Memo, Networks, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { hashCanonicalInvoice, hexToBytes } from "../shared/canonical";
import { buildCanonicalInvoice } from "../shared/validate";
import { buildAtomicSplitTransaction } from "../shared/tx";

describe("atomic multi-op XDR", () => {
  it("builds one Testnet transaction with a payment per split and Memo.hash", async () => {
    const freelancer = Keypair.random();
    const subcontractor = Keypair.random();
    const tax = Keypair.random();
    const payer = Keypair.random();

    const invoice = buildCanonicalInvoice({
      invoiceId: "inv_xdr_001",
      issuerName: "Northwind Studio",
      issuer: freelancer.publicKey(),
      client: "Orbit Client LLC",
      asset: "XLM",
      lineItems: [{ description: "Design sprint", quantity: "1", unitPrice: "50" }],
      splits: [
        { label: "Freelancer", destination: freelancer.publicKey(), percent: "70" },
        { label: "Subcontractor", destination: subcontractor.publicKey(), percent: "20" },
        { label: "Tax Reserve", destination: tax.publicKey(), percent: "10" },
      ],
    });
    const { memoHash } = await hashCanonicalInvoice(invoice);
    const built = buildAtomicSplitTransaction({
      invoice,
      memoHash,
      payerPublicKey: payer.publicKey(),
      sequence: "1",
    });

    const parsed = TransactionBuilder.fromXDR(built.xdr, Networks.TESTNET);
    expect(parsed).toBeInstanceOf(Transaction);
    const tx = parsed as Transaction;
    expect(built.operationCount).toBe(3);
    expect(tx.operations).toHaveLength(3);
    expect(tx.operations.every((op) => op.type === "payment")).toBe(true);
    expect(tx.memo.type).toBe(Memo.hash(hexToBytes(memoHash)).type);
    const memoBytes = tx.memo.value as Uint8Array;
    expect([...memoBytes]).toEqual([...hexToBytes(memoHash)]);
    expect(tx.operations.map((op) => (op.type === "payment" ? op.destination : ""))).toEqual([
      freelancer.publicKey(),
      subcontractor.publicKey(),
      tax.publicKey(),
    ]);
  });
});
