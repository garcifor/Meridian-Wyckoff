import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronRight, HelpCircle, Sparkles, X } from 'lucide-react';
import type { MacroIndicatorGuide } from '../data/macroCavaGuides';

interface ChartHelpPopoverProps {
  guide: MacroIndicatorGuide;
  onOpenDeepDive: (guideId: string) => void;
  children: React.ReactNode;
  /** Cuando es false, desactiva la ventana emergente al pasar el ratón */
  enabled?: boolean;
  /** 'auto' posiciona encima/debajo del trigger; 'top-right-anchor' ancla a la esquina superior derecha del contenedor */
  placement?: 'auto' | 'top-right-anchor';
  className?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
}

const POPOVER_WIDTH = 352;
const POPOVER_EST_HEIGHT = 250;
const VIEWPORT_MARGIN = 12;

export const ChartHelpPopover: React.FC<ChartHelpPopoverProps> = ({
  guide,
  onOpenDeepDive,
  children,
  enabled = true,
  placement = 'auto',
  className = '',
}) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const dismissedInHoverRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2);

    if (placement === 'top-right-anchor') {
      const left = Math.max(
        VIEWPORT_MARGIN,
        Math.min(rect.right - width - 12, vw - width - VIEWPORT_MARGIN)
      );
      const preferredTop = rect.top + 12;
      const top = Math.max(
        VIEWPORT_MARGIN,
        Math.min(preferredTop, vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN)
      );
      setCoords({ top, left });
      return;
    }

    // Centrar horizontalmente respecto al gráfico/trigger dentro de los límites de pantalla
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - width - VIEWPORT_MARGIN));

    // Preferir arriba si hay espacio suficiente; si no, abrir debajo
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;

    let top: number;
    if (spaceAbove >= POPOVER_EST_HEIGHT || spaceAbove >= spaceBelow) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - POPOVER_EST_HEIGHT - 8);
    } else {
      top = Math.min(vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN, rect.bottom + 8);
    }

    setCoords({ top, left });
  }, [placement]);

  const scheduleOpen = useCallback(() => {
    if (!enabled || dismissedInHoverRef.current) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) return;
    openTimerRef.current = window.setTimeout(() => {
      computeCoords();
      setOpen(true);
    }, 170);
  }, [computeCoords, enabled, open]);

  useEffect(() => {
    if (!enabled && open) {
      clearTimers();
      setOpen(false);
    }
  }, [enabled, open, clearTimers]);

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 280);
  }, []);

  const handleTriggerLeave = useCallback(() => {
    dismissedInHoverRef.current = false;
    scheduleClose();
  }, [scheduleClose]);

  const handlePopoverEnter = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const handleDismiss = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      clearTimers();
      dismissedInHoverRef.current = true;
      setOpen(false);
    },
    [clearTimers]
  );

  const handleOpenDetails = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      clearTimers();
      setOpen(false);
      onOpenDeepDive(guide.id);
    },
    [clearTimers, guide.id, onOpenDeepDive]
  );

  useEffect(() => {
    if (!open) return;
    const handleReposition = () => computeCoords();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, computeCoords]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  return (
    <div
      ref={triggerRef}
      onMouseEnter={scheduleOpen}
      onMouseLeave={handleTriggerLeave}
      className={className}
    >
      {children}

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseEnter={handlePopoverEnter}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `min(${POPOVER_WIDTH}px, calc(100vw - 24px))`,
              zIndex: 60,
            }}
            role="dialog"
            aria-label={`Ayuda de ${guide.title}`}
            className="rounded-xl border border-sky-500/40 bg-[#0D1424]/98 p-4 shadow-2xl shadow-black/70 backdrop-blur-md text-slate-100 animate-in fade-in duration-150"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-sky-400">
                  <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{guide.categoryLabel}</span>
                  <span className="text-slate-600">·</span>
                  <span className="truncate text-slate-400">{guide.ticker}</span>
                </div>
                <h4 className="mt-1 text-sm font-semibold text-white leading-snug">
                  {guide.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={handleDismiss}
                className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
                title="Ocultar ayuda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {guide.hoverSummary}
            </p>

            <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#080D18] px-2.5 py-2 text-[11px] leading-snug text-slate-300">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-400 mr-1.5">
                <Sparkles className="h-3 w-3" />
                Clave:
              </span>
              {guide.hoverQuickRule}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/90">
              <span className="text-[10px] font-mono text-slate-500">{guide.source}</span>
              <button
                type="button"
                onClick={handleOpenDetails}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-3 py-1.5 text-[11px] font-mono font-semibold text-sky-200 transition hover:bg-sky-500/25 hover:text-white cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-sky-300" />
                <span>Explicación extensa y ejemplos</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
