export type BadgeStatus = "PAID" | "PENDING" | "VERIFIED" | "TAMPERED";

export default function StatusBadge({
  status,
  size = "sm",
}: {
  status: BadgeStatus;
  size?: "sm" | "md";
}) {
  return (
    <span className={`status-badge status-${status.toLowerCase()} size-${size}`}>
      <i />
      {status}
    </span>
  );
}
