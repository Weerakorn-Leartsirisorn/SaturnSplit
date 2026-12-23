import { sql } from "./db.js";
import { serializeDateOnly } from "../shared/dates.js";
import type { AssetCode, CanonicalLineItem, CanonicalSplit, InvoiceRecord, InvoiceStatus } from "../shared/types.js";

interface InvoiceRow {
  id: string;
  client_name: string;
  issuer_name: string;
  issuer_address: string;
  asset_code: string;
  asset_issuer: string | null;
  line_items: string;
  splits: string;
  total: string;
  memo_hash: string;
  canonical_json: string;
  status: string;
  tx_hash: string | null;
  ledger: string | number | null;
  paid_at: string | Date | null;
  created_at: string | Date;
  due_date: string | Date | null;
}

function asIso(value: string | Date | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapRow(row: InvoiceRow): InvoiceRecord {
  return {
    id: row.id,
    clientName: row.client_name,
    issuerName: row.issuer_name,
    issuerAddress: row.issuer_address,
    assetCode: row.asset_code as AssetCode,
    assetIssuer: row.asset_issuer,
    lineItems: JSON.parse(row.line_items) as CanonicalLineItem[],
    splits: JSON.parse(row.splits) as CanonicalSplit[],
    total: row.total,
    memoHash: row.memo_hash,
    canonicalJson: row.canonical_json,
    status: row.status as InvoiceStatus,
    txHash: row.tx_hash,
    ledger: row.ledger === null ? null : Number(row.ledger),
    paidAt: asIso(row.paid_at),
    createdAt: asIso(row.created_at) ?? new Date().toISOString(),
    dueDate: serializeDateOnly(row.due_date),
  };
}

export async function insertInvoice(invoice: InvoiceRecord): Promise<InvoiceRecord> {
  await sql(
    `insert into invoices (
      id, client_name, issuer_name, issuer_address, asset_code, asset_issuer,
      line_items, splits, total, memo_hash, canonical_json, status, created_at, due_date
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      invoice.id,
      invoice.clientName,
      invoice.issuerName,
      invoice.issuerAddress,
      invoice.assetCode,
      invoice.assetIssuer,
      JSON.stringify(invoice.lineItems),
      JSON.stringify(invoice.splits),
      invoice.total,
      invoice.memoHash,
      invoice.canonicalJson,
      invoice.status,
      invoice.createdAt,
      invoice.dueDate,
    ],
  );
  return invoice;
}

export async function listInvoices(): Promise<InvoiceRecord[]> {
  const rows = await sql<InvoiceRow>("select * from invoices order by created_at desc");
  return rows.map(mapRow);
}

export async function getInvoice(id: string): Promise<InvoiceRecord | null> {
  const rows = await sql<InvoiceRow>("select * from invoices where id = $1", [id]);
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function listPendingInvoices(): Promise<InvoiceRecord[]> {
  const rows = await sql<InvoiceRow>("select * from invoices where status = $1 order by created_at asc", [
    "PENDING",
  ]);
  return rows.map(mapRow);
}

export async function markInvoicePaid(params: {
  id: string;
  txHash: string;
  ledger: number;
  paidAt: string;
}): Promise<InvoiceRecord | null> {
  await sql(
    `update invoices
     set status = $2, tx_hash = $3, ledger = $4, paid_at = $5
     where id = $1 and status = $6`,
    [params.id, "PAID", params.txHash, params.ledger, params.paidAt, "PENDING"],
  );
  return getInvoice(params.id);
}
