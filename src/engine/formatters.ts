import type { CurrencyCode, FXRateEntry } from '../types/finance.ts';

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AED: 'د.إ',
  CNY: '¥',
};

export function getInrPerUnit(
  currency: CurrencyCode,
  fxRates: FXRateEntry[]
): number {
  if (currency === 'INR') return 1;
  const entry = fxRates.find((r) => r.code === currency);
  return entry ? entry.inrPerUnit : 1;
}

export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  fxRates: FXRateEntry[]
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const inInr = amount * getInrPerUnit(from, fxRates);
  const targetRate = getInrPerUnit(to, fxRates);
  return targetRate > 0 ? inInr / targetRate : 0;
}

/**
 * Formats a corporate figure stored in INR Crores into the chosen display currency.
 * INR displays in Cr (Crores). Foreign currencies convert to Millions (M) or Billions (B).
 */
export function formatCorporateAmount(
  amountInrCr: number,
  displayCurrency: CurrencyCode,
  fxRates: FXRateEntry[],
  compact = true
): string {
  if (!Number.isFinite(amountInrCr)) return '—';
  const sym = CURRENCY_SYMBOLS[displayCurrency];
  const sign = amountInrCr < 0 ? '-' : '';
  const absCr = Math.abs(amountInrCr);

  if (displayCurrency === 'INR') {
    if (compact && absCr >= 100000) {
      return `${sign}${sym}${(absCr / 100000).toFixed(2)}L Cr`;
    }
    return `${sign}${sym}${absCr.toLocaleString('en-IN', {
      maximumFractionDigits: absCr >= 1000 ? 0 : 1,
    })} Cr`;
  }

  // 1 INR Crore = 10,000,000 INR
  const absoluteInr = absCr * 10_000_000;
  const converted = absoluteInr / getInrPerUnit(displayCurrency, fxRates);

  if (converted >= 1_000_000_000) {
    return `${sign}${sym}${(converted / 1_000_000_000).toFixed(2)}B`;
  }
  if (converted >= 1_000_000) {
    return `${sign}${sym}${(converted / 1_000_000).toFixed(1)}M`;
  }
  return `${sign}${sym}${converted.toLocaleString('en-US', {
    maximumFractionDigits: 0,
  })}`;
}

export function formatUnitMoney(
  amount: number,
  currency: CurrencyCode = 'INR',
  decimals = 2
): string {
  if (!Number.isFinite(amount)) return '—';
  const sym = CURRENCY_SYMBOLS[currency];
  const sign = amount < 0 ? '-' : '';
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return `${sign}${sym}${Math.abs(amount).toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatPercent(value: number, decimals = 1, showPlus = false): string {
  if (!Number.isFinite(value)) return '—';
  const prefix = showPlus && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(decimals)}%`;
}

export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatSharePrice(
  priceInr: number,
  displayCurrency: CurrencyCode,
  fxRates: FXRateEntry[]
): string {
  if (!Number.isFinite(priceInr)) return '—';
  const converted = convertCurrency(priceInr, 'INR', displayCurrency, fxRates);
  return formatUnitMoney(converted, displayCurrency, displayCurrency === 'JPY' ? 0 : 2);
}
