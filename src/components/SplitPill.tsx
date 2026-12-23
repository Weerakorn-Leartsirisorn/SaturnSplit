import SplitBar, { type SplitSegment } from "./SplitBar";

export default function SplitPill({ segments }: { segments: SplitSegment[] }) {
  return (
    <div className="split-pill">
      <span>{segments.map((segment) => Math.round(segment.pct)).join(" / ")}</span>
      <SplitBar segments={segments} height="sm" />
    </div>
  );
}
