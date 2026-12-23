import type { InvoiceRecord, LineItemInput, SplitInput, VerifyResult } from "../shared/types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return body;
}

export function listInvoices() {
  return request<{ invoices: InvoiceRecord[] }>("/api/invoices");
}

export function getInvoice(id: string) {
  return request<{ invoice: InvoiceRecord }>(`/api/invoices/${id}`);
}

export function createInvoice(payload: {
  invoiceId?: string;
  issuerName: string;
  issuerAddress: string;
  clientName: string;
  asset: string;
  dueDate?: string;
  lineItems: LineItemInput[];
  splits: SplitInput[];
}) {
  return request<{ invoice: InvoiceRecord }>("/api/invoices", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createDemoWallets(asset: string) {
  return request<{
    asset: string;
    freelancer: string;
    subcontractor: string;
    taxReserve: string;
  }>("/api/demo/wallets", {
    method: "POST",
    body: JSON.stringify({ asset }),
  });
}

export function preparePayment(id: string, payer: string) {
  return request<{ xdr: string; memoHash: string; operationCount: number }>(
    `/api/invoices/${id}/prepare-payment`,
    {
      method: "POST",
      body: JSON.stringify({ payer }),
    },
  );
}

export function reconcilePayment(id: string, txHash: string) {
  return request<{ invoice: InvoiceRecord }>(`/api/invoices/${id}/reconcile`, {
    method: "POST",
    body: JSON.stringify({ txHash }),
  });
}

export function getReceipt(id: string) {
  return request<{
    invoice: unknown;
    memoHash: string;
    txHash: string;
    ledger: number | null;
    paidAt: string | null;
  }>(`/api/invoices/${id}/receipt`);
}

export function verifyReceipt(txHash: string, receipt: string) {
  return request<VerifyResult>("/api/verify", {
    method: "POST",
    body: JSON.stringify({ txHash, receipt }),
  });
}
