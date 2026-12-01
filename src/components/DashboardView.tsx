import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  FileText,
  Receipt,
} from 'lucide-react';
import {
  Account,
  ActiveTab,
  CurrencyCode,
  ExchangeRates,
  LedgerTransaction,
  OrderDocument,
  QuoteDocument,
} from '../types';
import {
  CURRENCY_META,
  PAYMENT_METHOD_LABELS,
  convertCurrency,
  formatDateTR,
  formatMoney,
  round2,
} from '../utils/currency';
import { TRANSACTION_TYPE_LABELS, getAccountBalance } from '../utils/ledger';

interface DashboardViewProps {
  accounts: Account[];
  transactions: LedgerTransaction[];
  orders: OrderDocument[];
  quotes: QuoteDocument[];
  rates: ExchangeRates;
  onNavigate: (tab: ActiveTab, preselectAccountId?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  accounts,
  transactions,
  orders,
  quotes,
  rates,
  onNavigate,
}) => {
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>('TRY');

  const summary = useMemo(() => {
    let totalReceivables = 0; // Alacaklarımız (+ bakiye)
    let totalPayables = 0; // Borçlarımız (- bakiye)

    for (const acc of accounts) {
      const bal = getAccountBalance(acc, transactions);
      const converted = convertCurrency(bal, acc.baseCurrency, displayCurrency, rates);
      if (converted > 0) totalReceivables += converted;
      else if (converted < 0) totalPayables += Math.abs(converted);
    }

    const totalSales = transactions
      .filter((t) => t.type === 'satis')
      .reduce((sum, t) => {
        const acc = accounts.find((a) => a.id === t.accountId);
        const cur = acc?.baseCurrency || t.currency;
        return sum + convertCurrency(t.amountInAccountCurrency, cur, displayCurrency, rates);
      }, 0);

    const totalPurchases = transactions
      .filter((t) => t.type === 'alis')
      .reduce((sum, t) => {
        const acc = accounts.find((a) => a.id === t.accountId);
        const cur = acc?.baseCurrency || t.currency;
        return sum + convertCurrency(t.amountInAccountCurrency, cur, displayCurrency, rates);
      }, 0);

    return {
      totalReceivables: round2(totalReceivables),
      totalPayables: round2(totalPayables),
      netPosition: round2(totalReceivables - totalPayables),
      totalSales: round2(totalSales),
      totalPurchases: round2(totalPurchases),
    };
  }, [accounts, transactions, displayCurrency, rates]);

  const upcomingInstruments = useMemo(() => {
    const items: Array<{
      id: string;
      dueDate: string;
      methodLabel: string;
      accountName: string;
      amount: number;
      currency: CurrencyCode;
      referenceNo?: string;
      txType: 'tahsilat' | 'odeme';
    }> = [];

    for (const tx of transactions) {
      if (!tx.paymentLines) continue;
      const accName = accounts.find((a) => a.id === tx.accountId)?.name || '-';
      for (const pl of tx.paymentLines) {
        if ((pl.method === 'cek' || pl.method === 'senet') && pl.dueDate) {
          items.push({
            id: pl.id,
            dueDate: pl.dueDate,
            methodLabel: PAYMENT_METHOD_LABELS[pl.method],
            accountName: accName,
            amount: pl.amount,
            currency: pl.currency,
            referenceNo: pl.referenceNo,
            txType: tx.type === 'odeme' ? 'odeme' : 'tahsilat',
          });
        }
      }
    }
    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 6);
  }, [transactions, accounts]);

  const recentTxs = useMemo(() => {
    return [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.docNo.localeCompare(a.docNo))
      .slice(0, 8);
  }, [transactions]);

  const openOrdersCount = orders.filter(
    (o) => o.status === 'bekliyor' || o.status === 'hazirlaniyor'
  ).length;
  const openQuotesCount = quotes.filter(
    (q) => q.status === 'taslak' || q.status === 'gonderildi'
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Display Currency Switcher & Quick Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>Konsolide Görünüm Para Birimi:</span>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/70">
            {(['TRY', 'USD', 'EUR'] as CurrencyCode[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setDisplayCurrency(cur)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  displayCurrency === cur
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {CURRENCY_META[cur].shortLabel} ({CURRENCY_META[cur].symbol})
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
            Satış / Alış Gir
          </button>
          <button
            type="button"
            onClick={() => onNavigate('receipts')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Receipt className="w-3.5 h-3.5 text-blue-600" />
            Tahsilat Makbuzu
          </button>
          <button
            type="button"
            onClick={() => onNavigate('statement')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-slate-600" />
            PDF Ekstre Al
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Toplam Alacağımız</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-emerald-700 tabular-nums">
            {formatMoney(summary.totalReceivables, displayCurrency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Müşteri bakiyeleri ({CURRENCY_META[displayCurrency].shortLabel} karşılığı)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Toplam Borcumuz</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-red-700 tabular-nums">
            {formatMoney(summary.totalPayables, displayCurrency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Tedarikçi bakiyeleri ({CURRENCY_META[displayCurrency].shortLabel} karşılığı)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Net Cari Durum</div>
          <div
            className={`mt-2 text-2xl font-mono font-semibold tabular-nums ${
              summary.netPosition >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            {formatMoney(summary.netPosition, displayCurrency, { showSign: true })}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Alacak ve borç net farkı
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Açık Sipariş & Teklif</div>
          <div className="mt-2 text-2xl font-mono font-semibold text-slate-900 tabular-nums">
            {openOrdersCount} / {openQuotesCount}
          </div>
          <div className="mt-1.5 flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-blue-600 hover:underline font-medium"
            >
              Siparişler ({orders.length})
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onNavigate('quotes')}
              className="text-blue-600 hover:underline font-medium"
            >
              Teklifler ({quotes.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Ledger Movements */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Son Cari Hareketler</h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Tümünü Gör
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Tarih</th>
                  <th className="py-2.5 px-3">Belge No</th>
                  <th className="py-2.5 px-3">Cari Ünvan</th>
                  <th className="py-2.5 px-3">İşlem</th>
                  <th className="py-2.5 px-4 text-right">Tutar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentTxs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                      Henüz cari hareket bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  recentTxs.map((tx) => {
                    const acc = accounts.find((a) => a.id === tx.accountId);
                    const isPositive = tx.type === 'satis' || tx.type === 'tahsilat';
                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                        onClick={() => onNavigate('statement', tx.accountId)}
                      >
                        <td className="py-2.5 px-4 text-xs font-mono text-slate-500 whitespace-nowrap">
                          {formatDateTR(tx.date)}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                          {tx.docNo}
                        </td>
                        <td className="py-2.5 px-3 text-slate-900 font-medium truncate max-w-[200px]">
                          {acc?.name || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            {isPositive ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 text-red-600" />
                            )}
                            {TRANSACTION_TYPE_LABELS[tx.type]}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {formatMoney(
                            tx.amountInAccountCurrency,
                            acc?.baseCurrency || tx.currency
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming Checks & Promissory Notes */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Çek & Senet Vadeleri</h2>
            <ClipboardList className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {upcomingInstruments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Kayıtlı vadeli çek veya senet bulunmuyor.
              </div>
            ) : (
              upcomingInstruments.map((inst) => (
                <div key={inst.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {inst.accountName}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                      <span>{inst.methodLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{formatDateTR(inst.dueDate)}</span>
                      {inst.referenceNo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{inst.referenceNo}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-mono font-medium tabular-nums ${
                        inst.txType === 'tahsilat' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {formatMoney(inst.amount, inst.currency)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {inst.txType === 'tahsilat' ? 'Alacak Çek/Senet' : 'Borç Çek/Senet'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
