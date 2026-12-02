import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronRight, HelpCircle, Sparkles, X } from 'lucide-react';
import {
  resolveWyckoffHoverHelp,
  type WyckoffHoverDescriptor,
} from '../data/wyckoffGuides';

interface WyckoffFloatingHelpProps {
  descriptor: WyckoffHoverDescriptor | null;
  anchor: { x: number; y: number } | null;
  targetWindow?: Window | null;
  onMouseEnterCard: () => void;
  onMouseLeaveCard: () => void;
  onDismiss: () => void;
  onOpenDeepDive: (guideId: string) => void;
}

const CARD_WIDTH = 356;
const CARD_EST_HEIGHT = 245;
const MARGIN = 12;

export const WyckoffFloatingHelpCard: React.FC<WyckoffFloatingHelpProps> = ({
  descriptor,
  anchor,
  targetWindow,
  onMouseEnterCard,
  onMouseLeaveCard,
  onDismiss,
  onOpenDeepDive,
}) => {
  if (!descriptor || !anchor || typeof document === 'undefined') return null;

  const hostWin = targetWindow && !targetWindow.closed ? targetWindow : window;
  const hostBody = hostWin.document?.body || document.body;

  const vw = hostWin.innerWidth;
  const vh = hostWin.innerHeight;
  const width = Math.min(CARD_WIDTH, vw - MARGIN * 2);

  // Posicionar a la derecha del punto si cabe; si no, a la izquierda
  let left = anchor.x + 18;
  if (left + width > vw - MARGIN) {
    left = Math.max(MARGIN, anchor.x - width - 18);
  }
  let top = anchor.y - 24;
  if (top + CARD_EST_HEIGHT > vh - MARGIN) {
    top = Math.max(MARGIN, vh - CARD_EST_HEIGHT - MARGIN);
  }
  if (top < MARGIN) top = MARGIN;

  return createPortal(
    <div
      onMouseEnter={onMouseEnterCard}
      onMouseLeave={onMouseLeaveCard}
      style={{
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        width: `${width}px`,
        zIndex: 65,
      }}
      role="dialog"
      aria-label={`Ayuda: ${descriptor.title}`}
      className="rounded-xl border border-sky-500/45 bg-[#0D1424]/98 p-4 shadow-2xl shadow-black/75 backdrop-blur-md text-slate-100 animate-in fade-in duration-150"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-sky-400">
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{descriptor.categoryLabel}</span>
            <span className="text-slate-600">·</span>
            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] text-emerald-300">
              {descriptor.badge}
            </span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-white leading-snug">
            {descriptor.title}
          </h4>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          title="Ocultar ayuda"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-300">{descriptor.summary}</p>

      <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#080D18] px-2.5 py-2 text-[11px] leading-snug text-slate-300">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-400 mr-1.5">
          <Sparkles className="h-3 w-3" />
          Clave:
        </span>
        {descriptor.quickRule}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/90">
        <span className="truncate text-[10px] font-mono text-slate-500">{descriptor.source}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
            onOpenDeepDive(descriptor.guideId);
          }}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-3 py-1.5 text-[11px] font-mono font-semibold text-sky-200 transition hover:bg-sky-500/25 hover:text-white cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5 text-sky-300" />
          <span>Explicación extensa y ejemplos</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>,
    hostBody
  );
};

interface WyckoffInlineHelpPopoverProps {
  kind: string;
  rawTag?: string;
  enabled: boolean;
  onOpenDeepDive: (guideId: string) => void;
  children: React.ReactNode;
  className?: string;
}

export const WyckoffInlineHelpPopover: React.FC<WyckoffInlineHelpPopoverProps> = ({
  kind,
  rawTag,
  enabled,
  onOpenDeepDive,
  children,
  className = 'inline-flex',
}) => {
  const triggerRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);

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

  const scheduleOpen = useCallback(() => {
    if (!enabled) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) return;
    openTimerRef.current = window.setTimeout(() => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setAnchor({ x: rect.left + rect.width / 2, y: rect.top });
      setOpen(true);
    }, 180);
  }, [enabled, open]);

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 280);
  }, []);

  useEffect(() => {
    if (!enabled && open) {
      clearTimers();
      setOpen(false);
    }
  }, [enabled, open, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const descriptor = open ? resolveWyckoffHoverHelp(kind, rawTag) : null;

  return (
    <div
      ref={triggerRef}
      onMouseEnter={scheduleOpen}
      onMouseLeave={scheduleClose}
      className={className}
    >
      {children}
      <WyckoffFloatingHelpCard
        descriptor={descriptor}
        anchor={anchor}
        onMouseEnterCard={() => {
          if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
          }
        }}
        onMouseLeaveCard={scheduleClose}
        onDismiss={() => {
          clearTimers();
          setOpen(false);
        }}
        onOpenDeepDive={onOpenDeepDive}
      />
    </div>
  );
};
