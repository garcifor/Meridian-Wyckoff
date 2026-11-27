import React, { useEffect, useMemo, useState } from 'react';
import { Search, Star, X } from 'lucide-react';
import type { AssetProfile, FavoriteAsset } from '../../../types/market';
import {
  formatAssetPrice,
  formatNumber,
  formatPrice,
  isDirectBondQuotedInPercent,
} from '../../../utils/formatters';
import {
  computePositionAmounts,
  detectPortfolioProductCostProfile,
  getDefaultHabitualCostsForType,
  PREFERRED_COMMISSION_CURRENCIES,
  resolveBondCouponPct,
  SUPPORTED_COMMISSION_CURRENCIES,
  type PortfolioBaseCurrency,
  type PortfolioCommissionMode,
  type PortfolioInputMode,
  type PortfolioPosition,
  type PortfolioProductCostType,
  type PortfolioProductDetectionSource,
} from '../engine';

interface AddPositionFormProps {
  profileId: string;
  baseCurrency: PortfolioBaseCurrency;
  favorites: FavoriteAsset[];
  assetsByTicker: Record<string, AssetProfile>;
  fxMap: Record<string, number>;
  onAddPosition: (newPosition: PortfolioPosition) => void;
  onClose: () => void;
  onOpenAddFavorite?: () => void;
}

