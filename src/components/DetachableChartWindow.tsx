import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Focus, Minimize2, Monitor } from 'lucide-react';

/**
 * Provides the active floating popup Window when a subtree is rendered inside
 * a detached tab or chart portal (null when rendered in the main window).
 */
export const PortalWindowContext = createContext<Window | null>(null);

export function usePortalWindow(): Window | null {
  return useContext(PortalWindowContext);
}

export interface UseDetachableWindowOptions {
  windowName: string;
  title: string;
  defaultWidth?: number;
  defaultHeight?: number;
}

export interface DetachableWindowController {
  isDetached: boolean;
  popupWindow: Window | null;
  portalContainer: HTMLDivElement | null;
  popupBlocked: boolean;
  detach: () => boolean;
  reattach: () => void;
  focusPopup: () => void;
  clearPopupBlocked: () => void;
}

export function copyStylesToDocument(sourceDoc: Document, targetDoc: Document) {
  // Remove previously synced nodes so updates replace cleanly
  targetDoc.head.querySelectorAll('[data-meridian-synced-style="1"]').forEach((node) => {
    node.remove();
  });

  const nodes = sourceDoc.head.querySelectorAll(
    'link[rel="stylesheet"], link[rel="icon"], link[rel="preconnect"], style'
  );
  nodes.forEach((node) => {
    const clone = targetDoc.importNode(node, true) as HTMLElement;
    clone.setAttribute('data-meridian-synced-style', '1');
    targetDoc.head.appendChild(clone);
  });
}

