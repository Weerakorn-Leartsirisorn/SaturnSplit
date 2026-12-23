export const RANGE_THUMB_PX = 16;

export function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, percent));
}

/** CSS length for the colored fill so it ends at the native thumb center. */
export function rangeFillCss(percent: number, thumbPx = RANGE_THUMB_PX): string {
  const ratio = clampPercent(percent) / 100;
  const radius = thumbPx / 2;
  return `calc(${radius}px + (100% - ${thumbPx}px) * ${ratio})`;
}
