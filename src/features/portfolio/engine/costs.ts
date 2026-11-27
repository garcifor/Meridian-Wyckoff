import type { AssetClass, AssetProfile } from '../../../types/market';
import { isDirectBondQuotedInPercent, resolveAssetYieldPct } from '../../../utils/formatters';
import type {
  DetectedProductCostProfile,
  PortfolioPosition,
  PortfolioProductCostType,
} from './types';

export const PREFERRED_COMMISSION_CURRENCIES = ['EUR', 'USD'] as const;
export const SUPPORTED_COMMISSION_CURRENCIES = [
  'EUR',
  'USD',
  'GBP',
  'CHF',
  'JPY',
  'CAD',
  'AUD',
  'DKK',
  'SEK',
  'NOK',
  'HKD',
  'MXN',
  'BRL',
  'CNY',
  'INR',
  'KRW',
] as const;

const KNOWN_ETF_TICKER_TER: Record<string, number> = {
  'IWDA.AS': 0.2,
  'VWCE.DE': 0.22,
  SPY: 0.09,
  QQQ: 0.2,
  VOO: 0.03,
  VTI: 0.03,
  'CSPX.L': 0.07,
  'SWDA.L': 0.2,
  'VUSA.AS': 0.07,
  'VUSA.L': 0.07,
  'EUNH.DE': 0.07,
  TLT: 0.15,
  LQD: 0.14,
  AGG: 0.03,
  BND: 0.03,
  SCHD: 0.06,
  IEF: 0.15,
  SHY: 0.15,
  HYG: 0.49,
};

