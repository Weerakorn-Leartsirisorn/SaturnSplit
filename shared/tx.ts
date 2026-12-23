import {
  Account,
  Asset,
  BASE_FEE,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { NETWORK_PASSPHRASE } from "./constants.js";
import { hexToBytes } from "./canonical.js";
import type { CanonicalInvoice } from "./types.js";

export function stellarAsset(invoice: CanonicalInvoice): Asset {
  if (invoice.asset.code === "XLM") {
    return Asset.native();
  }
  if (!invoice.asset.issuer) {
    throw new Error("USDC invoices require an issuer");
  }
  return new Asset(invoice.asset.code, invoice.asset.issuer);
}

export function buildAtomicSplitTransaction(params: {
  invoice: CanonicalInvoice;
  memoHash: string;
  payerPublicKey: string;
  sequence: string;
}): { xdr: string; fee: string; operationCount: number } {
  const { invoice, memoHash, payerPublicKey, sequence } = params;
  const account = new Account(payerPublicKey, sequence);
  const asset = stellarAsset(invoice);
  const fee = String(Number(BASE_FEE) * invoice.splits.length);
  const builder = new TransactionBuilder(account, {
    fee,
    networkPassphrase: Networks.TESTNET,
  });

  for (const split of invoice.splits) {
    builder.addOperation(
      Operation.payment({
        destination: split.destination,
        asset,
        amount: split.amount,
      }),
    );
  }

  const tx = builder
    .addMemo(Memo.hash(hexToBytes(memoHash)))
    .setTimeout(180)
    .build();

  if (tx.networkPassphrase !== NETWORK_PASSPHRASE && tx.networkPassphrase !== Networks.TESTNET) {
    throw new Error("Transaction was not built for Stellar Testnet");
  }

  return {
    xdr: tx.toXDR(),
    fee,
    operationCount: invoice.splits.length,
  };
}
