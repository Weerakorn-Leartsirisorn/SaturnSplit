import { Hono } from "hono";
import { cors } from "hono/cors";
import { hashCanonicalInvoice } from "../shared/canonical.js";
import { normalizeDueDate } from "../shared/dates.js";
import { buildCanonicalInvoice } from "../shared/validate.js";
import { buildAtomicSplitTransaction } from "../shared/tx.js";
import { verifyReceiptAgainstHorizon } from "../shared/verify.js";
import type { LineItemInput, SplitInput } from "../shared/types.js";
import { getInvoice, insertInvoice, listInvoices } from "./invoices.js";
import { reconcileInvoiceByHash, reconcilePendingInvoices } from "./reconcile.js";
import { clientKey, rateLimit } from "./rate-limit.js";
import { assertPayableInvoice, createDemoRecipient, loadSequence } from "./stellar.js";

const app = new Hono();

app.use("/api/*", cors());

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    network: "testnet",
    horizon: "https://horizon-testnet.stellar.org",
  }),
);

app.get("/api/invoices", async (c) => {
  await reconcilePendingInvoices().catch(() => undefined);
  const invoices = await listInvoices();
  return c.json({ invoices });
});

app.get("/api/invoices/:id", async (c) => {
  const invoice = await getInvoice(c.req.param("id"));
  if (!invoice) return c.json({ error: "Invoice not found" }, 404);
  if (invoice.status === "PENDING") {
    await reconcilePendingInvoices().catch(() => undefined);
    const refreshed = await getInvoice(invoice.id);
    return c.json({ invoice: refreshed ?? invoice });
  }
  return c.json({ invoice });
});

app.post("/api/invoices", async (c) => {
  if (!rateLimit(`create:${clientKey(c.req.raw)}`, 30, 10 * 60_000)) {
    return c.json({ error: "Too many invoices created from this client. Try again later." }, 429);
  }
  try {
    const body = (await c.req.json()) as {
      invoiceId?: string;
      issuerName?: string;
      issuerAddress?: string;
      clientName?: string;
      asset?: string;
      dueDate?: string;
      lineItems?: LineItemInput[];
      splits?: SplitInput[];
    };
    const requestedId = body.invoiceId?.trim() ?? "";
    const invoiceId = /^(inv_[a-z0-9]{8,32}|INV-\d{4}-\d{4})$/.test(requestedId)
      ? requestedId
      : `inv_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const dueDate = normalizeDueDate(body.dueDate);
    const canonical = buildCanonicalInvoice({
      invoiceId,
      issuerName: body.issuerName ?? "",
      issuer: body.issuerAddress ?? "",
      client: body.clientName ?? "",
      asset: body.asset ?? "XLM",
      lineItems: body.lineItems ?? [],
      splits: body.splits ?? [],
    });
    const existing = await getInvoice(invoiceId);
    if (existing) {
      return c.json({ error: "Invoice ID already exists" }, 409);
    }
    const { canonicalJson, memoHash } = await hashCanonicalInvoice(canonical);
    const record = await insertInvoice({
      id: invoiceId,
      clientName: canonical.client,
      issuerName: canonical.issuerName,
      issuerAddress: canonical.issuer,
      assetCode: canonical.asset.code,
      assetIssuer: canonical.asset.issuer,
      lineItems: canonical.lineItems,
      splits: canonical.splits,
      total: canonical.total,
      memoHash,
      canonicalJson,
      status: "PENDING",
      txHash: null,
      ledger: null,
      paidAt: null,
      createdAt: new Date().toISOString(),
      dueDate,
    });
    return c.json({ invoice: record }, 201);
  } catch (error) {
    return c.json({ error: error instanceof Error ? error.message : "Could not create invoice" }, 400);
  }
});

app.post("/api/demo/wallets", async (c) => {
  if (!rateLimit(`demo:${clientKey(c.req.raw)}`, 8, 10 * 60_000)) {
    return c.json({ error: "Demo wallet generation is rate-limited. Try again in a few minutes." }, 429);
  }
  try {
    const body = (await c.req.json().catch(() => ({}))) as { asset?: string };
    const asset = body.asset === "USDC" ? "USDC" : "XLM";
    const [freelancer, subcontractor, taxReserve] = await Promise.all([
      createDemoRecipient(asset),
      createDemoRecipient(asset),
      createDemoRecipient(asset),
    ]);
    return c.json({
      asset,
      freelancer,
      subcontractor,
      taxReserve,
      note: "Recipient accounts were created and Friendbot-funded on Stellar Testnet. Secret keys are discarded.",
    });
  } catch (error) {
    return c.json(
      { error: error instanceof Error ? error.message : "Could not create demo wallets" },
      502,
    );
  }
});

app.post("/api/invoices/:id/prepare-payment", async (c) => {
  try {
    const invoice = await getInvoice(c.req.param("id"));
    if (!invoice) return c.json({ error: "Invoice not found" }, 404);
    if (invoice.status === "PAID") return c.json({ error: "Invoice is already paid", invoice }, 409);
    const body = (await c.req.json()) as { payer?: string };
    const payer = body.payer?.trim() ?? "";
    const canonical = JSON.parse(invoice.canonicalJson);
    await assertPayableInvoice(canonical, payer);
    const sequence = await loadSequence(payer);
    const built = buildAtomicSplitTransaction({
      invoice: canonical,
      memoHash: invoice.memoHash,
      payerPublicKey: payer,
      sequence,
    });
    return c.json({
      xdr: built.xdr,
      fee: built.fee,
      operationCount: built.operationCount,
      memoHash: invoice.memoHash,
      network: "TESTNET",
    });
  } catch (error) {
    return c.json(
      { error: error instanceof Error ? error.message : "Could not build payment transaction" },
      400,
    );
  }
});

app.post("/api/invoices/:id/reconcile", async (c) => {
  try {
    const body = (await c.req.json()) as { txHash?: string };
    const txHash = body.txHash?.trim() ?? "";
    const invoice = await reconcileInvoiceByHash(c.req.param("id"), txHash);
    if (!invoice) return c.json({ error: "Invoice not found" }, 404);
    return c.json({ invoice });
  } catch (error) {
    return c.json(
      { error: error instanceof Error ? error.message : "Could not reconcile payment" },
      400,
    );
  }
});

app.get("/api/invoices/:id/receipt", async (c) => {
  const invoice = await getInvoice(c.req.param("id"));
  if (!invoice) return c.json({ error: "Invoice not found" }, 404);
  if (invoice.status !== "PAID" || !invoice.txHash) {
    return c.json({ error: "Receipt is available after the invoice is paid" }, 409);
  }
  const receipt = {
    invoice: JSON.parse(invoice.canonicalJson),
    memoHash: invoice.memoHash,
    txHash: invoice.txHash,
    ledger: invoice.ledger,
    paidAt: invoice.paidAt,
    network: "Stellar Testnet",
    horizon: "https://horizon-testnet.stellar.org",
  };
  return c.json(receipt);
});

app.post("/api/verify", async (c) => {
  try {
    const body = (await c.req.json()) as { txHash?: string; receipt?: string };
    const result = await verifyReceiptAgainstHorizon(body.txHash ?? "", body.receipt ?? "");
    return c.json(result);
  } catch (error) {
    return c.json(
      { error: error instanceof Error ? error.message : "Verification failed" },
      400,
    );
  }
});

export default app;
