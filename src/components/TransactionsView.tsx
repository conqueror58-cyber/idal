import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Account,
  CatalogProduct,
  CurrencyCode,
  DocumentLineItem,
  ExchangeRates,
  LedgerTransaction,
  TransactionType,
} from '../types';
import {
  CURRENCY_META,
  formatDateTR,
  formatMoney,
  getCrossRate,
  matchesTurkishQuery,
  round2,
  todayISO,
} from '../utils/currency';
import { TRANSACTION_TYPE_LABELS, generateNextDocNo } from '../utils/ledger';
import { AccountCombobox } from './AccountCombobox';
import { LineItemsEditor, createEmptyLineItem, recalculateLine } from './LineItemsEditor';

interface TransactionsViewProps {
  accounts: Account[];
  transactions: LedgerTransaction[];
  products: CatalogProduct[];
  rates: ExchangeRates;
  onSaveTransaction: (tx: LedgerTransaction, newItems?: DocumentLineItem[]) => void;
  onDeleteTransaction: (txId: string) => void;
  onQuickCreateAccount: (name: string) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  accounts,
  transactions,
  products,
  rates,
  onSaveTransaction,
  onDeleteTransaction,
  onQuickCreateAccount,
}) => {
  const [filterType, setFilterType] = useState<'all' | 'satis' | 'alis'>('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [txType, setTxType] = useState<'satis' | 'alis'>('satis');
  const [entryMode, setEntryMode] = useState<'itemized' | 'quick'>('itemized');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [docNo, setDocNo] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [customRate, setCustomRate] = useState('1');
  const [quickAmount, setQuickAmount] = useState('');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<DocumentLineItem[]>([createEmptyLineItem('TRY')]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  const openNewForm = (type: 'satis' | 'alis') => {
    setTxType(type);
    setAccountId('');
    setDate(todayISO());
    setDocNo(
      generateNextDocNo(
        type === 'satis' ? 'SAT' : 'ALS',
        transactions.map((t) => t.docNo)
      )
    );
    setCurrency('TRY');
    setCustomRate('1');
    setQuickAmount('');
    setDescription('');
    setItems([createEmptyLineItem('TRY')]);
    setShowForm(true);
  };

  const handleAccountChange = (newAccId: string) => {
    setAccountId(newAccId);
    const acc = accounts.find((a) => a.id === newAccId);
    if (acc) {
      const rate = getCrossRate(currency, acc.baseCurrency, rates);
      setCustomRate(String(rate));
    }
  };

  const handleCurrencyChange = (newCur: CurrencyCode) => {
    setCurrency(newCur);
    setItems((prev) => prev.map((it) => recalculateLine(it, newCur, rates)));
    if (selectedAccount) {
      setCustomRate(String(getCrossRate(newCur, selectedAccount.baseCurrency, rates)));
    }
  };

  const computedTotal = useMemo(() => {
    if (entryMode === 'quick') return round2(parseFloat(quickAmount) || 0);
    return round2(items.reduce((s, it) => s + it.lineTotalInDocCurrency, 0));
  }, [entryMode, quickAmount, items]);

  const parsedRate = parseFloat(customRate) || 1;
  const convertedAccountAmount = round2(computedTotal * parsedRate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !selectedAccount) return;
    if (computedTotal <= 0) return;

    const validItems =
      entryMode === 'itemized'
        ? items.filter((it) => it.productName.trim() !== '' && it.quantity > 0)
        : undefined;

    if (entryMode === 'itemized' && (!validItems || validItems.length === 0)) return;

    const autoDesc =
      description.trim() ||
      (validItems
        ? validItems.map((v) => `${v.productName} (${v.quantity} ${v.unit})`).join(', ')
        : txType === 'satis'
        ? 'Mal / Hizmet Satışı'
        : 'Mal / Hizmet Alışı');

    const newTx: LedgerTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docNo:
        docNo.trim() ||
        generateNextDocNo(
          txType === 'satis' ? 'SAT' : 'ALS',
          transactions.map((t) => t.docNo)
        ),
      type: txType,
      date,
      accountId,
      currency,
      totalAmount: computedTotal,
      exchangeRateToAccount:
        currency === selectedAccount.baseCurrency ? 1 : parsedRate,
      amountInAccountCurrency:
        currency === selectedAccount.baseCurrency
          ? computedTotal
          : convertedAccountAmount,
      items: validItems,
      description: autoDesc,
      createdAt: todayISO(),
    };

    onSaveTransaction(newTx, validItems);
    setShowForm(false);
  };

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (tx.type !== 'satis' && tx.type !== 'alis') return false;
        if (filterType !== 'all' && tx.type !== filterType) return false;
        if (dateFrom && tx.date < dateFrom) return false;
        if (dateTo && tx.date > dateTo) return false;
        if (!search.trim()) return true;
        const acc = accounts.find((a) => a.id === tx.accountId);
        return (
          matchesTurkishQuery(acc?.name || '', search) ||
          matchesTurkishQuery(acc?.code || '', search) ||
          matchesTurkishQuery(tx.date, search) ||
          matchesTurkishQuery(formatDateTR(tx.date), search) ||
          matchesTurkishQuery(tx.description, search) ||
          matchesTurkishQuery(tx.docNo, search) ||
          Boolean(tx.items?.some((it) => matchesTurkishQuery(it.productName, search)))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.docNo.localeCompare(a.docNo));
  }, [transactions, accounts, filterType, search, dateFrom, dateTo]);

  return (
    <div className="space-y-5">
      {/* Action & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="İsim, tarih (gg.aa.yyyy), açıklama veya ürün ara..."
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
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Başlangıç tarihi"
              className="h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:border-blue-600"
            />
            <span className="text-xs text-slate-400">-</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Bitiş tarihi"
              className="h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:border-blue-600"
            />
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="px-2 py-1 text-xs text-slate-500 hover:text-slate-900"
              >
                Temizle
              </button>
            )}
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/70">
            {(
              [
                ['all', 'Tüm Satış & Alış'],
                ['satis', 'Satışlar'],
                ['alis', 'Alışlar'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterType(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterType === k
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
          <button
            type="button"
            onClick={() => openNewForm('alis')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-red-600" />
            Yeni Alış Kaydı
          </button>
          <button
            type="button"
            onClick={() => openNewForm('satis')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Yeni Satış Kaydı
          </button>
        </div>
      </div>

      {/* Creation Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {txType === 'satis' ? 'Yeni Satış İşlemi' : 'Yeni Alış İşlemi'}
              </h2>
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setEntryMode('itemized')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    entryMode === 'itemized'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Kalemli Fiş
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('quick')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    entryMode === 'quick'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Hızlı Tutar
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <AccountCombobox
                accounts={accounts}
                transactions={transactions}
                value={accountId}
                onChange={handleAccountChange}
                onQuickCreate={onQuickCreateAccount}
                label="Cari Ünvan"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tarih
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Belge / Fiş No
              </label>
              <input
                type="text"
                value={docNo}
                onChange={(e) => setDocNo(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                İşlem Dövizi
              </label>
              <select
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium focus:outline-none focus:border-blue-600"
              >
                <option value="TRY">TL (₺)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>

          {entryMode === 'itemized' ? (
            <LineItemsEditor
              items={items}
              onChange={setItems}
              docCurrency={currency}
              rates={rates}
              products={products}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Toplam Tutar ({CURRENCY_META[currency].shortLabel})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono text-right focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Açıklama
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Örn: Elden satış teslimatı, peşin/vadeli not..."
                  className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          )}

          {entryMode === 'itemized' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                İşlem Açıklaması / Not
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Opsiyonel açıklama (boş bırakılırsa ürün kalemlerinden otomatik oluşturulur)"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          {/* Cross-currency conversion banner when tx currency != account baseCurrency */}
          {selectedAccount && currency !== selectedAccount.baseCurrency && (
            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-blue-50/70 border border-blue-200 rounded-lg">
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Otomatik Kur Çevrimi:</span>{' '}
                Bu cari hesap <span className="font-mono font-medium">{CURRENCY_META[selectedAccount.baseCurrency].shortLabel}</span> bazlıdır.
                1 {CURRENCY_META[currency].shortLabel} =
                <input
                  type="number"
                  step="any"
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  className="mx-1.5 w-24 h-7 px-2 bg-white border border-blue-300 rounded text-xs font-mono text-right focus:outline-none"
                />
                {CURRENCY_META[selectedAccount.baseCurrency].shortLabel}
              </div>
              <div className="text-xs font-medium text-slate-900">
                Cariye İşlenecek Tutar:{' '}
                <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                  {formatMoney(convertedAccountAmount, selectedAccount.baseCurrency)}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={!accountId || computedTotal <= 0}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40"
            >
              {txType === 'satis' ? 'Satışı Kaydet' : 'Alışı Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Tarih</th>
                <th className="py-3 px-3">Belge No</th>
                <th className="py-3 px-3">Tür</th>
                <th className="py-3 px-3">Cari Ünvan</th>
                <th className="py-3 px-3">Açıklama / Kalemler</th>
                <th className="py-3 px-3 text-right">İşlem Tutarı</th>
                <th className="py-3 px-3 text-right">Cari Karşılığı</th>
                <th className="py-3 px-4 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    Kayıtlı satış veya alış işlemi bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const acc = accounts.find((a) => a.id === tx.accountId);
                  const accCur = acc?.baseCurrency || tx.currency;
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {formatDateTR(tx.date)}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono text-slate-700 whitespace-nowrap">
                        {tx.docNo}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            tx.type === 'satis' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {tx.type === 'satis' ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          )}
                          {TRANSACTION_TYPE_LABELS[tx.type]}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {acc?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[300px] truncate">
                        {tx.description}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatMoney(tx.totalAmount, tx.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(tx.amountInAccountCurrency, accCur)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          aria-label="İşlemi sil"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