export function extractTerFromMacroLabel(macroLabel?: string): number | null {
  if (!macroLabel) return null;
  const match = macroLabel.match(/TER\s*([0-9]+(?:[.,][0-9]+)?)\s*%/i);
  if (!match) return null;
  const parsed = Number(match[1].replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function resolveBondCouponPct(
  asset?: Pick<
    AssetProfile,
    'ticker' | 'name' | 'assetClass' | 'quoteUnit' | 'currency' | 'price' | 'fundamentals'
  > | null
): number {
  if (!asset) return 0;
  const f = asset.fundamentals;
  if (typeof f?.couponPct === 'number' && Number.isFinite(f.couponPct) && f.couponPct >= 0) {
    return Number(f.couponPct.toFixed(3));
  }
  if (f?.macroLabel) {
    const m = f.macroLabel.match(/Cup[óo]n\s*([0-9]+(?:[.,][0-9]+)?)\s*%/i);
    if (m) {
      const parsed = Number(m[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed >= 0) return Number(parsed.toFixed(3));
    }
  }
  if (asset.name) {
    const nm = asset.name.match(/\b([0-9]+(?:[.,][0-9]+)?)\s*%/);
    if (nm) {
      const parsed = Number(nm[1].replace(',', '.'));
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 25) {
        return Number(parsed.toFixed(3));
      }
    }
  }
  const fallbackYield = resolveAssetYieldPct(asset);
  if (fallbackYield !== null && Number.isFinite(fallbackYield) && fallbackYield >= 0) {
    return Number(fallbackYield.toFixed(3));
  }
  return 0;
}

export function isBondPercentPosition(
  position: Pick<
    PortfolioPosition,
    'isBondPercentQuoted' | 'assetClass' | 'ticker' | 'assetName' | 'currency'
  >,
  liveAsset?: Pick<AssetProfile, 'assetClass' | 'quoteUnit' | 'ticker' | 'name' | 'currency'>
): boolean {
  if (position.isBondPercentQuoted === true) return true;
  if (position.isBondPercentQuoted === false) return false;
  return isDirectBondQuotedInPercent(
    liveAsset ?? {
      assetClass: position.assetClass,
      ticker: position.ticker,
      name: position.assetName,
      currency: position.currency,
    }
  );
}

export function getDefaultHabitualCostsForType(type: PortfolioProductCostType): {
  terPct: number;
  custodyPct: number;
  entryFeePct: number;
} {
  switch (type) {
    case 'etf':
      return { terPct: 0.2, custodyPct: 0, entryFeePct: 0 };
    case 'bond':
      return { terPct: 0, custodyPct: 0.15, entryFeePct: 0.05 };
    case 'fund':
      return { terPct: 1.25, custodyPct: 0, entryFeePct: 0 };
    default:
      return { terPct: 0, custodyPct: 0, entryFeePct: 0 };
  }
}

export function detectPortfolioProductCostProfile(asset: {
  ticker: string;
  name?: string;
  assetClass?: AssetClass;
  sector?: string;
  macroLabel?: string;
}): DetectedProductCostProfile {
  const upperTicker = asset.ticker.trim().toUpperCase();
  const macroTer = extractTerFromMacroLabel(asset.macroLabel);
  const knownTer = KNOWN_ETF_TICKER_TER[upperTicker];
  const combinedText = `${upperTicker} ${asset.name ?? ''} ${asset.sector ?? ''} ${
    asset.macroLabel ?? ''
  }`;

  if (asset.assetClass === 'ETF') {
    const ter = macroTer ?? knownTer ?? 0.2;
    return {
      productType: 'etf',
      detectionSource: 'auto_class',
      detectionReason: `Detectado automáticamente como ETF (${
        macroTer !== null
          ? `TER ${macroTer}% en ficha`
          : knownTer !== undefined
          ? `TER habitual ${knownTer}%`
          : 'TER estimado 0,20%'
      }).`,
      suggestedTerPct: ter,
      suggestedCustodyPct: 0,
      suggestedEntryFeePct: 0,
    };
  }

  if (asset.assetClass === 'Bono') {
    const isBondEtf =
      macroTer !== null ||
      knownTer !== undefined ||
      /\b(ISHARES|ETF|UCITS|VANGUARD|SPDR)\b/i.test(combinedText);
    if (isBondEtf) {
      const ter = macroTer ?? knownTer ?? 0.15;
      return {
        productType: 'bond',
        detectionSource: 'auto_class',
        detectionReason: `Detectado automáticamente como Bono / ETF de Renta Fija (TER ${ter}% anual).`,
        suggestedTerPct: ter,
        suggestedCustodyPct: 0,
        suggestedEntryFeePct: 0,
      };
    }
    return {
      productType: 'bond',
      detectionSource: 'auto_class',
      detectionReason:
        'Detectado automáticamente como Bono / Renta Fija directa (custodia anual y canon de liquidación habituales).',
      suggestedTerPct: 0,
      suggestedCustodyPct: 0.15,
      suggestedEntryFeePct: 0.05,
    };
  }

  if (asset.assetClass === 'Fondo de Inversión') {
    const ter = macroTer ?? 1.25;
    return {
      productType: 'fund',
      detectionSource: 'auto_class',
      detectionReason: `Detectado automáticamente como Fondo de Inversión (${
        macroTer !== null
          ? `TER ${macroTer}% anual en ficha`
          : 'gastos corrientes estimados 1,25%'
      }).`,
      suggestedTerPct: ter,
      suggestedCustodyPct: 0,
      suggestedEntryFeePct: 0,
    };
  }

  if (
    knownTer !== undefined ||
    /\b(ETF|UCITS|ETC|ETN|ISHARES|SPDR|XTRACKERS|WISDOMTREE|LYXOR)\b/i.test(combinedText)
  ) {
    const ter = macroTer ?? knownTer ?? 0.2;
    return {
      productType: 'etf',
      detectionSource: 'auto_heuristic',
      detectionReason: `Detectado automáticamente como ETF por nombre/ticker (TER ${ter}% anual).`,
      suggestedTerPct: ter,
      suggestedCustodyPct: 0,
      suggestedEntryFeePct: 0,
    };
  }

  if (
    /\b(BONO|BOND|TREASURY|TREASURIES|BUND|GILT|OBLIGACI[ÓO]N|RENTA FIJA|FIXED INCOME)\b/i.test(
      combinedText
    )
  ) {
    return {
      productType: 'bond',
      detectionSource: 'auto_heuristic',
      detectionReason: 'Detectado automáticamente como Bono por nombre/sector.',
      suggestedTerPct: macroTer ?? 0,
      suggestedCustodyPct: 0.15,
      suggestedEntryFeePct: 0.05,
    };
  }

  if (/\b(FONDO|FUND|SICAV|F\.I\.|INDEX FUND|MUTUAL)\b/i.test(combinedText)) {
    return {
      productType: 'fund',
      detectionSource: 'auto_heuristic',
      detectionReason: 'Detectado automáticamente como Fondo de Inversión por nombre/ficha.',
      suggestedTerPct: macroTer ?? 1.25,
      suggestedCustodyPct: 0,
      suggestedEntryFeePct: 0,
    };
  }

  return {
    productType: 'standard',
    detectionSource: 'unclassified',
    detectionReason:
      'No detectado automáticamente como ETF, bono o fondo. Si aplica, indícalo manualmente abajo para incluir sus costes habituales (TER, custodia o suscripción).',
    suggestedTerPct: 0,
    suggestedCustodyPct: 0,
    suggestedEntryFeePct: 0,
  };
}
