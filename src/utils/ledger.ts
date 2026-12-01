import {
  Account,
  CurrencyCode,
  ExchangeRates,
  LedgerTransaction,
  TransactionType,
} from '../types';
import { convertCurrency, round2 } from './currency';

/**
 * Returns signed delta in the account's baseCurrency.
 * + means Debit (Cari Borçlanır / Alacağımız artar): Satış, Ödeme
 * - means Credit (Cari Alacaklanır / Alacağımız azalır): Alış, Tahsilat
 */
export function getSignedAccountDelta(tx: LedgerTransaction): number {
  const amt = tx.amountInAccountCurrency;
  if (tx.type === 'satis' || tx.type === 'odeme') {
    return amt;
  }
  return -amt;
}

export function getAccountBalance(
  account: Account,
  transactions: LedgerTransaction[]
): number {
  let bal = account.openingBalance;
  for (const tx of transactions) {
    if (tx.accountId === account.id) {
      bal += getSignedAccountDelta(tx);
    }
  }
  return round2(bal);
}

export interface StatementRow {
  id: string;
  date: string;
  docNo: string;
  type: TransactionType;
  typeLabel: string;
  description: string;
  originalAmountText: string;
  debit: number; // Borç (in viewCurrency)
  credit: number; // Alacak (in viewCurrency)
  runningBalance: number; // in viewCurrency
}

export interface StatementResult {
  account: Account;
  viewCurrency: CurrencyCode;
  startDate: string;
  endDate: string;
  openingBalance: number; // Devir bakiye before startDate (in viewCurrency)
  rows: StatementRow[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  satis: 'Satış',
  alis: 'Alış',
  tahsilat: 'Tahsilat',
  odeme: 'Ödeme',
};

export function buildAccountStatement(
  account: Account,
  transactions: LedgerTransaction[],
  startDate: string,
  endDate: string,
  viewCurrency: CurrencyCode,
  rates: ExchangeRates
): StatementResult {
  const accountTxs = transactions
    .filter((t) => t.accountId === account.id)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.docNo.localeCompare(b.docNo);
    });

  const toView = (amtInAccountCurrency: number) =>
    convertCurrency(amtInAccountCurrency, account.baseCurrency, viewCurrency, rates);

  let devirInAccount = account.openingBalance;
  const inRange: LedgerTransaction[] = [];

  for (const tx of accountTxs) {
    if (startDate && tx.date < startDate) {
      devirInAccount += getSignedAccountDelta(tx);
    } else if ((!startDate || tx.date >= startDate) && (!endDate || tx.date <= endDate)) {
      inRange.push(tx);
    }
  }

  const openingBalance = toView(devirInAccount);
  let running = openingBalance;
  let totalDebit = 0;
  let totalCredit = 0;

  const rows: StatementRow[] = inRange.map((tx) => {
    const deltaAcc = getSignedAccountDelta(tx);
    const convertedAbs = toView(Math.abs(deltaAcc));
    const debit = deltaAcc > 0 ? convertedAbs : 0;
    const credit = deltaAcc < 0 ? convertedAbs : 0;

    running = round2(running + debit - credit);
    totalDebit = round2(totalDebit + debit);
    totalCredit = round2(totalCredit + credit);

    let origText = `${tx.totalAmount.toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${tx.currency}`;

    if (tx.paymentLines && tx.paymentLines.length > 1) {
      origText = `${tx.paymentLines.length} Kalem Çapraz`;
    } else if (tx.paymentLines && tx.paymentLines.length === 1) {
      const p = tx.paymentLines[0];
      origText = `${p.amount.toLocaleString('tr-TR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} ${p.currency}`;
    }

    return {
      id: tx.id,
      date: tx.date,
      docNo: tx.docNo,
      type: tx.type,
      typeLabel: TRANSACTION_TYPE_LABELS[tx.type],
      description: tx.description || '-',
      originalAmountText: origText,
      debit,
      credit,
      runningBalance: running,
    };
  });

  return {
    account,
    viewCurrency,
    startDate,
    endDate,
    openingBalance,
    rows,
    totalDebit,
    totalCredit,
    closingBalance: running,
  };
}

export function generateNextDocNo(prefix: string, existingDocNos: string[]): string {
  const year = new Date().getFullYear();
  const base = `${prefix}-${year}-`;
  let maxNum = 0;
  for (const no of existingDocNos) {
    if (no.startsWith(base)) {
      const tail = parseInt(no.slice(base.length), 10);
      if (!Number.isNaN(tail) && tail > maxNum) {
        maxNum = tail;
      }
    }
  }
  return `${base}${String(maxNum + 1).padStart(3, '0')}`;
}
