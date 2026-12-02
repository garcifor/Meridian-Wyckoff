import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeVisiblePriceCenter,
  lockPriceRangeForTimeZoom,
  scaleCenteredPriceRange,
  type PriceAxisDragState,
} from './chartPriceScale';

describe('Escalado interactivo del eje de precio en gráficos', () => {
  it('escala el precio al arrastrar arriba/abajo y centra simultáneamente el gráfico visible', () => {
    const visibleMin = 102;
    const visibleMax = 108;
    const center = computeVisiblePriceCenter(visibleMin, visibleMax);
    assert.equal(center, 105);

    const drag: PriceAxisDragState = {
      startY: 200,
      startSpan: 20, // p.ej. antes estaba en [90, 110] descentrado respecto a [102, 108]
      centerPrice: center!,
      baseAutoSpan: 10,
    };

    // Arrastrar hacia ARRIBA (currentY < startY) => zoom IN (rango más estrecho) y centrado en 105
    const zoomedIn = scaleCenteredPriceRange(drag, 120);
    const inSpan = zoomedIn.max - zoomedIn.min;
    assert.ok(inSpan < drag.startSpan, `Se esperaba zoom in (< 20), recibido ${inSpan}`);
    assert.ok(Math.abs((zoomedIn.min + zoomedIn.max) / 2 - 105) < 1e-9);

    // Arrastrar hacia ABAJO (currentY > startY) => zoom OUT (rango más amplio) y centrado en 105
    const zoomedOut = scaleCenteredPriceRange(drag, 280);
    const outSpan = zoomedOut.max - zoomedOut.min;
    assert.ok(outSpan > drag.startSpan, `Se esperaba zoom out (> 20), recibido ${outSpan}`);
    assert.ok(Math.abs((zoomedOut.min + zoomedOut.max) / 2 - 105) < 1e-9);

    // Arrastrar extremo nunca invierte ni colapsa el rango
    const extremeIn = scaleCenteredPriceRange(drag, -10000);
    assert.ok(extremeIn.max > extremeIn.min);
    assert.ok(Math.abs((extremeIn.min + extremeIn.max) / 2 - 105) < 1e-9);
  });

  it('bloquea el eje de precio en el zoom del eje de tiempo sin recentrarlo', () => {
    // Si todavía no había rango manual, al hacer zoom de tiempo se fija el rango actual renderizado
    const lockedFromAuto = lockPriceRangeForTimeZoom(null, { min: 90, max: 110 });
    assert.deepEqual(lockedFromAuto, { min: 90, max: 110 });

    // Si ya había un rango manual previo, el zoom de tiempo lo conserva intacto sin recentrar
    const preserved = lockPriceRangeForTimeZoom(
      { min: 98, max: 112 },
      { min: 80, max: 120 }
    );
    assert.deepEqual(preserved, { min: 98, max: 112 });
  });
});
