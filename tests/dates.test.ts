import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { canonicalizeInvoice } from "../shared/canonical";
import { buildCanonicalInvoice } from "../shared/validate";
import { Keypair } from "@stellar/stellar-sdk";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const TIMEZONES = ["UTC", "Asia/Bangkok", "America/Los_Angeles"] as const;

function formatDueDateInTimeZone(timeZone: string, iso: string): string {
  const script = `
    import { formatDate } from ${JSON.stringify(join(repoRoot, "src/format.ts"))};
    process.stdout.write(formatDate(${JSON.stringify(iso)}));
  `;
  const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, TZ: timeZone },
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || `formatDate failed in ${timeZone}`);
  }
  return result.stdout;
}

describe("date-only due date formatting", () => {
  it("formats 2026-12-30 as Dec 30, 2026 in UTC, Asia/Bangkok, and America/Los_Angeles", () => {
    for (const timeZone of TIMEZONES) {
      expect(formatDueDateInTimeZone(timeZone, "2026-12-30"), timeZone).toBe("Dec 30, 2026");
    }
  });

  it("keeps due dates out of the canonical invoice hash payload", () => {
    const issuer = Keypair.random().publicKey();
    const invoice = buildCanonicalInvoice({
      invoiceId: "INV-2026-0042",
      issuerName: "Weerakorn Studio",
      issuer,
      client: "Kestrel Labs Pte. Ltd.",
      asset: "USDC",
      lineItems: [{ description: "Design sprint", quantity: "1", unitPrice: "100" }],
      splits: [{ label: "Freelancer", destination: issuer, percent: "100" }],
    });
    const canonical = JSON.parse(canonicalizeInvoice(invoice)) as Record<string, unknown>;
    expect(canonical).not.toHaveProperty("dueDate");
    expect(canonical).not.toHaveProperty("due_date");
  });
});
