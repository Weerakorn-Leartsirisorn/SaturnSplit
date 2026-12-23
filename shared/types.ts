export type AssetCode = "XLM" | "USDC";

export type InvoiceStatus = "PENDING" | "PAID";

export interface LineItemInput {
  description: string;
  quantity: string;
  unitPrice: string;
}

export interface SplitInput {
  label: string;
  destination: string;
  percent: string;
}

export interface CanonicalAsset {
  code: AssetCode;
  issuer: string | null;
}

export interface CanonicalLineItem {
  description: string;
  quantity: string;
  unitPrice: string;
  amount: string;
}

export interface CanonicalSplit {
  label: string;
  destination: string;
  percent: string;
  amount: string;
}

export interface CanonicalInvoice {
  v: number;
  invoiceId: string;
  issuerName: string;
  issuer: string;
  client: string;
  lineItems: CanonicalLineItem[];
  total: string;
  asset: CanonicalAsset;
  splits: CanonicalSplit[];
}

export interface InvoiceRecord {
  id: string;
  clientName: string;
  issuerName: string;
  issuerAddress: string;
  assetCode: AssetCode;
  assetIssuer: string | null;
  lineItems: CanonicalLineItem[];
  splits: CanonicalSplit[];
  total: string;
  memoHash: string;
  canonicalJson: string;
  status: InvoiceStatus;
  txHash: string | null;
  ledger: number | null;
  paidAt: string | null;
  createdAt: string;
  dueDate: string;
}

export interface HorizonPaymentOp {
  id: string;
  type: string;
  from: string;
  to: string;
  amount: string;
  assetCode: string;
  assetIssuer: string | null;
}

export interface VerifyResult {
  ok: boolean;
  status: "VERIFIED" | "TAMPERED" | "MISMATCH" | "NOT_FOUND" | "INVALID";
  message: string;
  txHash: string;
  memoType: string | null;
  onChainMemoHex: string | null;
  computedMemoHex: string | null;
  ledger: number | null;
  createdAt: string | null;
  sourceAccount: string | null;
  payments: HorizonPaymentOp[];
  splitChecks: Array<{
    destination: string;
    expectedAmount: string;
    actualAmount: string | null;
    matched: boolean;
  }>;
}
