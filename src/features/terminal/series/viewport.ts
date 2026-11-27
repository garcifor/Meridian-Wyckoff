export interface ChartViewport {
  start: number;
  end: number; // exclusive index in [1, total]
}

export function clampViewport(
  start: number,
  end: number,
  total: number,
  minBars = 12
): ChartViewport {
  if (total <= 0) return { start: 0, end: 0 };
  const effectiveMin = Math.min(total, Math.max(2, minBars));
  let span = Math.round(end - start);
  span = Math.max(effectiveMin, Math.min(total, span));

  let s = Math.round(start);
  s = Math.max(0, Math.min(total - span, s));
  return { start: s, end: s + span };
}

export function zoomViewport(
  start: number,
  end: number,
  total: number,
  factor: number, // < 1 zooms in, > 1 zooms out
  anchorRatio = 0.5,
  minBars = 12
): ChartViewport {
  if (total <= 0) return { start: 0, end: 0 };
  const clamped = clampViewport(start, end, total, minBars);
  const currentSpan = clamped.end - clamped.start;
  const effectiveMin = Math.min(total, Math.max(2, minBars));
  const rawNextSpan = Math.round(currentSpan * factor);
  const nextSpan = Math.max(
    effectiveMin,
    Math.min(
      total,
      rawNextSpan === currentSpan
        ? factor < 1
          ? currentSpan - 2
          : currentSpan + 2
        : rawNextSpan
    )
  );

  const ratio = Math.max(0, Math.min(1, anchorRatio));
  const anchorIdx = clamped.start + ratio * currentSpan;
  const nextStart = Math.round(anchorIdx - ratio * nextSpan);
  return clampViewport(nextStart, nextStart + nextSpan, total, minBars);
}

export function panViewport(
  start: number,
  end: number,
  total: number,
  deltaBars: number,
  minBars = 12
): ChartViewport {
  if (total <= 0) return { start: 0, end: 0 };
  const clamped = clampViewport(start, end, total, minBars);
  const span = clamped.end - clamped.start;
  const nextStart = Math.max(0, Math.min(total - span, clamped.start + Math.round(deltaBars)));
  return { start: nextStart, end: nextStart + span };
}

export function advanceViewportOnAppend(
  prev: ChartViewport,
  prevTotal: number,
  nextTotal: number,
  minBars = 12
): ChartViewport {
  if (nextTotal <= 0) return { start: 0, end: 0 };
  const wasAtRightEdge = prevTotal <= 0 || prev.end >= prevTotal;
  const span = Math.max(Math.min(nextTotal, Math.max(2, minBars)), prev.end - prev.start);
  if (wasAtRightEdge) {
    return clampViewport(Math.max(0, nextTotal - span), nextTotal, nextTotal, minBars);
  }
  return clampViewport(prev.start, prev.end, nextTotal, minBars);
}

