import React, { useMemo, useState } from 'react';
import { Edit2, FileText, Plus, Receipt, Search, Trash2, X } from 'lucide-react';
import {
  Account,
  AccountType,
  ActiveTab,
  CurrencyCode,
  ExchangeRates,
  LedgerTransaction,
} from '../types';
import {
  CURRENCY_META,
  convertCurrency,
  formatDateTR,
  formatMoney,
  matchesTurkishQuery,
} from '../utils/currency';
import { getAccountBalance } from '../utils/ledger';

interface AccountsViewProps {
  accounts: Account[];
  transactions: LedgerTransaction[];
  rates: ExchangeRates;
  onAddNew: () => void;
  onEdit: (account: Account) => void;
  onDelete: (accountId: string) => void;
  onNavigate: (tab: ActiveTab, accountId: string) => void;
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  musteri: 'Müşteri',
  tedarikci: 'Tedarikçi',
  karma: 'Karma',
};

export const AccountsView: React.FC<AccountsViewProps> = ({
  accounts,
  transactions,
  rates,
  onAddNew,
  onEdit,
  onDelete,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | AccountType>('all');
  const [convertTo, setConvertTo] = useState<CurrencyCode>('TRY');

  const filtered = useMemo(() => {
    return accounts.filter((acc) => {
      if (typeFilter !== 'all' && acc.type !== typeFilter) return false;
      const accTxs = transactions.filter((t) => t.accountId === acc.id);
      if (dateFilter) {
        const matchesDate =
          acc.createdAt === dateFilter || accTxs.some((t) => t.date === dateFilter);
        if (!matchesDate) return false;
      }
      if (!search.trim()) return true;
      const trCreated = formatDateTR(acc.createdAt);
      const matchesSelf =
        matchesTurkishQuery(acc.name, search) ||
        matchesTurkishQuery(acc.code, search) ||
        matchesTurkishQuery(acc.note, search) ||
        matchesTurkishQuery(acc.address, search) ||
        matchesTurkishQuery(acc.phone, search) ||
        matchesTurkishQuery(acc.email, search) ||
        matchesTurkishQuery(acc.createdAt, search) ||
        matchesTurkishQuery(trCreated, search);
      if (matchesSelf) return true;
      return accTxs.some(
        (t) =>
          matchesTurkishQuery(t.description, search) ||
          matchesTurkishQuery(t.date, search) ||
          matchesTurkishQuery(formatDateTR(t.date), search)
      );
    });
  }, [accounts, transactions, search, dateFilter, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="İsim, tarih (gg.aa.yyyy) veya açıklama ara..."
              className="w-full h-9 pl-9 pr-8 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Aramayı temizle"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              title="Tarihe göre filtrele"
              className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:border-blue-600"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-900"
              >
                Temizle
              </button>
            )}
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/70">
            {(
              [
                ['all', 'Tümü'],
                ['musteri', 'Müşteriler'],
                ['tedarikci', 'Tedarikçiler'],
                ['karma', 'Karma'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  typeFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Çevrim:</span>
            <select
              value={convertTo}
              onChange={(e) => setConvertTo(e.target.value as CurrencyCode)}
              className="h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-600"
            >
              <option value="TRY">TL Karşılığı</option>
              <option value="USD">USD Karşılığı</option>
              <option value="EUR">EUR Karşılığı</option>
            </select>
          </div>
          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Yeni Cari Hesap
          </button>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Kod</th>
                <th className="py-3 px-3">Cari Ünvan</th>
                <th className="py-3 px-3">Tür</th>
                <th className="py-3 px-3">Cari Döviz</th>
                <th className="py-3 px-3 text-right">Cari Bakiye</th>
                <th className="py-3 px-3 text-right">
                  {CURRENCY_META[convertTo].shortLabel} Karşılığı
                </th>
                <th className="py-3 px-4 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Kriterlere uyan cari hesap bulunamadı.
                  </td>
                </tr>
              ) : (
                filtered.map((acc) => {
                  const nativeBal = getAccountBalance(acc, transactions);
                  const convertedBal = convertCurrency(
                    nativeBal,
                    acc.baseCurrency,
                    convertTo,
                    rates
                  );
                  const statusLabel =
                    nativeBal > 0.005
                      ? 'Borçlu'
                      : nativeBal < -0.005
                      ? 'Alacaklı'
                      : 'Kapalı';
                  const hasTx = transactions.some((t) => t.accountId === acc.id);

                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {acc.code}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900">{acc.name}</div>
                        {(acc.phone || acc.address) && (
                          <div className="text-xs text-slate-400 truncate max-w-[280px]">
                            {[acc.phone, acc.address].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {ACCOUNT_TYPE_LABELS[acc.type]}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                        {CURRENCY_META[acc.baseCurrency].shortLabel}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono font-medium tabular-nums ${
                            nativeBal > 0.005
                              ? 'text-emerald-700'
                              : nativeBal < -0.005
                              ? 'text-red-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {formatMoney(Math.abs(nativeBal), acc.baseCurrency)}
                        </div>
                        <div className="text-[11px] text-slate-400">{statusLabel}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatMoney(Math.abs(convertedBal), convertTo)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onNavigate('statement', acc.id)}
                            title="Ekstre & PDF"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <FileText className="w-3.5 h-3.5 text-blue-600" />
                            Ekstre
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate('receipts', acc.id)}
                            title="Tahsilat / Ödeme Makbuzu"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                            Makbuz
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(acc)}
                            aria-label="Cariyi düzenle"
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={hasTx}
                            onClick={() => onDelete(acc.id)}
                            title={
                              hasTx
                                ? 'Hareketi olan cari silinemez'
                                : 'Cari hesabı sil'
                            }
                            aria-label="Cariyi sil"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
