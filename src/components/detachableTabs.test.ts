import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDetachedTabWindowName,
  computeDetachedTabWindowBounds,
  isTabEffectivelyActive,
} from './DetachableTabSystem';
import {
  getWorkspaceTabDefinition,
  WORKSPACE_TAB_DEFINITIONS,
  type WorkspaceSection,
} from './TopBar';

describe('Sistema de Pestañas Desacoplables (Multi-Monitor)', () => {
  it('registra todas las pestañas con IDs y nombres de ventana únicos sin colisionar con gráficos flotantes', () => {
    const ids = WORKSPACE_TAB_DEFINITIONS.map((t) => t.id);
    const uniqueIds = new Set(ids);
    assert.equal(uniqueIds.size, WORKSPACE_TAB_DEFINITIONS.length);
    assert.ok(uniqueIds.size >= 9);

    const windowNames = new Set(ids.map((id) => buildDetachedTabWindowName(id)));
    assert.equal(windowNames.size, ids.length);
    for (const name of windowNames) {
      assert.ok(name.startsWith('meridian-tab-'));
      assert.ok(!name.startsWith('meridian-popout-'));
    }

    assert.equal(getWorkspaceTabDefinition('carteras').label, 'Carteras de Inversión');
    assert.equal(getWorkspaceTabDefinition('wyckoff').scrollable, false);
    assert.equal(getWorkspaceTabDefinition('carteras').scrollable, true);
  });

  it('calcula dimensiones válidas y desplazamiento en cascada al desacoplar múltiples pestañas', () => {
    const first = computeDetachedTabWindowBounds({
      availWidth: 1920,
      availHeight: 1080,
      screenX: 0,
      screenY: 0,
      defaultWidth: 1440,
      defaultHeight: 900,
      openCount: 0,
    });
    const second = computeDetachedTabWindowBounds({
      availWidth: 1920,
      availHeight: 1080,
      screenX: 0,
      screenY: 0,
      defaultWidth: 1440,
      defaultHeight: 900,
      openCount: 1,
    });

    assert.equal(first.width, 1440);
    assert.equal(first.height, 900);
    assert.equal(second.left - first.left, 36);
    assert.equal(second.top - first.top, 36);

    // En pantalla más pequeña no excede el área disponible
    const small = computeDetachedTabWindowBounds({
      availWidth: 1280,
      availHeight: 720,
      screenX: 10,
      screenY: 20,
      defaultWidth: 1440,
      defaultHeight: 900,
      openCount: 0,
    });
    assert.ok(small.width <= 1280 - 64);
    assert.ok(small.height <= 720 - 72);
  });

  it('mantiene activas las pestañas desacopladas aunque cambie la pestaña activa en la ventana principal', () => {
    const detached = new Set<WorkspaceSection>(['operativa', 'carteras']);

    assert.equal(isTabEffectivelyActive('terminal', 'terminal', detached), true);
    assert.equal(isTabEffectivelyActive('operativa', 'terminal', detached), true);
    assert.equal(isTabEffectivelyActive('carteras', 'terminal', detached), true);
    assert.equal(isTabEffectivelyActive('wyckoff', 'terminal', detached), false);
    assert.equal(isTabEffectivelyActive('mercados', 'terminal', detached), false);
  });
});
