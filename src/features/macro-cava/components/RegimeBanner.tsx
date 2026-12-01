import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  MacroRegimeDetail,
  MacroSignalLevel,
  MacroSignalsSummary,
} from '../../../../server/macroCava/types';
import { getMacroGuideById } from '../data/macroCavaGuides';
import { ChartHelpPopover } from './ChartHelpPopover';

interface RegimeBannerProps {
  regimeDetail: MacroRegimeDetail;
  signalsSummary: MacroSignalsSummary;
  onOpenGuide?: (guideId: string) => void;
  dynamicHelpEnabled?: boolean;
}

const REGIME_STYLES: Record<
  MacroSignalLevel,
  {
    wrapper: string;
    badge: string;
    dot: string;
    scoreText: string;
    Icon: typeof ShieldCheck;
  }
> = {
  ALCISTA: {
    wrapper:
      'border-emerald-500/40 bg-gradient-to-r from-emerald-950/60 via-[#0F1523] to-[#0F1523]',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    dot: 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]',
    scoreText: 'text-emerald-400',
    Icon: ShieldCheck,
  },
  NEUTRAL: {
    wrapper:
      'border-amber-500/40 bg-gradient-to-r from-amber-950/55 via-[#0F1523] to-[#0F1523]',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    dot: 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]',
    scoreText: 'text-amber-400',
    Icon: AlertTriangle,
  },
  ALERTA: {
    wrapper:
      'border-rose-500/45 bg-gradient-to-r from-rose-950/65 via-[#0F1523] to-[#0F1523]',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    dot: 'bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.9)]',
    scoreText: 'text-rose-400',
    Icon: ShieldAlert,
  },
};

const PILLAR_BADGE: Record<MacroSignalLevel, string> = {
  ALCISTA: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
  NEUTRAL: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  ALERTA: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
};

const SCORE_STEPS = [-3, -2, -1, 0, 1, 2, 3];

export const RegimeBanner: React.FC<RegimeBannerProps> = ({
  regimeDetail,
  signalsSummary,
  onOpenGuide,
  dynamicHelpEnabled = true,
}) => {
  const regimeKey = regimeDetail.regime || 'NEUTRAL';
  const style = REGIME_STYLES[regimeKey] || REGIME_STYLES.NEUTRAL;
  const StatusIcon = style.Icon;
  const score = regimeDetail.score ?? 0;
  const flags = signalsSummary.backtest_flags;
  const guide = getMacroGuideById('regime_banner');

  const formatScore = (val: number) => (val > 0 ? `+${val}` : `${val}`);

  const scoreCard = (
    <div
      className={`w-full rounded-lg border border-slate-800 bg-[#0B101B]/80 p-4 ${
        guide && onOpenGuide && dynamicHelpEnabled
          ? 'transition hover:border-sky-500/35 cursor-help'
          : ''
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-slate-400">
          <Gauge className="h-3.5 w-3.5 text-slate-400" />
          Puntuación Compuesta (3 Pilares)
          {guide && onOpenGuide && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenGuide(guide.id);
              }}
              className="rounded-full p-0.5 text-slate-500 hover:bg-sky-500/15 hover:text-sky-300 cursor-pointer"
              aria-label="Ayuda del Semáforo Global"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
        <span className={`font-mono text-2xl font-bold tabular-nums ${style.scoreText}`}>
          {formatScore(score)}
          <span className="text-xs font-normal text-slate-500"> / +3</span>
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-3">
        {SCORE_STEPS.map((step) => {
          const isSelected = step === score;
          let barColor = 'bg-slate-800';
          if (isSelected) {
            if (step >= 2) barColor = 'bg-emerald-400 ring-2 ring-emerald-400/40';
            else if (step <= -2) barColor = 'bg-rose-400 ring-2 ring-rose-400/40';
            else barColor = 'bg-amber-400 ring-2 ring-amber-400/40';
          } else if (step <= -2) {
            barColor = 'bg-rose-950/80';
          } else if (step >= 2) {
            barColor = 'bg-emerald-950/80';
          } else {
            barColor = 'bg-amber-950/60';
          }
          return (
            <div key={step} className="flex flex-col items-center gap-1">
              <div className={`h-2 w-full rounded-sm transition-all ${barColor}`} />
              <span
                className={`text-[10px] font-mono tabular-nums ${
                  isSelected ? 'text-white font-bold' : 'text-slate-500'
                }`}
              >
                {step > 0 ? `+${step}` : step}
              </span>
            </div>
          );
        })}
      </div>

      <div className="space-y-1.5 border-t border-slate-800/80 pt-2.5">
        {regimeDetail.pillars.map((pillar) => {
          const pStyle = PILLAR_BADGE[pillar.signal] || PILLAR_BADGE.NEUTRAL;
          return (
            <div key={pillar.id} className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium">{pillar.name}</span>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${pStyle}`}
                >
                  {pillar.signal}
                </span>
                <span className="w-6 text-right text-slate-300 font-semibold">
                  {formatScore(pillar.points)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      className={`rounded-xl border p-5 sm:p-6 shadow-xl shadow-black/30 ${style.wrapper}`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3 max-w-3xl">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-slate-400">
              <span className={`h-2.5 w-2.5 rounded-full animate-pulse ${style.dot}`} />
              Semáforo Global Macro
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-mono font-semibold tracking-wider ${style.badge}`}
            >
              <StatusIcon className="h-3.5 w-3.5" />
              {regimeDetail.short_label} ({regimeKey})
            </span>
            <span className="text-xs font-mono text-slate-400">
              Fecha cierre:{' '}
              <strong className="text-slate-200">{signalsSummary.as_of_date}</strong>
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white">
            {regimeDetail.title}
          </h2>

          <p className="text-sm leading-relaxed text-slate-300">
            {regimeDetail.interpretation}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(
              [
                { key: 'macro_risk_on', label: 'macro_risk_on' },
                { key: 'liquidity_expanding', label: 'liquidity_expanding' },
                { key: 'bond_stress_safe', label: 'bond_stress_safe' },
              ] as const
            ).map(({ key, label }) => {
              const active = Boolean(flags[key]);
              return (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-mono ${
                    active
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  {active ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <XCircle className="h-3 w-3" />
                  )}
                  {label}: {active ? 'true' : 'false'}
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:min-w-[340px] lg:items-end">
          {guide && onOpenGuide ? (
            <ChartHelpPopover
              guide={guide}
              onOpenDeepDive={onOpenGuide}
              enabled={dynamicHelpEnabled}
              className="w-full"
            >
              {scoreCard}
            </ChartHelpPopover>
          ) : (
            scoreCard
          )}
        </div>
      </div>
    </section>
  );
};
