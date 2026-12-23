import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { FRIENDBOT_URL, HORIZON_URL, USDC_CODE, USDC_ISSUER } from "../shared/constants.js";
import { fetchAccount } from "../shared/horizon.js";
import type { CanonicalInvoice } from "../shared/types.js";

export const horizon = new Horizon.Server(HORIZON_URL);
const usdc = new Asset(USDC_CODE, USDC_ISSUER);

export async function fundWithFriendbot(publicKey: string): Promise<void> {
  const response = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Friendbot funding failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

async function submitSigned(
  keypair: Keypair,
  build: (account: Awaited<ReturnType<Horizon.Server["loadAccount"]>>) => ReturnType<TransactionBuilder["build"]>,
): Promise<string> {
  const account = await horizon.loadAccount(keypair.publicKey());
  const tx = build(account);
  tx.sign(keypair);
  const result = await horizon.submitTransaction(tx);
  return result.hash;
}

export async function ensureUsdcTrustline(keypair: Keypair): Promise<void> {
  const account = await fetchAccount(keypair.publicKey());
  const hasTrust = account?.balances.some(
    (balance) => balance.asset_code === USDC_CODE && balance.asset_issuer === USDC_ISSUER,
  );
  if (hasTrust) return;
  await submitSigned(keypair, (loaded) =>
    new TransactionBuilder(loaded, {
      fee: BASE_FEE,
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.changeTrust({ asset: usdc }))
      .setTimeout(60)
      .build(),
  );
}

export async function createDemoRecipient(assetCode: "XLM" | "USDC"): Promise<string> {
  const keypair = Keypair.random();
  await fundWithFriendbot(keypair.publicKey());
  if (assetCode === "USDC") {
    await ensureUsdcTrustline(keypair);
  }
  return keypair.publicKey();
}

export async function assertPayableInvoice(invoice: CanonicalInvoice, payer: string): Promise<void> {
  const payerAccount = await fetchAccount(payer);
  if (!payerAccount) {
    throw new Error("Payer account is not funded on Stellar Testnet");
  }
  if (invoice.asset.code === "USDC") {
    const payerHasUsdc = payerAccount.balances.some(
      (balance) => balance.asset_code === USDC_CODE && balance.asset_issuer === USDC_ISSUER,
    );
    if (!payerHasUsdc) {
      throw new Error("Payer needs a USDC trustline before paying this invoice");
    }
  }
  for (const split of invoice.splits) {
    const destination = await fetchAccount(split.destination);
    if (!destination) {
      throw new Error(`Split recipient ${split.label} is not funded on Testnet`);
    }
    if (invoice.asset.code === "USDC") {
      const hasTrust = destination.balances.some(
        (balance) => balance.asset_code === USDC_CODE && balance.asset_issuer === USDC_ISSUER,
      );
      if (!hasTrust) {
        throw new Error(`Split recipient ${split.label} is missing a USDC trustline`);
      }
    }
  }
}

export async function loadSequence(publicKey: string): Promise<string> {
  const account = await horizon.loadAccount(publicKey);
  return account.sequenceNumber();
}
