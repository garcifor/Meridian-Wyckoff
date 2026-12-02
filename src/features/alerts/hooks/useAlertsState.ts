import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_ALERTS } from '../../../data/globalAssetsCatalog';
import { readJsonStorage, writeJsonStorage } from '../../../shared/utils/storage';
import type { AssetProfile, PriceAlert } from '../../../types/market';
import { evaluateAllAlerts, type AssetEvaluationContext } from '../../../utils/alertsEngine';
import { calculateSMA, computeTechnicalSummary } from '../../../utils/technicalAnalysis';

const STORAGE_ALERTS = 'meridian_alerts_v1';
const STORAGE_ALERTS_UPDATED_AT = 'meridian_alerts_updated_at_v1';

interface UseAlertsStateParams {
  allAssets: AssetProfile[];
  selectedAsset: AssetProfile;
}

function buildAssetEvaluationContext(asset: AssetProfile): AssetEvaluationContext {
  const closes = asset.history.map((b) => b.close);
  const sma20Arr = calculateSMA(closes, 20);
  const sma50Arr = calculateSMA(closes, 50);
  const summary = computeTechnicalSummary(asset.history);
  const n = closes.length;
  return {
    ticker: asset.ticker,
    isin: asset.isin,
    name: asset.name,
    price: asset.price,
    changePercent: asset.changePercent,
    rsi14: summary.rsi14,
    sma20: sma20Arr[n - 1] ?? null,
    sma50: sma50Arr[n - 1] ?? null,
    prevSma20: n >= 2 ? sma20Arr[n - 2] ?? null : null,
    prevSma50: n >= 2 ? sma50Arr[n - 2] ?? null : null,
    peRatio: asset.fundamentals.peRatio,
  };
}

