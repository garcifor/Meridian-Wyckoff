import type { AssetProfile } from '../src/types/market';

export function inferBondIssuerGeo(label: string, isin?: string): {
  country: string;
  region: AssetProfile['region'];
  sector: string;
  currency: string;
} {
  const upperIsin = (isin || '').toUpperCase();
  const l = label.toLowerCase();
  const isSovereign =
    /\b(spanien|spain|españa|espana|bund|bundesanleihe|deutschland|frankreich|france|oat|italien|italy|btp|treasury|u\.s\.|gilt|united kingdom|uk\b|rep[úu]blica|kingdom of|reino de|obligaciones|bonos del estado|letras)\b/i.test(
      label
    );

  if (
    l.includes('spanien') ||
    l.includes('españa') ||
    l.includes('spain') ||
    upperIsin.startsWith('ES')
  ) {
    return {
      country: 'España',
      region: 'Europa',
      sector: isSovereign ? 'Bono Soberano España' : 'Bono Corporativo España',
      currency: 'EUR',
    };
  }
  if (
    l.includes('bund') ||
    l.includes('deutschland') ||
    l.includes('siemens') ||
    l.includes('volkswagen') ||
    l.includes('mercedes') ||
    l.includes('bmw') ||
    upperIsin.startsWith('DE')
  ) {
    return {
      country: 'Alemania',
      region: 'Europa',
      sector: isSovereign ? 'Bono Soberano Alemania' : 'Bono Corporativo Alemania',
      currency: 'EUR',
    };
  }
  if (
    l.includes('frankreich') ||
    l.includes('france') ||
    l.includes('lvmh') ||
    l.includes('totalenergies') ||
    upperIsin.startsWith('FR')
  ) {
    return {
      country: 'Francia',
      region: 'Europa',
      sector: isSovereign ? 'Bono Soberano Francia' : 'Bono Corporativo Francia',
      currency: 'EUR',
    };
  }
  if (
    l.includes('italien') ||
    l.includes('italy') ||
    l.includes('btp') ||
    upperIsin.startsWith('IT')
  ) {
    return {
      country: 'Italia',
      region: 'Europa',
      sector: isSovereign ? 'Bono Soberano Italia' : 'Bono Corporativo Italia',
      currency: 'EUR',
    };
  }
  if (l.includes('gilt') || l.includes('united kingdom') || upperIsin.startsWith('GB')) {
    return {
      country: 'Reino Unido',
      region: 'Europa',
      sector: isSovereign ? 'Bono Soberano Reino Unido' : 'Bono Corporativo UK',
      currency: 'GBP',
    };
  }
  if (
    l.includes('treasury') ||
    l.includes('apple') ||
    l.includes('microsoft') ||
    l.includes('amazon') ||
    upperIsin.startsWith('US')
  ) {
    return {
      country: 'Estados Unidos',
      region: 'Norteamérica',
      sector: isSovereign ? 'Bono Soberano EE. UU.' : 'Bono Corporativo EE. UU.',
      currency: 'USD',
    };
  }
  return {
    country: 'Europa / Global',
    region: 'Europa',
    sector: isSovereign ? 'Bono Soberano' : 'Bono Corporativo',
    currency: 'EUR',
  };
}

export function inferGlobalMarketMetadata(
  symbol: string,
  quoteType?: string,
  exchDisp?: string
): {
  assetClass: AssetProfile['assetClass'];
  country: string;
  region: AssetProfile['region'];
  currency: string;
} {
  const upper = symbol.toUpperCase();
  const qt = (quoteType || '').toUpperCase();
  let assetClass: AssetProfile['assetClass'] = 'Acción';
  if (
    qt === 'BOND' ||
    ['^TNX', '^TYX', '^FVX', '^IRX', 'ZN=F', 'ZB=F', 'ZF=F'].includes(upper)
  ) {
    assetClass = 'Bono';
  } else if (qt === 'MUTUALFUND') {
    assetClass = 'Fondo de Inversión';
  } else if (qt === 'INDEX' || upper.startsWith('^')) assetClass = 'Índice';
  else if (qt === 'ETF') assetClass = 'ETF';
  else if (qt === 'CURRENCY' || upper.endsWith('=X')) assetClass = 'Divisa';
  else if (qt === 'FUTURE' || upper.endsWith('=F')) assetClass = 'Materia Prima';
  else if (qt === 'CRYPTOCURRENCY' || upper.includes('-USD') || upper.includes('-EUR')) {
    assetClass = 'Cripto';
  }

  if (upper.endsWith('.MC')) return { assetClass, country: 'España', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.DE') || upper.endsWith('.F')) return { assetClass, country: 'Alemania', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.PA')) return { assetClass, country: 'Francia', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.AS')) return { assetClass, country: 'Países Bajos', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.MI')) return { assetClass, country: 'Italia', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.L')) return { assetClass, country: 'Reino Unido', region: 'Europa', currency: 'GBP' };
  if (upper.endsWith('.SW')) return { assetClass, country: 'Suiza', region: 'Europa', currency: 'CHF' };
  if (upper.endsWith('.CO')) return { assetClass, country: 'Dinamarca', region: 'Europa', currency: 'DKK' };
  if (upper.endsWith('.ST')) return { assetClass, country: 'Suecia', region: 'Europa', currency: 'SEK' };
  if (upper.endsWith('.OL')) return { assetClass, country: 'Noruega', region: 'Europa', currency: 'NOK' };
  if (upper.endsWith('.T')) return { assetClass, country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY' };
  if (upper.endsWith('.HK')) return { assetClass, country: 'Hong Kong', region: 'Asia-Pacífico', currency: 'HKD' };
  if (upper.endsWith('.SS') || upper.endsWith('.SZ')) return { assetClass, country: 'China', region: 'Asia-Pacífico', currency: 'CNY' };
  if (upper.endsWith('.KS')) return { assetClass, country: 'Corea del Sur', region: 'Asia-Pacífico', currency: 'KRW' };
  if (upper.endsWith('.AX')) return { assetClass, country: 'Australia', region: 'Asia-Pacífico', currency: 'AUD' };
  if (upper.endsWith('.SA')) return { assetClass, country: 'Brasil', region: 'Latinoamérica', currency: 'BRL' };
  if (upper.endsWith('.MX')) return { assetClass, country: 'México', region: 'Latinoamérica', currency: 'MXN' };
  if (upper.endsWith('.TO')) return { assetClass, country: 'Canadá', region: 'Norteamérica', currency: 'CAD' };
  if (upper.endsWith('.NS') || upper.endsWith('.BO')) return { assetClass, country: 'India', region: 'Asia-Pacífico', currency: 'INR' };

  const ex = (exchDisp || '').toLowerCase();
  if (ex.includes('london') || ex.includes('uk')) return { assetClass, country: 'Reino Unido', region: 'Europa', currency: 'GBP' };
  if (ex.includes('tokyo') || ex.includes('osaka')) return { assetClass, country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY' };
  if (ex.includes('madrid')) return { assetClass, country: 'España', region: 'Europa', currency: 'EUR' };
  if (ex.includes('xetra') || ex.includes('frankfurt')) return { assetClass, country: 'Alemania', region: 'Europa', currency: 'EUR' };
  if (ex.includes('paris') || ex.includes('euronext')) return { assetClass, country: 'Europa', region: 'Europa', currency: 'EUR' };

  if (assetClass === 'Cripto' || assetClass === 'Divisa' || assetClass === 'Materia Prima') {
    return { assetClass, country: 'Global', region: 'Global', currency: 'USD' };
  }
  return { assetClass, country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD' };
}
