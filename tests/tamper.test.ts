import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import { canonicalizeInvoice, hashCanonicalInvoice } from "../shared/canonical";
import { buildCanonicalInvoice } from "../shared/validate";
import { receiptLooksTampered } from "../shared/verify";

describe("tamper detection", () => {
  it("flags a receipt after one character or one cent is changed", async () => {
    const issuer = Keypair.random().publicKey();
    const invoice = buildCanonicalInvoice({
      invoiceId: "inv_tamper_001",
      issuerName: "Northwind Studio",
      issuer,
      client: "Orbit Client LLC",
      asset: "USDC",
      lineItems: [{ description: "Retainer", quantity: "1", unitPrice: "25.50" }],
      splits: [{ label: "Freelancer", destination: issuer, percent: "100" }],
    });
    const { canonicalJson, memoHash } = await hashCanonicalInvoice(invoice);

    const oneCent = JSON.parse(canonicalJson) as typeof invoice;
    oneCent.total = "25.5100000";
    expect(receiptLooksTampered(canonicalJson, JSON.stringify(oneCent))).toBe(true);
    const tamperedHash = await hashCanonicalInvoice(oneCent);
    expect(tamperedHash.memoHash).not.toBe(memoHash);

    const oneChar = canonicalJson.replace("Orbit Client LLC", "Orbit Client LLD");
    expect(receiptLooksTampered(canonicalJson, oneChar)).toBe(true);
    expect(canonicalizeInvoice(invoice)).toBe(canonicalJson);
  });
});
