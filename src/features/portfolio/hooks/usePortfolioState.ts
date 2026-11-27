import { useCallback, useEffect, useMemo, useState } from 'react';
import { GLOBAL_ASSET_CATALOG } from '../../../data/globalAssetsCatalog';
import { readJsonStorage, writeJsonStorage } from '../../../shared/utils/storage';
import {
  createDefaultPortfolioProfiles,
  DEFAULT_MASTER_PIN,
  type PortfolioProfile,
} from '../../../utils/portfolioEngine';

const STORAGE_PORTFOLIOS = 'meridian_portfolios_v1';
const STORAGE_PORTFOLIO_MASTER_PIN = 'meridian_portfolio_master_pin_v1';
const STORAGE_PORTFOLIO_MASTER_PIN_UPDATED_AT = 'meridian_portfolio_master_pin_updated_at_v1';
const STORAGE_PORTFOLIO_SELECTED_ID = 'meridian_portfolio_selected_profile_v1';

export function usePortfolioState() {
  const [portfolioProfiles, setPortfolioProfiles] = useState<PortfolioProfile[]>(() => {
    const stored = readJsonStorage<PortfolioProfile[] | null>(STORAGE_PORTFOLIOS, null);
    if (Array.isArray(stored)) return stored;
    return createDefaultPortfolioProfiles(GLOBAL_ASSET_CATALOG);
  });

  const [portfolioMasterPin, setPortfolioMasterPinState] = useState<string>(() =>
    readJsonStorage(STORAGE_PORTFOLIO_MASTER_PIN, DEFAULT_MASTER_PIN)
  );

  const [masterPinUpdatedAt, setMasterPinUpdatedAt] = useState<string>(() =>
    readJsonStorage<string>(STORAGE_PORTFOLIO_MASTER_PIN_UPDATED_AT, '')
  );

  const [selectedProfileId, setSelectedProfileId] = useState<string>(() =>
    readJsonStorage<string>(STORAGE_PORTFOLIO_SELECTED_ID, '')
  );

  useEffect(() => {
    writeJsonStorage(STORAGE_PORTFOLIOS, portfolioProfiles);
  }, [portfolioProfiles]);

  useEffect(() => {
    writeJsonStorage(STORAGE_PORTFOLIO_MASTER_PIN, portfolioMasterPin);
  }, [portfolioMasterPin]);

  useEffect(() => {
    if (masterPinUpdatedAt) {
      writeJsonStorage(STORAGE_PORTFOLIO_MASTER_PIN_UPDATED_AT, masterPinUpdatedAt);
    }
  }, [masterPinUpdatedAt]);

  useEffect(() => {
    if (selectedProfileId) {
      writeJsonStorage(STORAGE_PORTFOLIO_SELECTED_ID, selectedProfileId);
    }
  }, [selectedProfileId]);

  const setPortfolioMasterPin = useCallback((newPin: string) => {
    setPortfolioMasterPinState(newPin);
    setMasterPinUpdatedAt(new Date().toISOString());
  }, []);

  const applySyncedMasterPin = useCallback((pin: string, updatedAt: string) => {
    setPortfolioMasterPinState(pin);
    setMasterPinUpdatedAt(updatedAt);
  }, []);

  const portfolioTickers = useMemo(
    () => portfolioProfiles.flatMap((p) => p.positions.map((pos) => pos.ticker)),
    [portfolioProfiles]
  );

  return {
    portfolioProfiles,
    setPortfolioProfiles,
    portfolioMasterPin,
    masterPinUpdatedAt,
    setPortfolioMasterPin,
    applySyncedMasterPin,
    selectedProfileId,
    setSelectedProfileId,
    portfolioTickers,
  };
}
