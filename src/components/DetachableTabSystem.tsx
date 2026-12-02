import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Focus, Minimize2, Monitor } from 'lucide-react';
import { copyStylesToDocument, PortalWindowContext } from './DetachableChartWindow';

export type DetachableTabAccent = 'blue' | 'fuchsia' | 'emerald' | 'amber' | 'cyan';

export interface DetachTabOpenConfig {
  title: string;
  label: string;
  defaultWidth?: number;
  defaultHeight?: number;
}

export interface DetachedTabEntry {
  popupWindow: Window;
  portalContainer: HTMLDivElement;
  title: string;
  label: string;
}

interface InternalDetachedRecord extends DetachedTabEntry {
  styleObserver: MutationObserver | null;
  closedPollId: number | null;
}

export interface DetachedTabBounds {
  width: number;
  height: number;
  left: number;
  top: number;
}

export function buildDetachedTabWindowName(tabId: string): string {
  return `meridian-tab-${tabId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

export function computeDetachedTabWindowBounds(params: {
  availWidth: number;
  availHeight: number;
  screenX: number;
  screenY: number;
  defaultWidth?: number;
  defaultHeight?: number;
  openCount?: number;
}): DetachedTabBounds {
  const defaultWidth = params.defaultWidth ?? 1380;
  const defaultHeight = params.defaultHeight ?? 880;
  const offset = Math.min(6, Math.max(0, params.openCount ?? 0)) * 36;
  const width = Math.min(defaultWidth, Math.max(820, params.availWidth - 64));
  const height = Math.min(defaultHeight, Math.max(580, params.availHeight - 72));
  const left = Math.max(0, Math.round(params.screenX + 36 + offset));
  const top = Math.max(0, Math.round(params.screenY + 36 + offset));
  return { width, height, left, top };
}

export function isTabEffectivelyActive<T extends string>(
  tabId: T,
  activeSection: T,
  detachedIds: ReadonlySet<T>
): boolean {
  return activeSection === tabId || detachedIds.has(tabId);
}

export interface DetachableTabsController<T extends string> {
  detachedIds: ReadonlySet<T>;
  detachedCount: number;
  popupBlockedLabel: string | null;
  isDetached: (id: T) => boolean;
  getEntry: (id: T) => DetachedTabEntry | null;
  detachTab: (id: T, config: DetachTabOpenConfig) => boolean;
  reattachTab: (id: T, options?: { focusMain?: boolean }) => void;
  toggleTab: (id: T, config: DetachTabOpenConfig) => void;
  focusTab: (id: T) => void;
  reattachAll: () => void;
  clearPopupBlocked: () => void;
}

export function useDetachableTabs<T extends string>(): DetachableTabsController<T> {
  const [entries, setEntries] = useState<Partial<Record<T, DetachedTabEntry>>>({});
  const [popupBlockedLabel, setPopupBlockedLabel] = useState<string | null>(null);
  const recordsRef = useRef<Map<T, InternalDetachedRecord>>(new Map());

  const teardownRecord = useCallback((id: T, closeWindow: boolean) => {
    const rec = recordsRef.current.get(id);
    if (!rec) return;
    recordsRef.current.delete(id);

    if (rec.styleObserver) {
      rec.styleObserver.disconnect();
    }
    if (rec.closedPollId !== null) {
      window.clearInterval(rec.closedPollId);
    }

    setEntries((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

    if (closeWindow && rec.popupWindow && !rec.popupWindow.closed) {
      try {
        rec.popupWindow.close();
      } catch {
        // ignore cross-window close errors
      }
    }
  }, []);

  const reattachTab = useCallback(
    (id: T, options?: { focusMain?: boolean }) => {
      teardownRecord(id, true);
      if (options?.focusMain) {
        try {
          window.focus();
        } catch {
          // ignore
        }
      }
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    },
    [teardownRecord]
  );

  const reattachAll = useCallback(() => {
    const ids = Array.from(recordsRef.current.keys());
    for (const id of ids) {
      teardownRecord(id, true);
    }
  }, [teardownRecord]);

  const focusTab = useCallback((id: T) => {
    const rec = recordsRef.current.get(id);
    if (rec && rec.popupWindow && !rec.popupWindow.closed) {
      try {
        rec.popupWindow.focus();
      } catch {
        // ignore
      }
    }
  }, []);

  const detachTab = useCallback(
    (id: T, config: DetachTabOpenConfig): boolean => {
      const existing = recordsRef.current.get(id);
      if (existing && !existing.popupWindow.closed) {
        try {
          existing.popupWindow.focus();
        } catch {
          // ignore
        }
        return true;
      }
      if (existing) {
        teardownRecord(id, false);
      }

      const bounds = computeDetachedTabWindowBounds({
        availWidth: window.screen?.availWidth || 1440,
        availHeight: window.screen?.availHeight || 900,
        screenX: window.screenX || 0,
        screenY: window.screenY || 0,
        defaultWidth: config.defaultWidth,
        defaultHeight: config.defaultHeight,
        openCount: recordsRef.current.size,
      });

      const features = [
        'popup=yes',
        `width=${bounds.width}`,
        `height=${bounds.height}`,
        `left=${bounds.left}`,
        `top=${bounds.top}`,
        'menubar=no',
        'toolbar=no',
        'location=no',
        'status=no',
        'resizable=yes',
        'scrollbars=yes',
      ].join(',');

      const win = window.open('', buildDetachedTabWindowName(id), features);
      if (!win) {
        setPopupBlockedLabel(config.label);
        return false;
      }

      setPopupBlockedLabel(null);

      try {
        const targetDoc = win.document;
        targetDoc.open();
        targetDoc.write(
          '<!doctype html><html lang="es"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head><body></body></html>'
        );
        targetDoc.close();

        targetDoc.title = config.title;
        targetDoc.documentElement.className = document.documentElement.className;
        targetDoc.body.className =
          'bg-[#0B101B] text-slate-100 antialiased selection:bg-blue-500/30 selection:text-blue-100 m-0 p-0 overflow-hidden h-screen w-screen';
        targetDoc.body.style.backgroundColor = '#0B101B';
        targetDoc.body.style.margin = '0';
        targetDoc.body.style.overflow = 'hidden';

        copyStylesToDocument(document, targetDoc);

        const container = targetDoc.createElement('div');
        container.id = `meridian-tab-root-${id}`;
        container.className =
          'h-screen w-screen flex flex-col overflow-hidden bg-[#0B101B] text-slate-100';
        targetDoc.body.appendChild(container);

        const observer = new MutationObserver(() => {
          if (win.closed) return;
          copyStylesToDocument(document, targetDoc);
        });
        observer.observe(document.head, {
          childList: true,
          subtree: true,
          characterData: true,
        });

        const handlePopupClosed = () => {
          teardownRecord(id, false);
        };
        win.addEventListener('beforeunload', handlePopupClosed);
        win.addEventListener('pagehide', handlePopupClosed);

        const closedPollId = window.setInterval(() => {
          const current = recordsRef.current.get(id);
          if (!current || current.popupWindow.closed) {
            teardownRecord(id, false);
          }
        }, 450);

        const entry: DetachedTabEntry = {
          popupWindow: win,
          portalContainer: container,
          title: config.title,
          label: config.label,
        };

        recordsRef.current.set(id, {
          ...entry,
          styleObserver: observer,
          closedPollId,
        });

        setEntries((prev) => ({ ...prev, [id]: entry }));
        win.focus();
        return true;
      } catch {
        try {
          win.close();
        } catch {
          // ignore
        }
        setPopupBlockedLabel(config.label);
        return false;
      }
    },
    [teardownRecord]
  );

  const toggleTab = useCallback(
    (id: T, config: DetachTabOpenConfig) => {
      const existing = recordsRef.current.get(id);
      if (existing && !existing.popupWindow.closed) {
        reattachTab(id);
      } else {
        detachTab(id, config);
      }
    },
    [detachTab, reattachTab]
  );

  // Close all detached tab popups automatically when the main Meridian window closes
  useEffect(() => {
    const onMainBeforeUnload = () => {
      for (const rec of recordsRef.current.values()) {
        if (rec.popupWindow && !rec.popupWindow.closed) {
          try {
            rec.popupWindow.close();
          } catch {
            // ignore
          }
        }
      }
    };
    window.addEventListener('beforeunload', onMainBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onMainBeforeUnload);
      reattachAll();
    };
  }, [reattachAll]);

  const detachedIds = useMemo(() => {
    return new Set<T>(Object.keys(entries) as T[]);
  }, [entries]);

  const isDetached = useCallback((id: T) => Boolean(entries[id]), [entries]);
  const getEntry = useCallback((id: T) => entries[id] ?? null, [entries]);

  return {
    detachedIds,
    detachedCount: detachedIds.size,
    popupBlockedLabel,
    isDetached,
    getEntry,
    detachTab,
    reattachTab,
    toggleTab,
    focusTab,
    reattachAll,
    clearPopupBlocked: () => setPopupBlockedLabel(null),
  };
}

const TAB_BADGE_ACCENT: Record<DetachableTabAccent, string> = {
  blue: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
};

export interface DetachableTabHostProps<T extends string> {
  tabId: T;
  label: string;
  subtitle?: string;
  accent?: DetachableTabAccent;
  isSelectedInMain: boolean;
  /** If true, keeps the subtree mounted (hidden) when docked and not selected. */
  keepMounted?: boolean;
  /** If true, allows vertical scrolling inside the floating window body. */
  scrollable?: boolean;
  controller: DetachableTabsController<T>;
  children: React.ReactNode;
}

export function DetachableTabHost<T extends string>({
  tabId,
  label,
  subtitle,
  accent = 'blue',
  isSelectedInMain,
  keepMounted = false,
  scrollable = true,
  controller,
  children,
}: DetachableTabHostProps<T>) {
  const entry = controller.getEntry(tabId);
  const isDetached = Boolean(entry);

  if (!isDetached) {
    if (!isSelectedInMain && !keepMounted) {
      return null;
    }
    return (
      <div className={isSelectedInMain ? 'flex-1 flex flex-col min-h-0' : 'hidden'}>
        {children}
      </div>
    );
  }

  return (
    <>
      {isSelectedInMain && (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-lg flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-700/90 bg-[#0F1523]/85 p-8 text-center shadow-lg">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${TAB_BADGE_ACCENT[accent]}`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{label} · Pestaña desacoplada</span>
            </span>

            <div className="space-y-1.5 max-w-md">
              {subtitle && (
                <p className="text-xs font-mono font-semibold text-slate-200">{subtitle}</p>
              )}
              <p className="text-xs text-slate-400 leading-relaxed">
                Esta pestaña está abierta en una ventana independiente que puedes mover a otra
                pantalla. Al cerrarla o pulsar <strong>Reacoplar</strong> volverá automáticamente a
                su sitio.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => controller.focusTab(tabId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-[#0B101B] hover:border-sky-500/60 text-xs font-medium text-slate-200 cursor-pointer transition-colors"
              >
                <Focus className="w-3.5 h-3.5 text-sky-400" />
                <span>Traer al frente</span>
              </button>
              <button
                type="button"
                onClick={() => controller.reattachTab(tabId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 cursor-pointer transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Reacoplar aquí</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {entry &&
        createPortal(
          <PortalWindowContext.Provider value={entry.popupWindow}>
            <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0B101B] text-slate-100">
              <header className="px-3 py-1.5 border-b border-slate-800 bg-[#0F1523] flex items-center justify-between gap-3 shrink-0 select-none">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="text-xs font-display font-bold text-slate-100 whitespace-nowrap">
                    Meridian <span className="text-fuchsia-400">Wyckoff</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold whitespace-nowrap ${TAB_BADGE_ACCENT[accent]}`}
                  >
                    {label}
                  </span>
                  {subtitle && (
                    <span className="text-xs font-mono text-slate-300 truncate">{subtitle}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => controller.reattachTab(tabId, { focusMain: true })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer transition-colors"
                  title="Cerrar esta ventana y devolver la pestaña a la ventana principal"
                >
                  <Minimize2 className="w-3 h-3" />
                  <span>Reacoplar</span>
                </button>
              </header>
              <div
                className={`flex-1 min-h-0 flex flex-col ${
                  scrollable ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden'
                }`}
              >
                {children}
              </div>
            </div>
          </PortalWindowContext.Provider>,
          entry.portalContainer
        )}
    </>
  );
}