export function useDetachableWindow({
  windowName,
  title,
  defaultWidth = 1280,
  defaultHeight = 820,
}: UseDetachableWindowOptions): DetachableWindowController {
  const [popupWindow, setPopupWindow] = useState<Window | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const styleObserverRef = useRef<MutationObserver | null>(null);
  const closedPollRef = useRef<number | null>(null);
  const closingRef = useRef(false);

  const cleanup = useCallback((closeWindow: boolean) => {
    if (closingRef.current) return;
    closingRef.current = true;

    if (styleObserverRef.current) {
      styleObserverRef.current.disconnect();
      styleObserverRef.current = null;
    }
    if (closedPollRef.current !== null) {
      window.clearInterval(closedPollRef.current);
      closedPollRef.current = null;
    }

    const win = popupRef.current;
    popupRef.current = null;
    setPortalContainer(null);
    setPopupWindow(null);

    if (closeWindow && win && !win.closed) {
      try {
        win.close();
      } catch {
        // ignore cross-window close errors
      }
    }

    closingRef.current = false;
  }, []);

  const reattach = useCallback(() => {
    cleanup(true);
  }, [cleanup]);

  const focusPopup = useCallback(() => {
    const win = popupRef.current;
    if (win && !win.closed) {
      try {
        win.focus();
      } catch {
        // ignore
      }
    }
  }, []);

  const detach = useCallback((): boolean => {
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.focus();
      return true;
    }

    const availW = window.screen?.availWidth || 1440;
    const availH = window.screen?.availHeight || 900;
    const width = Math.min(defaultWidth, Math.max(760, availW - 80));
    const height = Math.min(defaultHeight, Math.max(540, availH - 80));
    const left = Math.max(0, Math.round((window.screenX || 0) + 48));
    const top = Math.max(0, Math.round((window.screenY || 0) + 48));

    const features = [
      'popup=yes',
      `width=${width}`,
      `height=${height}`,
      `left=${left}`,
      `top=${top}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no',
      'resizable=yes',
      'scrollbars=no',
    ].join(',');

    const win = window.open('', windowName, features);
    if (!win) {
      setPopupBlocked(true);
      return false;
    }

    setPopupBlocked(false);

    try {
      const targetDoc = win.document;
      targetDoc.open();
      targetDoc.write(
        '<!doctype html><html lang="es"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head><body></body></html>'
      );
      targetDoc.close();

      targetDoc.title = title;
      targetDoc.documentElement.className = document.documentElement.className;
      targetDoc.body.className =
        'bg-[#0B101B] text-slate-100 antialiased selection:bg-blue-500/30 selection:text-blue-100 m-0 p-0 overflow-hidden h-screen w-screen';
      targetDoc.body.style.backgroundColor = '#0B101B';
      targetDoc.body.style.margin = '0';
      targetDoc.body.style.overflow = 'hidden';

      copyStylesToDocument(document, targetDoc);

      const container = targetDoc.createElement('div');
      container.id = 'meridian-popout-root';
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
      styleObserverRef.current = observer;

      const handlePopupClosed = () => {
        cleanup(false);
      };
      win.addEventListener('beforeunload', handlePopupClosed);
      win.addEventListener('pagehide', handlePopupClosed);

      closedPollRef.current = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          cleanup(false);
        }
      }, 450);

      popupRef.current = win;
      setPopupWindow(win);
      setPortalContainer(container);
      win.focus();
      return true;
    } catch {
      try {
        win.close();
      } catch {
        // ignore
      }
      setPopupBlocked(true);
      return false;
    }
  }, [cleanup, defaultHeight, defaultWidth, title, windowName]);

  // Keep popup title synced with current asset/timeframe
  useEffect(() => {
    if (popupWindow && !popupWindow.closed) {
      try {
        popupWindow.document.title = title;
      } catch {
        // ignore
      }
    }
  }, [popupWindow, title]);

  // Close popup automatically if main Meridian window is closed or component unmounts
  useEffect(() => {
    const onMainBeforeUnload = () => {
      if (popupRef.current && !popupRef.current.closed) {
        try {
          popupRef.current.close();
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('beforeunload', onMainBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onMainBeforeUnload);
      cleanup(true);
    };
  }, [cleanup]);

  return {
    isDetached: Boolean(popupWindow && portalContainer),
    popupWindow,
    portalContainer,
    popupBlocked,
    detach,
    reattach,
    focusPopup,
    clearPopupBlocked: () => setPopupBlocked(false),
  };
}

export interface DetachChartButtonProps {
  isDetached: boolean;
  onDetach: () => void;
  onReattach: () => void;
  accent?: 'blue' | 'fuchsia' | 'emerald';
  compact?: boolean;
  className?: string;
}

const BUTTON_ACCENT_STYLES: Record<'blue' | 'fuchsia' | 'emerald', string> = {
  blue: 'border-sky-500/45 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20 hover:border-sky-400',
  fuchsia:
    'border-fuchsia-500/45 bg-fuchsia-500/10 text-fuchsia-200 hover:bg-fuchsia-500/20 hover:border-fuchsia-400',
  emerald:
    'border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20 hover:border-emerald-400',
};

export const DetachChartButton: React.FC<DetachChartButtonProps> = ({
  isDetached,
  onDetach,
  onReattach,
  accent = 'blue',
  compact = false,
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={isDetached ? onReattach : onDetach}
      title={
        isDetached
          ? 'Reacoplar el gráfico de vuelta en la ventana principal'
          : 'Abrir el gráfico en una ventana flotante independiente para arrastrarlo a otro monitor'
      }
      className={`inline-flex items-center gap-1 rounded-md border font-medium transition-colors whitespace-nowrap cursor-pointer ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${
        isDetached
          ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
          : BUTTON_ACCENT_STYLES[accent]
      } ${className}`}
    >
      {isDetached ? (
        <>
          <Minimize2 className="w-3.5 h-3.5 shrink-0" />
          <span>Reacoplar</span>
        </>
      ) : (
        <>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>Flotante</span>
        </>
      )}
    </button>
  );
};

interface DetachableChartHostProps {
  controller: DetachableWindowController;
  moduleLabel: string;
  subtitle?: string;
  accent?: 'blue' | 'fuchsia' | 'emerald';
  placeholderClassName?: string;
  children: React.ReactNode;
}

const BADGE_ACCENT: Record<'blue' | 'fuchsia' | 'emerald', string> = {
  blue: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
};

export const DetachableChartHost: React.FC<DetachableChartHostProps> = ({
  controller,
  moduleLabel,
  subtitle,
  accent = 'blue',
  placeholderClassName = '',
  children,
}) => {
  if (!controller.isDetached || !controller.portalContainer) {
    return (
      <>
        {controller.popupBlocked && (
          <div className="mb-2 px-3 py-2 rounded-md border border-amber-500/50 bg-amber-500/10 text-amber-200 text-xs flex items-center justify-between gap-3">
            <span>
              El navegador bloqueó la ventana flotante. Permite ventanas emergentes para{' '}
              <strong className="font-mono">localhost</strong> y vuelve a pulsar{' '}
              <strong>Flotante</strong>.
            </span>
            <button
              type="button"
              onClick={controller.clearPopupBlocked}
              className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold cursor-pointer"
            >
              Entendido
            </button>
          </div>
        )}
        {children}
      </>
    );
  }

  return (
    <>
      <div
        className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-slate-700/90 bg-[#0F1523]/80 p-6 text-center ${placeholderClassName}`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${BADGE_ACCENT[accent]}`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{moduleLabel} · Ventana flotante activa</span>
          </span>
        </div>

        <div className="space-y-1 max-w-md">
          {subtitle && <p className="text-xs font-mono font-semibold text-slate-200">{subtitle}</p>}
          <p className="text-xs text-slate-400">
            El gráfico está desacoplado en una ventana independiente que puedes arrastrar a tu
            segundo monitor. Sigue sincronizado en tiempo real aunque cambies de pestaña aquí.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={controller.focusPopup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-[#0B101B] hover:border-sky-500/60 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Focus className="w-3.5 h-3.5 text-sky-400" />
            <span>Traer al frente</span>
          </button>
          <button
            type="button"
            onClick={controller.reattach}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Reacoplar aquí</span>
          </button>
        </div>
      </div>

      {createPortal(
        <PortalWindowContext.Provider value={controller.popupWindow}>
          <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0B101B] text-slate-100">
            <header className="px-3 py-1.5 border-b border-slate-800 bg-[#0F1523] flex items-center justify-between gap-3 shrink-0 select-none">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="text-xs font-display font-bold text-slate-100 whitespace-nowrap">
                  Meridian Wyckoff
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold whitespace-nowrap ${BADGE_ACCENT[accent]}`}
                >
                  {moduleLabel}
                </span>
                {subtitle && (
                  <span className="text-xs font-mono text-slate-300 truncate">{subtitle}</span>
                )}
              </div>
              <button
                type="button"
                onClick={controller.reattach}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer"
                title="Cerrar ventana flotante y devolver el gráfico a la ventana principal"
              >
                <Minimize2 className="w-3 h-3" />
                <span>Reacoplar</span>
              </button>
            </header>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
          </div>
        </PortalWindowContext.Provider>,
        controller.portalContainer
      )}
    </>
  );
};
