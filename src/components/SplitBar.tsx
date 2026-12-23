import { splitColor } from "../format";

export interface SplitSegment {
  id: string;
  role: string;
  pct: number;
  color: string;
}

export function segmentsFromSplits(
  splits: Array<{ destination?: string; label: string; percent: string }>,
): SplitSegment[] {
  return splits.map((split, index) => ({
    id: split.destination || `${split.label}-${index}`,
    role: split.label,
    pct: Number(split.percent) || 0,
    color: splitColor(index),
  }));
}

export default function SplitBar({
  segments,
  height = "md",
  showLegend = false,
}: {
  segments: SplitSegment[];
  height?: "sm" | "md" | "lg";
  showLegend?: boolean;
}) {
  return (
    <div className="split-bar-block">
      <div className={`split-bar h-${height}`} aria-hidden="true">
        {segments.map((segment) => (
          <span
            key={segment.id}
            style={{ width: `${Math.max(segment.pct, 0)}%`, backgroundColor: segment.color }}
            title={`${segment.role} ${segment.pct}%`}
          />
        ))}
      </div>
      {showLegend ? (
        <div className="split-legend-row">
          {segments.map((segment) => (
            <span key={segment.id}>
              <i style={{ background: segment.color }} />
              {segment.pct}% {segment.role}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
