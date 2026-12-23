import type { InvoiceStatus } from "../../shared/types";

export default function StatusPill({ status }: { status: InvoiceStatus }) {
  return <span className={`pill pill-${status.toLowerCase()}`}>{status}</span>;
}
