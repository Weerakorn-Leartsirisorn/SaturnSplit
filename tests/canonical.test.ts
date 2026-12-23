import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { canonicalizeInvoice, hashCanonicalInvoice, sha256Hex } from "../shared/canonical";
import { buildCanonicalInvoice } from "../shared/validate";

describe("canonical invoice hashing", () => {
  it("produces a stable SHA-256 MEMO_HASH for the same payload", async () => {
    const freelancer = Keypair.random().publicKey();
    const invoice = buildCanonicalInvoice({
      invoiceId: "inv_test_001",
      issuerName: "Northwind Studio",
      issuer: freelancer,
      client: "Orbit Client LLC",
      asset: "XLM",
      lineItems: [{ description: "Design sprint", quantity: "1", unitPrice: "100" }],
      splits: [
        { label: "Freelancer", destination: freelancer, percent: "70" },
        { label: "Subcontractor", destination: Keypair.random().publicKey(), percent: "20" },
        { label: "Tax Reserve", destination: Keypair.random().publicKey(), percent: "10" },
      ],
    });

    const first = await hashCanonicalInvoice(invoice);
    const second = await hashCanonicalInvoice(invoice);
    expect(first.memoHash).toBe(second.memoHash);
    expect(first.memoHash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.canonicalJson).toBe(canonicalizeInvoice(invoice));
    expect(await sha256Hex(first.canonicalJson)).toBe(first.memoHash);
  });

  it("changes the hash when a single cent is altered", async () => {
    const issuer = Keypair.random().publicKey();
    const invoice = buildCanonicalInvoice({
      invoiceId: "inv_test_002",
      issuerName: "Northwind Studio",
      issuer,
      client: "Orbit Client LLC",
      asset: "XLM",
      lineItems: [{ description: "Design sprint", quantity: "1", unitPrice: "100" }],
      splits: [{ label: "Freelancer", destination: issuer, percent: "100" }],
    });
    const original = await hashCanonicalInvoice(invoice);
    const tampered = await hashCanonicalInvoice({
      ...invoice,
      total: "100.0100000",
    });
    expect(tampered.memoHash).not.toBe(original.memoHash);
  });
});