export function useAlertsState({ allAssets, selectedAsset }: UseAlertsStateParams) {
  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    readJsonStorage(STORAGE_ALERTS, DEFAULT_ALERTS)
  );
  const [alertsUpdatedAt, setAlertsUpdatedAt] = useState<string>(() =>
    readJsonStorage<string>(STORAGE_ALERTS_UPDATED_AT, '')
  );
  const [triggeredBanner, setTriggeredBanner] = useState<PriceAlert[]>([]);
  const [alertModalTicker, setAlertModalTicker] = useState<string | null>(null);

  useEffect(() => {
    writeJsonStorage(STORAGE_ALERTS, alerts);
  }, [alerts]);

  useEffect(() => {
    if (alertsUpdatedAt) {
      writeJsonStorage(STORAGE_ALERTS_UPDATED_AT, alertsUpdatedAt);
    }
  }, [alertsUpdatedAt]);

  const updateAlertsUserMutation = useCallback(
    (updater: React.SetStateAction<PriceAlert[]>) => {
      setAlerts(updater);
      setAlertsUpdatedAt(new Date().toISOString());
    },
    []
  );

  const replaceAlertsFromSync = useCallback((items: PriceAlert[], updatedAt: string) => {
    setAlerts(items);
    setAlertsUpdatedAt(updatedAt);
  }, []);

  const activeAlertTickersKey = useMemo(() => {
    const tickers = Array.from(
      new Set(
        alerts
          .filter((a) => a.status === 'active')
          .map((a) => a.assetTicker.trim().toUpperCase())
          .filter(Boolean)
      )
    ).sort();
    return tickers.join(',');
  }, [alerts]);

  // Only compute heavy technical indicator contexts for assets that actually have active alerts
  const evalContexts = useMemo<Record<string, AssetEvaluationContext>>(() => {
    if (!activeAlertTickersKey) return {};
    const needed = new Set(activeAlertTickersKey.split(','));
    const map: Record<string, AssetEvaluationContext> = {};
    for (const asset of allAssets) {
      if (!needed.has(asset.ticker.toUpperCase())) continue;
      map[asset.ticker] = buildAssetEvaluationContext(asset);
    }
    return map;
  }, [allAssets, activeAlertTickersKey]);

  const runAlertEvaluation = useCallback(
    (currentAlerts: PriceAlert[], contexts: Record<string, AssetEvaluationContext>) => {
      const { updatedAlerts, newlyTriggered } = evaluateAllAlerts(
        currentAlerts,
        contexts,
        new Date().toISOString()
      );
      if (newlyTriggered.length > 0) {
        setAlerts(updatedAlerts);
        setTriggeredBanner((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...newlyTriggered.filter((n) => !existingIds.has(n.id)), ...prev].slice(0, 4);
        });
      }
      return updatedAlerts;
    },
    []
  );

  // Evaluate alerts whenever quote context shifts
  useEffect(() => {
    runAlertEvaluation(alerts, evalContexts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evalContexts]);

  const createAlert = useCallback(
    (draft: Omit<PriceAlert, 'id' | 'createdAt' | 'status'>) => {
      const newAlert: PriceAlert = {
        ...draft,
        id: `al-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      const nextList = [newAlert, ...alerts];
      const contextsForNew: Record<string, AssetEvaluationContext> = { ...evalContexts };
      if (!contextsForNew[newAlert.assetTicker]) {
        const targetAsset = allAssets.find(
          (a) => a.ticker.toUpperCase() === newAlert.assetTicker.toUpperCase()
        );
        if (targetAsset) {
          contextsForNew[targetAsset.ticker] = buildAssetEvaluationContext(targetAsset);
        }
      }
      const { updatedAlerts, newlyTriggered } = evaluateAllAlerts(
        nextList,
        contextsForNew,
        new Date().toISOString()
      );
      updateAlertsUserMutation(updatedAlerts);
      if (newlyTriggered.length > 0) {
        setTriggeredBanner((prev) => [...newlyTriggered, ...prev].slice(0, 4));
      }
    },
    [alerts, allAssets, evalContexts, updateAlertsUserMutation]
  );

  const toggleAlertPause = useCallback((id: string) => {
    updateAlertsUserMutation((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        return { ...a, status: a.status === 'active' ? 'paused' : 'active' };
      })
    );
  }, [updateAlertsUserMutation]);

  const reactivateAlert = useCallback((id: string) => {
    updateAlertsUserMutation((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status: 'active',
              triggeredAt: undefined,
              triggeredMessage: undefined,
            }
          : a
      )
    );
  }, [updateAlertsUserMutation]);

  const deleteAlert = useCallback((id: string) => {
    updateAlertsUserMutation((prev) => prev.filter((a) => a.id !== id));
    setTriggeredBanner((prev) => prev.filter((a) => a.id !== id));
  }, [updateAlertsUserMutation]);

  const dismissBanner = useCallback(() => setTriggeredBanner([]), []);

  const selectedAssetAlerts = useMemo(
    () =>
      alerts.filter(
        (a) => a.assetTicker.toUpperCase() === selectedAsset.ticker.toUpperCase()
      ),
    [alerts, selectedAsset.ticker]
  );

  const triggeredAlertsCount = useMemo(
    () => alerts.filter((a) => a.status === 'triggered').length,
    [alerts]
  );

  const alertTargetAsset = useMemo(
    () =>
      alertModalTicker
        ? allAssets.find((a) => a.ticker.toUpperCase() === alertModalTicker.toUpperCase()) ||
          selectedAsset
        : null,
    [alertModalTicker, allAssets, selectedAsset]
  );

  return {
    alerts,
    alertsUpdatedAt,
    replaceAlertsFromSync,
    triggeredBanner,
    alertModalTicker,
    setAlertModalTicker,
    selectedAssetAlerts,
    triggeredAlertsCount,
    alertTargetAsset,
    createAlert,
    toggleAlertPause,
    reactivateAlert,
    deleteAlert,
    dismissBanner,
  };
}
