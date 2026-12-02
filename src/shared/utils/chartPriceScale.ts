export interface PriceRange {
  min: number;
  max: number;
}

export interface PriceAxisDragState {
  startY: number;
  startSpan: number;
  centerPrice: number;
  baseAutoSpan: number;
}

/**
 * Computes the vertical midpoint of the currently visible price bars.
 */
export function computeVisiblePriceCenter(visibleMin: number, visibleMax: number): number | null {
  if (!Number.isFinite(visibleMin) || !Number.isFinite(visibleMax)) return null;
  return (visibleMin + visibleMax) / 2;
}

/**
 * Computes a scaled price range [min, max] while dragging vertically with left click
 * on the price scale:
 * - Dragging UP (currentY < startY) zooms IN on prices (smaller span, taller candles).
 * - Dragging DOWN (currentY > startY) zooms OUT on prices (larger span, shorter candles).
 * - Simultaneously centers the visible chart vertically around drag.centerPrice.
 */
export function scaleCenteredPriceRange(
  drag: PriceAxisDragState,
  currentY: number,
  sensitivity = 0.0055
): PriceRange {
  const deltaY = currentY - drag.startY;
  const factor = Math.exp(deltaY * sensitivity);
  const safeBase = Math.max(1e-6, drag.baseAutoSpan);
  const minSpan = Math.max(safeBase * 0.05, 1e-6);
  const maxSpan = Math.max(safeBase * 25, safeBase + 1e-4);
  const nextSpan = Math.max(minSpan, Math.min(maxSpan, drag.startSpan * factor));
  const half = nextSpan / 2;
  return {
    min: drag.centerPrice - half,
    max: drag.centerPrice + half,
  };
}

/**
 * Ensures the price range remains locked during a time-axis zoom so that zooming
 * horizontally on the time axis never recenters or alters the price axis.
 */
export function lockPriceRangeForTimeZoom(
  currentManualRange: PriceRange | null,
  renderedRange: PriceRange
): PriceRange {
  if (
    currentManualRange &&
    Number.isFinite(currentManualRange.min) &&
    Number.isFinite(currentManualRange.max) &&
    currentManualRange.max > currentManualRange.min
  ) {
    return currentManualRange;
  }
  return { min: renderedRange.min, max: renderedRange.max };
}
