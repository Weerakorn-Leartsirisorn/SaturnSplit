import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { FRIENDBOT_URL, HORIZON_URL, NETWORK_PASSPHRASE, USDC_CODE, USDC_ISSUER } from "../shared/constants";

const horizon = new Horizon.Server(HORIZON_URL);
const DEMO_KEY = "invoicesync.demo.secret";

type WalletApi = {
  isConnected: () => Promise<{ isConnected: boolean }>;
  requestAccess: () => Promise<{ address: string; error?: { message: string } }>;
  signTransaction: (
    xdr: string,
    opts?: { network?: string; networkPassphrase?: string; address?: string },
  ) => Promise<{ signedTxXdr: string; signerAddress: string; error?: { message: string } }>;
};

async function loadWalletApi(): Promise<WalletApi | null> {
  try {
    const varial = await import("@stellar/varial-sdk");
    const connected = await varial.isConnected();
    if (connected.isConnected) {
      return varial as unknown as WalletApi;
    }
  } catch {
    // Varial is optional.
  }
  try {
    const freighter = await import("@stellar/freighter-api");
    const connected = await freighter.isConnected();
    if (connected.isConnected) {
      return freighter as unknown as WalletApi;
    }
  } catch {
    // Freighter is optional.
  }
  return null;
}

export async function detectBrowserWallet(): Promise<boolean> {
  return (await loadWalletApi()) !== null;
}

export async function connectBrowserWallet(): Promise<string> {
  const api = await loadWalletApi();
  if (!api) {
    throw new Error("Install Varial or Freighter to sign with a browser wallet.");
  }
  const access = await api.requestAccess();
  if (access.error) {
    throw new Error(access.error.message);
  }
  if (!access.address) {
    throw new Error("Wallet did not return an address");
  }
  return access.address;
}

export async function signWithBrowserWallet(xdr: string, address: string): Promise<string> {
  const api = await loadWalletApi();
  if (!api) {
    throw new Error("Browser wallet is not available");
  }
  const signed = await api.signTransaction(xdr, {
    network: "TESTNET",
    networkPassphrase: NETWORK_PASSPHRASE,
    address,
  });
  if (signed.error) {
    throw new Error(signed.error.message);
  }
  return signed.signedTxXdr;
}

export function getDemoPublicKey(): string | null {
  const existing = sessionStorage.getItem(DEMO_KEY);
  if (!existing) return null;
  try {
    return Keypair.fromSecret(existing).publicKey();
  } catch {
    return null;
  }
}

export function getOrCreateDemoKeypair(): Keypair {
  const existing = sessionStorage.getItem(DEMO_KEY);
  if (existing) {
    return Keypair.fromSecret(existing);
  }
  const keypair = Keypair.random();
  sessionStorage.setItem(DEMO_KEY, keypair.secret());
  return keypair;
}

export async function fundDemoAccount(publicKey: string): Promise<void> {
  const response = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!response.ok) {
    throw new Error(`Friendbot could not fund the demo wallet (${response.status})`);
  }
}

async function submit(keypair: Keypair, builder: TransactionBuilder): Promise<string> {
  const tx = builder.setTimeout(90).build();
  tx.sign(keypair);
  const result = await horizon.submitTransaction(tx);
  return result.hash;
}

export async function ensureDemoUsdc(keypair: Keypair, needed: string): Promise<void> {
  const usdc = new Asset(USDC_CODE, USDC_ISSUER);
  let account = await horizon.loadAccount(keypair.publicKey());
  const trust = account.balances.find(
    (balance) =>
      balance.asset_type !== "native" &&
      balance.asset_type !== "liquidity_pool_shares" &&
      "asset_code" in balance &&
      balance.asset_code === USDC_CODE &&
      balance.asset_issuer === USDC_ISSUER,
  );
  if (!trust) {
    await submit(
      keypair,
      new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET }).addOperation(
        Operation.changeTrust({ asset: usdc }),
      ),
    );
    account = await horizon.loadAccount(keypair.publicKey());
  }
  const current = account.balances.find(
    (balance) =>
      balance.asset_type !== "native" &&
      "asset_code" in balance &&
      balance.asset_code === USDC_CODE,
  );
  const have = Number(current && "balance" in current ? current.balance : "0");
  if (have >= Number(needed)) return;

  const destAmount = (Number(needed) - have + 0.01).toFixed(7);
  await submit(
    keypair,
    new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET }).addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: "5000",
        destination: keypair.publicKey(),
        destAsset: usdc,
        destAmount,
        path: [],
      }),
    ),
  );
}

export async function signWithDemoWallet(xdr: string): Promise<{ signedXdr: string; publicKey: string }> {
  const keypair = getOrCreateDemoKeypair();
  const tx = TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
  tx.sign(keypair);
  return { signedXdr: tx.toXDR(), publicKey: keypair.publicKey() };
}

export async function submitSignedXdr(signedXdr: string): Promise<string> {
  const tx = TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);
  const result = await horizon.submitTransaction(tx);
  return result.hash;
}
