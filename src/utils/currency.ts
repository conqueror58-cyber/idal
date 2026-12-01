import { CurrencyCode, ExchangeRates, PaymentMethod } from '../types';

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; label: string; shortLabel: string }
> = {
  TRY: { symbol: '₺', label: 'Türk Lirası', shortLabel: 'TL' },
  USD: { symbol: '$', label: 'Amerikan Doları', shortLabel: 'USD' },
  EUR: { symbol: '€', label: 'Euro', shortLabel: 'EUR' },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  nakit: 'Nakit',
  kredi_karti: 'Kredi Kartı',
  havale: 'Havale / EFT',
  cek: 'Çek',
  senet: 'Senet',
};

/**
 * Converts an amount from one currency to another using TRY as base pivot.
 * Example: 100 USD -> EUR = (100 * rates.USD) / rates.EUR
 */
export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: ExchangeRates
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return round2(amount);
  const inTry = amount * (from === 'TRY' ? 1 : rates[from]);
  const targetRate = to === 'TRY' ? 1 : rates[to];
  if (targetRate <= 0) return 0;
  return round2(inTry / targetRate);
}

/**
 * Returns the exchange rate factor such that:
 * 1 unit of `from` = factor units of `to`
 */
export function getCrossRate(
  from: CurrencyCode,
  to: CurrencyCode,
  rates: ExchangeRates
): number {
  if (from === to) return 1;
  const fromInTry = from === 'TRY' ? 1 : rates[from];
  const toInTry = to === 'TRY' ? 1 : rates[to];
  if (toInTry <= 0) return 1;
  return Number((fromInTry / toInTry).toFixed(4));
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { showSign?: boolean; abs?: boolean }
): string {
  const num = options?.abs ? Math.abs(amount) : amount;
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);

  const symbol = CURRENCY_META[currency].symbol;
  if (options?.showSign && amount > 0) {
    return `+${formatted} ${symbol}`;
  }
  return `${formatted} ${symbol}`;
}

export function formatDateTR(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

/**
 * Turkish-aware case-insensitive substring matcher for type-ahead filtering.
 */
export function matchesTurkishQuery(target: string, query: string): boolean {
  const q = query.trim().toLocaleLowerCase('tr-TR');
  if (!q) return true;
  return target.toLocaleLowerCase('tr-TR').includes(q);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(baseIso: string, days: number): string {
  const d = new Date(baseIso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