export const AddPositionForm: React.FC<AddPositionFormProps> = ({
  profileId,
  baseCurrency,
  favorites,
  assetsByTicker,
  fxMap,
  onAddPosition,
  onClose,
  onOpenAddFavorite,
}) => {
  const [assetSearchQuery, setAssetSearchQuery] = useState('');
  const [selectedNewTicker, setSelectedNewTicker] = useState('');
  const [newInputMode, setNewInputMode] = useState<PortfolioInputMode>('shares');
  const [newQuantityOrAmount, setNewQuantityOrAmount] = useState('10');
  const [newBuyPrice, setNewBuyPrice] = useState('');
  const [newBoughtAt, setNewBoughtAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [newCommissionMode, setNewCommissionMode] = useState<PortfolioCommissionMode>('fixed');
  const [newCommissionInput, setNewCommissionInput] = useState('0');
  const [newCommissionCurrency, setNewCommissionCurrency] = useState<string>(baseCurrency);
  const [newProductCostType, setNewProductCostType] =
    useState<PortfolioProductCostType>('standard');
  const [newProductDetectionSource, setNewProductDetectionSource] =
    useState<PortfolioProductDetectionSource>('unclassified');
  const [newProductDetectionReason, setNewProductDetectionReason] = useState('');
  const [newTerPct, setNewTerPct] = useState('0');
  const [newCustodyPct, setNewCustodyPct] = useState('0');
  const [newEntryFeePct, setNewEntryFeePct] = useState('0');
  const [newBondCouponPct, setNewBondCouponPct] = useState('0');
  const [addPositionError, setAddPositionError] = useState<string | null>(null);

  useEffect(() => {
    setNewCommissionCurrency(baseCurrency);
  }, [profileId, baseCurrency]);

  const favoriteAssetOptions = useMemo(() => {
    const sortedFavs = [...favorites].sort((a, b) => {
      if (Boolean(a.isPreferred) !== Boolean(b.isPreferred)) {
        return a.isPreferred ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'es');
    });

    const query = assetSearchQuery.trim().toLowerCase();
    return sortedFavs
      .map((fav) => {
        const asset = assetsByTicker[fav.ticker.toUpperCase()];
        return {
          fav,
          asset,
          ticker: fav.ticker,
          name: asset?.name ?? fav.name,
          currency: asset?.currency ?? fav.currency,
          price: asset?.price ?? 0,
          changePercent: asset?.changePercent ?? 0,
          assetClass: asset?.assetClass ?? fav.assetClass,
        };
      })
      .filter((item) => {
        if (!query) return true;
        return (
          item.ticker.toLowerCase().includes(query) ||
          item.name.toLowerCase().includes(query) ||
          item.fav.isin.toLowerCase().includes(query) ||
          item.assetClass.toLowerCase().includes(query)
        );
      });
  }, [favorites, assetsByTicker, assetSearchQuery]);

  const applyAutoProductDetection = (opt: {
    ticker: string;
    name: string;
    assetClass: AssetProfile['assetClass'];
    asset?: AssetProfile;
  }) => {
    const detected = detectPortfolioProductCostProfile({
      ticker: opt.ticker,
      name: opt.name,
      assetClass: opt.assetClass,
      sector: opt.asset?.sector,
      macroLabel: opt.asset?.fundamentals?.macroLabel,
    });
    setNewProductCostType(detected.productType);
    setNewProductDetectionSource(detected.detectionSource);
    setNewProductDetectionReason(detected.detectionReason);
    setNewTerPct(String(detected.suggestedTerPct));
    setNewCustodyPct(String(detected.suggestedCustodyPct));
    setNewEntryFeePct(String(detected.suggestedEntryFeePct));

    const isBondPct = isDirectBondQuotedInPercent(
      opt.asset ?? {
        assetClass: opt.assetClass,
        ticker: opt.ticker,
        name: opt.name,
      }
    );
    if (isBondPct) {
      setNewInputMode('amount');
      const suggestedCoupon = resolveBondCouponPct(opt.asset);
      setNewBondCouponPct(String(suggestedCoupon));
      setNewQuantityOrAmount((prev) => (!prev.trim() || prev.trim() === '10' ? '1000' : prev));
    } else {
      setNewBondCouponPct('0');
    }
  };

  useEffect(() => {
    if (
      selectedNewTicker &&
      favoriteAssetOptions.some((o) => o.ticker.toUpperCase() === selectedNewTicker.toUpperCase())
    ) {
      return;
    }
    const first = favoriteAssetOptions[0];
    if (first) {
      setSelectedNewTicker(first.ticker);
      setNewBuyPrice(first.price > 0 ? String(first.price) : '');
      applyAutoProductDetection(first);
    }
  }, [favoriteAssetOptions, selectedNewTicker]);

  const selectedAddOption = useMemo(
    () =>
      favoriteAssetOptions.find(
        (o) => o.ticker.toUpperCase() === selectedNewTicker.toUpperCase()
      ) ??
      (selectedNewTicker
        ? (() => {
            const fav = favorites.find(
              (f) => f.ticker.toUpperCase() === selectedNewTicker.toUpperCase()
            );
            const asset = assetsByTicker[selectedNewTicker.toUpperCase()];
            if (!fav) return null;
            return {
              fav,
              asset,
              ticker: fav.ticker,
              name: asset?.name ?? fav.name,
              currency: asset?.currency ?? fav.currency,
              price: asset?.price ?? 0,
              changePercent: asset?.changePercent ?? 0,
              assetClass: asset?.assetClass ?? fav.assetClass,
            };
          })()
        : null),
    [favoriteAssetOptions, selectedNewTicker, favorites, assetsByTicker]
  );

  const isSelectedAddBondPercent = useMemo(() => {
    if (!selectedAddOption) return false;
    return isDirectBondQuotedInPercent(
      selectedAddOption.asset ?? {
        assetClass: selectedAddOption.assetClass,
        ticker: selectedAddOption.ticker,
        name: selectedAddOption.name,
        currency: selectedAddOption.currency,
      }
    );
  }, [selectedAddOption]);

  useEffect(() => {
    if (isSelectedAddBondPercent && newInputMode !== 'amount') {
      setNewInputMode('amount');
    }
  }, [isSelectedAddBondPercent, newInputMode]);

  const parsedBondCouponPct = useMemo(() => {
    if (!isSelectedAddBondPercent) return 0;
    const raw = newBondCouponPct.trim();
    if (!raw) return 0;
    const val = Number(raw.replace(',', '.'));
    return Number.isFinite(val) ? val : NaN;
  }, [isSelectedAddBondPercent, newBondCouponPct]);

  const availableCommissionCurrencies = useMemo(() => {
    const baseList: string[] = [...SUPPORTED_COMMISSION_CURRENCIES];
    const assetCurr = selectedAddOption?.currency?.trim().toUpperCase();
    if (assetCurr && assetCurr !== '%' && !baseList.includes(assetCurr)) {
      baseList.push(assetCurr);
    }
    return baseList;
  }, [selectedAddOption?.currency]);

  const parsedCommissionInput = useMemo(() => {
    const raw = newCommissionInput.trim();
    if (!raw) return 0;
    const val = Number(raw.replace(',', '.'));
    return Number.isFinite(val) ? val : NaN;
  }, [newCommissionInput]);

  const parsedEntryFeePct = useMemo(() => {
    if (newProductCostType === 'standard') return 0;
    const raw = newEntryFeePct.trim();
    if (!raw) return 0;
    const val = Number(raw.replace(',', '.'));
    return Number.isFinite(val) ? val : NaN;
  }, [newProductCostType, newEntryFeePct]);

  const parsedAnnualOngoingPct = useMemo(() => {
    if (newProductCostType === 'standard') return 0;
    const ter = Number((newTerPct.trim() || '0').replace(',', '.'));
    const custody = Number((newCustodyPct.trim() || '0').replace(',', '.'));
    const safeTer = Number.isFinite(ter) && ter > 0 ? ter : 0;
    const safeCustody = Number.isFinite(custody) && custody > 0 ? custody : 0;
    return Number((safeTer + safeCustody).toFixed(4));
  }, [newProductCostType, newTerPct, newCustodyPct]);

  const computedAddPreview = useMemo(() => {
    const qty = Number(newQuantityOrAmount.replace(',', '.'));
    const buy = Number(newBuyPrice.replace(',', '.'));
    return computePositionAmounts({
      inputMode: isSelectedAddBondPercent ? 'amount' : newInputMode,
      value: qty,
      buyPrice: buy,
      commissionMode: newCommissionMode,
      commissionValue: parsedCommissionInput,
      commissionCurrency: newCommissionCurrency,
      assetCurrency: selectedAddOption?.currency ?? baseCurrency,
      fxMap,
      entryFeePct: parsedEntryFeePct,
      isBondPercentQuoted: isSelectedAddBondPercent,
    });
  }, [
    isSelectedAddBondPercent,
    newInputMode,
    newQuantityOrAmount,
    newBuyPrice,
    newCommissionMode,
    parsedCommissionInput,
    newCommissionCurrency,
    selectedAddOption?.currency,
    baseCurrency,
    fxMap,
    parsedEntryFeePct,
  ]);

  const handleSelectDropdownTicker = (ticker: string) => {
    setSelectedNewTicker(ticker);
    const opt = favoriteAssetOptions.find(
      (o) => o.ticker.toUpperCase() === ticker.toUpperCase()
    );
    const asset = opt?.asset ?? assetsByTicker[ticker.toUpperCase()];
    const live = opt?.price || asset?.price || 0;
    if (live > 0) {
      setNewBuyPrice(String(live));
    }
    if (opt) {
      applyAutoProductDetection(opt);
    } else if (asset) {
      applyAutoProductDetection({
        ticker: asset.ticker,
        name: asset.name,
        assetClass: asset.assetClass,
        asset,
      });
    }
    setAddPositionError(null);
  };

  const handleManualProductTypeSelect = (nextType: PortfolioProductCostType) => {
    setNewProductCostType(nextType);
    const labelMap: Record<PortfolioProductCostType, string> = {
      standard: 'Estándar / Acción',
      etf: 'ETF',
      bond: 'Bono / Renta Fija',
      fund: 'Fondo de Inversión',
    };

    if (selectedAddOption) {
      const autoDetected = detectPortfolioProductCostProfile({
        ticker: selectedAddOption.ticker,
        name: selectedAddOption.name,
        assetClass: selectedAddOption.assetClass,
        sector: selectedAddOption.asset?.sector,
        macroLabel: selectedAddOption.asset?.fundamentals?.macroLabel,
      });
      if (autoDetected.productType === nextType) {
        setNewProductDetectionSource(autoDetected.detectionSource);
        setNewProductDetectionReason(autoDetected.detectionReason);
        setNewTerPct(String(autoDetected.suggestedTerPct));
        setNewCustodyPct(String(autoDetected.suggestedCustodyPct));
        setNewEntryFeePct(String(autoDetected.suggestedEntryFeePct));
        setAddPositionError(null);
        return;
      }
    }

    const defaults = getDefaultHabitualCostsForType(nextType);
    setNewProductDetectionSource('manual');
    setNewProductDetectionReason(
      nextType === 'standard'
        ? 'Indicado manualmente como activo estándar sin costes estructurales recurrentes.'
        : `Indicado manualmente como ${labelMap[nextType]} con sus costes habituales editables.`
    );
    setNewTerPct(String(defaults.terPct));
    setNewCustodyPct(String(defaults.custodyPct));
    setNewEntryFeePct(String(defaults.entryFeePct));
    setAddPositionError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAddOption) {
      setAddPositionError('Selecciona un activo de tu lista de Favoritos.');
      return;
    }
    const qty = Number(newQuantityOrAmount.replace(',', '.'));
    const buy = Number(newBuyPrice.replace(',', '.'));
    const terVal =
      newProductCostType === 'standard' ? 0 : Number((newTerPct.trim() || '0').replace(',', '.'));
    const custodyVal =
      newProductCostType === 'standard'
        ? 0
        : Number((newCustodyPct.trim() || '0').replace(',', '.'));
    const couponVal = isSelectedAddBondPercent
      ? Number((newBondCouponPct.trim() || '0').replace(',', '.'))
      : 0;

    if (!Number.isFinite(terVal) || terVal < 0 || !Number.isFinite(custodyVal) || custodyVal < 0) {
      setAddPositionError('Los porcentajes de TER o custodia no pueden ser negativos.');
      return;
    }
    if (isSelectedAddBondPercent && (!Number.isFinite(couponVal) || couponVal < 0)) {
      setAddPositionError('El porcentaje de cupón anual del bono no puede ser negativo.');
      return;
    }

    const effectiveInputMode: PortfolioInputMode = isSelectedAddBondPercent
      ? 'amount'
      : newInputMode;

    const calc = computePositionAmounts({
      inputMode: effectiveInputMode,
      value: qty,
      buyPrice: buy,
      commissionMode: newCommissionMode,
      commissionValue: parsedCommissionInput,
      commissionCurrency: newCommissionCurrency,
      assetCurrency: selectedAddOption.currency,
      fxMap,
      entryFeePct: parsedEntryFeePct,
      isBondPercentQuoted: isSelectedAddBondPercent,
    });
    if (!calc.valid) {
      setAddPositionError(calc.error ?? 'Revisa los importes introducidos.');
      return;
    }

    const newPos: PortfolioPosition = {
      id: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ticker: selectedAddOption.ticker,
      assetName: selectedAddOption.name,
      isin: selectedAddOption.fav.isin,
      currency: selectedAddOption.currency,
      assetClass: selectedAddOption.assetClass,
      status: 'active',
      inputMode: effectiveInputMode,
      isBondPercentQuoted: isSelectedAddBondPercent,
      nominalAmount:
        isSelectedAddBondPercent && calc.nominalAmount !== null ? calc.nominalAmount : undefined,
      couponPct: isSelectedAddBondPercent ? Number(couponVal.toFixed(4)) : undefined,
      shares: calc.shares,
      buyPrice: Number(buy.toFixed(4)),
      grossInvestedAmount: calc.grossInvestedAmount,
      investedAmount: calc.investedAmount,
      commissionMode: newCommissionMode,
      commissionInput: Number(parsedCommissionInput.toFixed(4)),
      commissionCurrency: calc.commissionCurrency,
      commissionFxRateToAsset: calc.commissionFxRateToAsset,
      commissionAmount: calc.commissionAmount,
      productCostType: newProductCostType,
      productDetectionSource: newProductDetectionSource,
      terPct: Number(terVal.toFixed(4)),
      custodyPct: Number(custodyVal.toFixed(4)),
      entryFeePct: Number(parsedEntryFeePct.toFixed(4)),
      entryFeeAmount: calc.entryFeeAmount,
      boughtAt: newBoughtAt || new Date().toISOString().slice(0, 10),
      includedInTotals: true,
    };

    onAddPosition(newPos);
    setNewCommissionInput('0');
    setAddPositionError(null);
  };

  return (
    <section
      aria-label="Registrar nueva inversión en la cartera"
      data-testid="add-position-form-panel"
      className="bg-[#111827] border border-emerald-500/40 rounded-lg p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-display font-bold text-slate-100">
            Añadir Activo desde Favoritos
          </h3>
          <p className="text-[11px] text-slate-400">
            Selecciona el activo a seguir de tu lista de Favoritos, indica la compra en acciones o en importe y el precio de compra. La divisa se toma automáticamente de la cotización del activo.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar formulario de compra"
          className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {favorites.length === 0 ? (
        <div className="p-4 bg-[#0B101B] border border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-300">
            No tienes activos en Favoritos todavía. Añade al menos un favorito para seguirlo en la cartera.
          </span>
          {onOpenAddFavorite && (
            <button
              type="button"
              onClick={onOpenAddFavorite}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-md cursor-pointer"
            >
              + Añadir Favorito
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Favorite Dropdown + Search */}
            <div className="lg:col-span-5 space-y-2">
              <label
                htmlFor="portfolio-asset-search"
                className="block text-[11px] font-medium text-slate-300"
              >
                Activo a seguir (Favoritos: {favorites.length})
              </label>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="portfolio-asset-search"
                  type="text"
                  value={assetSearchQuery}
                  onChange={(e) => setAssetSearchQuery(e.target.value)}
                  placeholder="Filtrar favorito por ticker, nombre o ISIN..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                aria-label="Seleccionar activo favorito a seguir"
                data-testid="portfolio-favorite-select"
                value={selectedNewTicker}
                onChange={(e) => handleSelectDropdownTicker(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {favoriteAssetOptions.map((opt) => (
                  <option key={opt.ticker} value={opt.ticker}>
                    {opt.fav.isPreferred ? '★ ' : ''}
                    {opt.ticker} — {opt.name} ({opt.currency} ·{' '}
                    {formatAssetPrice(
                      opt.price,
                      opt.asset ?? {
                        assetClass: opt.fav.assetClass,
                        ticker: opt.ticker,
                        name: opt.name,
                        currency: opt.currency,
                      }
                    )}
                    )
                  </option>
                ))}
              </select>

              {selectedAddOption && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#0B101B] border border-slate-800 text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-300">
                    {selectedAddOption.fav.isPreferred && (
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
                    )}
                    <span>Valor en tiempo real:</span>
                    <span
                      data-testid="add-asset-live-price"
                      className="font-mono font-bold text-slate-100"
                    >
                      {formatAssetPrice(
                        selectedAddOption.price,
                        selectedAddOption.asset ?? {
                          assetClass: selectedAddOption.fav.assetClass,
                          ticker: selectedAddOption.ticker,
                          name: selectedAddOption.name,
                          currency: selectedAddOption.currency,
                        }
                      )}
                    </span>
                  </div>
                  <span className="font-mono px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                    {isDirectBondQuotedInPercent(
                      selectedAddOption.asset ?? {
                        assetClass: selectedAddOption.fav.assetClass,
                        ticker: selectedAddOption.ticker,
                        name: selectedAddOption.name,
                        currency: selectedAddOption.currency,
                      }
                    )
                      ? `% s/ nominal · ${selectedAddOption.currency}`
                      : `Divisa: ${selectedAddOption.currency}`}
                  </span>
                </div>
              )}
            </div>

            {/* Input Mode + Quantity/Amount + Buy Price + Date */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-300">
                  Modalidad de compra
                </span>
                {isSelectedAddBondPercent ? (
                  <div
                    data-testid="bond-nominal-only-badge"
                    className="inline-flex items-center gap-2 bg-blue-500/15 border border-blue-500/40 text-blue-200 rounded-md px-3 py-1 text-xs font-medium"
                  >
                    <span>
                      Solo importe nominal ({selectedAddOption?.currency ?? 'EUR'} · % s/ nominal)
                    </span>
                  </div>
                ) : (
                  <div
                    role="group"
                    aria-label="Compra en acciones o en importe"
                    className="inline-flex bg-[#0B101B] border border-slate-700 rounded-md p-0.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setNewInputMode('shares')}
                      data-testid="input-mode-shares"
                      className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                        newInputMode === 'shares'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      En acciones / títulos
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewInputMode('amount')}
                      data-testid="input-mode-amount"
                      className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                        newInputMode === 'amount'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      En importe ({selectedAddOption?.currency ?? 'EUR'})
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="portfolio-qty-amount"
                  className="block text-[11px] font-medium text-slate-300 mb-1"
                >
                  {isSelectedAddBondPercent
                    ? `Importe nominal (${selectedAddOption?.currency ?? 'EUR'})`
                    : newInputMode === 'shares'
                    ? 'Número de acciones compradas'
                    : `Importe invertido (${selectedAddOption?.currency ?? 'EUR'})`}
                </label>
                <input
                  id="portfolio-qty-amount"
                  type="number"
                  step="any"
                  min="0.0001"
                  value={newQuantityOrAmount}
                  onChange={(e) => {
                    setNewQuantityOrAmount(e.target.value);
                    setAddPositionError(null);
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="portfolio-buy-price"
                  className="block text-[11px] font-medium text-slate-300 mb-1"
                >
                  {isSelectedAddBondPercent
                    ? `% de valoración de compra (% s/ nominal · ${selectedAddOption?.currency ?? 'EUR'})`
                    : `Precio de compra (${selectedAddOption?.currency ?? 'EUR'})`}
                </label>
                <input
                  id="portfolio-buy-price"
                  type="number"
                  step="any"
                  min="0.0001"
                  value={newBuyPrice}
                  onChange={(e) => {
                    setNewBuyPrice(e.target.value);
                    setAddPositionError(null);
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="portfolio-bought-at"
                  className="block text-[11px] font-medium text-slate-300 mb-1"
                >
                  Fecha de compra
                </label>
                <input
                  id="portfolio-bought-at"
                  type="date"
                  value={newBoughtAt}
                  onChange={(e) => setNewBoughtAt(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              {isSelectedAddBondPercent && (
                <div>
                  <label
                    htmlFor="portfolio-bond-coupon"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    Cupón anual (% s/ nominal · prorrateado)
                  </label>
                  <div className="relative">
                    <input
                      id="portfolio-bond-coupon"
                      data-testid="portfolio-bond-coupon-input"
                      type="number"
                      step="any"
                      min="0"
                      value={newBondCouponPct}
                      onChange={(e) => {
                        setNewBondCouponPct(e.target.value);
                        setAddPositionError(null);
                      }}
                      placeholder="Ej. 3.25"
                      className="w-full pr-10 pl-3 py-2 text-xs font-mono tabular-nums bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                      %
                    </span>
                  </div>
                </div>
              )}

              {/* Commission Input */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="portfolio-commission-input"
                    className="block text-[11px] font-medium text-slate-300"
                  >
                    Comisión de compra
                  </label>
                  <div
                    role="group"
                    aria-label="Tipo de comisión de compra"
                    className="inline-flex bg-[#0B101B] border border-slate-700 rounded p-0.5 text-[10px]"
                  >
                    <button
                      type="button"
                      data-testid="portfolio-commission-mode-fixed"
                      onClick={() => setNewCommissionMode('fixed')}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        newCommissionMode === 'fixed'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      Coste fijo
                    </button>
                    <button
                      type="button"
                      data-testid="portfolio-commission-mode-percent"
                      onClick={() => setNewCommissionMode('percent')}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        newCommissionMode === 'percent'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      % s/ importe
                    </button>
                  </div>
                </div>

                {newCommissionMode === 'fixed' ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        id="portfolio-commission-input"
                        data-testid="portfolio-commission-input"
                        type="number"
                        step="any"
                        min="0"
                        value={newCommissionInput}
                        onChange={(e) => {
                          setNewCommissionInput(e.target.value);
                          setAddPositionError(null);
                        }}
                        placeholder="Ej. 4.95"
                        className="flex-1 min-w-0 px-3 py-2 text-xs font-mono tabular-nums bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                      />
                      <div
                        role="group"
                        aria-label="Monedas preferidas para comisión"
                        className="inline-flex items-center bg-[#0B101B] border border-slate-700 rounded-md p-0.5 shrink-0"
                      >
                        {PREFERRED_COMMISSION_CURRENCIES.map((curr) => (
                          <button
                            key={curr}
                            type="button"
                            data-testid={`portfolio-commission-currency-${curr}`}
                            onClick={() => setNewCommissionCurrency(curr)}
                            className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                              newCommissionCurrency.toUpperCase() === curr
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-400 hover:text-slate-100'
                            }`}
                          >
                            {curr}
                          </button>
                        ))}
                      </div>
                      <select
                        id="portfolio-commission-currency-select"
                        data-testid="portfolio-commission-currency-select"
                        aria-label="Moneda de la comisión del bróker"
                        value={newCommissionCurrency.toUpperCase()}
                        onChange={(e) => setNewCommissionCurrency(e.target.value)}
                        className="px-2 py-2 text-[11px] font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-200 focus:outline-none focus:border-blue-500 shrink-0 cursor-pointer"
                      >
                        <optgroup label="Preferidas">
                          <option value="EUR">EUR (€)</option>
                          <option value="USD">USD ($)</option>
                        </optgroup>
                        <optgroup label="Otras monedas">
                          {availableCommissionCurrencies
                            .filter((c) => c !== 'EUR' && c !== 'USD')
                            .map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                        </optgroup>
                      </select>
                    </div>

                    {selectedAddOption &&
                      newCommissionCurrency.toUpperCase() !==
                        selectedAddOption.currency.toUpperCase() && (
                        <p
                          data-testid="commission-fx-preview"
                          className="text-[11px] font-mono text-blue-300 tabular-nums"
                        >
                          {parsedCommissionInput > 0 && computedAddPreview.valid
                            ? `Equiv. en ${selectedAddOption.currency}: ${formatPrice(
                                computedAddPreview.commissionAmount,
                                selectedAddOption.currency,
                                2
                              )} (1 ${newCommissionCurrency.toUpperCase()} = ${formatNumber(
                                computedAddPreview.commissionFxRateToAsset,
                                4
                              )} ${selectedAddOption.currency})`
                            : `Conversión automática ${newCommissionCurrency.toUpperCase()} → ${selectedAddOption.currency} (1 ${newCommissionCurrency.toUpperCase()} = ${formatNumber(
                                computedAddPreview.commissionFxRateToAsset,
                                4
                              )} ${selectedAddOption.currency})`}
                        </p>
                      )}
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      id="portfolio-commission-input"
                      data-testid="portfolio-commission-input"
                      type="number"
                      step="any"
                      min="0"
                      value={newCommissionInput}
                      onChange={(e) => {
                        setNewCommissionInput(e.target.value);
                        setAddPositionError(null);
                      }}
                      placeholder="Ej. 0.25"
                      className="w-full pr-12 pl-3 py-2 text-xs font-mono tabular-nums bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                      %
                    </span>
                  </div>
                )}
              </div>

              {/* Real-time calculated investment & cost preview */}
              <div className="sm:col-span-2 bg-[#0B101B] border border-slate-800 rounded-md px-3.5 py-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    {isSelectedAddBondPercent
                      ? 'Coste de compra del bono (Nominal × % valoración + comisiones)'
                      : newInputMode === 'shares'
                      ? 'Inversión realizada total (capital + comisiones entrada)'
                      : 'Acciones equivalentes e inversión total (incl. comisiones)'}
                  </span>
                  <div
                    data-testid="add-position-computed-preview"
                    className="text-sm font-mono font-bold text-emerald-300 tabular-nums"
                  >
                    {computedAddPreview.valid
                      ? isSelectedAddBondPercent
                        ? formatPrice(
                            computedAddPreview.investedAmount,
                            selectedAddOption?.currency ?? 'EUR',
                            2
                          )
                        : newInputMode === 'shares'
                        ? formatPrice(
                            computedAddPreview.investedAmount,
                            selectedAddOption?.currency ?? 'EUR',
                            2
                          )
                        : `${formatNumber(computedAddPreview.shares, 4)} acc. · ${formatPrice(
                            computedAddPreview.investedAmount,
                            selectedAddOption?.currency ?? 'EUR',
                            2
                          )}`
                      : '—'}
                  </div>
                </div>
                {computedAddPreview.valid && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400 tabular-nums border-t border-slate-800/80 pt-1.5">
                    {isSelectedAddBondPercent && computedAddPreview.nominalAmount !== null ? (
                      <span>
                        Nominal {formatNumber(computedAddPreview.nominalAmount, 2)} ×{' '}
                        {formatNumber(Number(newBuyPrice.replace(',', '.')) || 0, 2)}% ={' '}
                        {formatPrice(
                          computedAddPreview.grossInvestedAmount,
                          selectedAddOption?.currency ?? 'EUR',
                          2
                        )}
                      </span>
                    ) : (
                      <span>
                        Bruto:{' '}
                        {formatPrice(
                          computedAddPreview.grossInvestedAmount,
                          selectedAddOption?.currency ?? 'EUR',
                          2
                        )}
                      </span>
                    )}
                    <span>·</span>
                    <span>
                      Comisión compra:{' '}
                      {formatPrice(
                        computedAddPreview.commissionAmount,
                        selectedAddOption?.currency ?? 'EUR',
                        2
                      )}
                      {newCommissionMode === 'fixed' &&
                      selectedAddOption &&
                      computedAddPreview.commissionCurrency !==
                        selectedAddOption.currency.toUpperCase() &&
                      computedAddPreview.commissionOriginalAmount > 0
                        ? ` (${formatPrice(
                            computedAddPreview.commissionOriginalAmount,
                            computedAddPreview.commissionCurrency,
                            2
                          )})`
                        : ''}
                    </span>
                    {isSelectedAddBondPercent &&
                      computedAddPreview.nominalAmount !== null &&
                      Number.isFinite(parsedBondCouponPct) &&
                      parsedBondCouponPct > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-300">
                            Cupón {formatNumber(parsedBondCouponPct, 2)}%: +
                            {formatPrice(
                              computedAddPreview.nominalAmount * (parsedBondCouponPct / 100),
                              selectedAddOption?.currency ?? 'EUR',
                              2
                            )}
                            /año (prorrateado)
                          </span>
                        </>
                      )}
                    {computedAddPreview.entryFeeAmount > 0 && (
                      <>
                        <span>·</span>
                        <span>
                          Suscripción / Canon:{' '}
                          {formatPrice(
                            computedAddPreview.entryFeeAmount,
                            selectedAddOption?.currency ?? 'EUR',
                            2
                          )}
                        </span>
                      </>
                    )}
                    {newProductCostType !== 'standard' && parsedAnnualOngoingPct > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-blue-300">
                          Coste anual est. ({formatNumber(parsedAnnualOngoingPct, 2)}%):{' '}
                          {formatPrice(
                            computedAddPreview.grossInvestedAmount *
                              (parsedAnnualOngoingPct / 100),
                            selectedAddOption?.currency ?? 'EUR',
                            2
                          )}
                          /año
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Product Type Auto-Detection + Manual Override & Habitual Costs */}
          <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-200">
                  Tipo de producto y costes habituales (ETF, Bono o Fondo)
                </div>
                <p
                  data-testid="product-cost-detection-banner"
                  className={`text-[11px] ${
                    newProductDetectionSource === 'unclassified'
                      ? 'text-amber-300'
                      : newProductDetectionSource === 'manual'
                      ? 'text-blue-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {newProductDetectionReason ||
                    'Selecciona un activo para detectar si es ETF, bono o fondo de inversión.'}
                </p>
              </div>

              <div
                role="group"
                aria-label="Tipo de instrumento para costes habituales"
                className="inline-flex flex-wrap bg-[#111827] border border-slate-700 rounded-md p-0.5 text-[11px]"
              >
                {(
                  [
                    { id: 'standard', label: 'Estándar / Acción' },
                    { id: 'etf', label: 'ETF' },
                    { id: 'bond', label: 'Bono' },
                    { id: 'fund', label: 'Fondo de Inversión' },
                  ] as Array<{ id: PortfolioProductCostType; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`product-type-${opt.id}`}
                    onClick={() => handleManualProductTypeSelect(opt.id)}
                    className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      newProductCostType === opt.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {newProductCostType !== 'standard' && (
              <div
                data-testid="habitual-product-costs-fields"
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80"
              >
                <div>
                  <label
                    htmlFor="portfolio-ter-input"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    {newProductCostType === 'etf'
                      ? 'TER del ETF (% anual)'
                      : newProductCostType === 'fund'
                      ? 'TER / Gestión + Dep. (% anual)'
                      : 'TER vehículo / Gastos (% anual)'}
                  </label>
                  <div className="relative">
                    <input
                      id="portfolio-ter-input"
                      data-testid="portfolio-ter-input"
                      type="number"
                      step="any"
                      min="0"
                      value={newTerPct}
                      onChange={(e) => {
                        setNewTerPct(e.target.value);
                        setAddPositionError(null);
                      }}
                      className="w-full pr-8 pl-3 py-1.5 text-xs font-mono tabular-nums bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                      %
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="portfolio-custody-input"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    {newProductCostType === 'bond'
                      ? 'Custodia / Admón. (% anual)'
                      : 'Custodia / Mantenimiento (% anual)'}
                  </label>
                  <div className="relative">
                    <input
                      id="portfolio-custody-input"
                      data-testid="portfolio-custody-input"
                      type="number"
                      step="any"
                      min="0"
                      value={newCustodyPct}
                      onChange={(e) => {
                        setNewCustodyPct(e.target.value);
                        setAddPositionError(null);
                      }}
                      className="w-full pr-8 pl-3 py-1.5 text-xs font-mono tabular-nums bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                      %
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="portfolio-entry-fee-input"
                    className="block text-[11px] font-medium text-slate-300 mb-1"
                  >
                    {newProductCostType === 'fund'
                      ? 'Suscripción / Entrada (% puntual)'
                      : newProductCostType === 'bond'
                      ? 'Canon / Liquidación (% puntual)'
                      : 'Spread / Canon bolsa (% puntual)'}
                  </label>
                  <div className="relative">
                    <input
                      id="portfolio-entry-fee-input"
                      data-testid="portfolio-entry-fee-input"
                      type="number"
                      step="any"
                      min="0"
                      value={newEntryFeePct}
                      onChange={(e) => {
                        setNewEntryFeePct(e.target.value);
                        setAddPositionError(null);
                      }}
                      className="w-full pr-8 pl-3 py-1.5 text-xs font-mono tabular-nums bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none">
                      %
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {addPositionError && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
              {addPositionError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-md cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="submit-add-position-btn"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md cursor-pointer"
            >
              Registrar compra en cartera
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
