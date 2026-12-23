import { CANONICAL_VERSION } from "./constants.js";
import type { CanonicalInvoice } from "./types.js";

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    const sorted: Record<string, unknown> = {};
    for (const [key, nested] of entries) {
      sorted[key] = sortValue(nested);
    }
    return sorted;
  }
  return value;
}

export function canonicalStringify(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

export function canonicalizeInvoice(invoice: CanonicalInvoice): string {
  return canonicalStringify({
    ...invoice,
    v: invoice.v ?? CANONICAL_VERSION,
  });
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashCanonicalInvoice(invoice: CanonicalInvoice): Promise<{
  canonicalJson: string;
  memoHash: string;
}> {
  const canonicalJson = canonicalizeInvoice(invoice);
  const memoHash = await sha256Hex(canonicalJson);
  return { canonicalJson, memoHash };
}

export function hexToBytes(hex: string): Uint8Array {
  const normalized = hex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    throw new Error("Expected a 32-byte hex hash");
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function base64ToHex(value: string): string {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytesToHex(bytes);
}

export function parseReceiptJson(raw: string): CanonicalInvoice {
  const parsed = JSON.parse(raw) as CanonicalInvoice;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Receipt JSON must be an object");
  }
  if (!parsed.invoiceId || !parsed.issuer || !parsed.client || !parsed.total || !parsed.asset) {
    throw new Error("Receipt JSON is missing required invoice fields");
  }
  if (!Array.isArray(parsed.lineItems) || !Array.isArray(parsed.splits)) {
    throw new Error("Receipt JSON must include lineItems and splits arrays");
  }
  return parsed;
}
