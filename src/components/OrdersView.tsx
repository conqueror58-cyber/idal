import React, { useMemo, useState } from 'react';
import { ArrowRightCircle, Download, Plus, Search, Trash2, X } from 'lucide-react';
import {
  Account,
  CatalogProduct,
  CompanyProfile,
  CurrencyCode,
  DocumentLineItem,
  ExchangeRates,
  LedgerTransaction,
  OrderDirection,
  OrderDocument,
  OrderStatus,
} from '../types';
import {
  addDaysISO,
  formatDateTR,
  formatMoney,
  matchesTurkishQuery,
  round2,
  todayISO,
} from '../utils/currency';
import { generateNextDocNo } from '../utils/ledger';
import { exportOrderPDF } from '../utils/pdfExport';
import { AccountCombobox } from './AccountCombobox';
import { LineItemsEditor, createEmptyLineItem, recalculateLine } from './LineItemsEditor';

interface OrdersViewProps {
  orders: OrderDocument[];
  accounts: Account[];
  transactions: LedgerTransaction[];
  products: CatalogProduct[];
  rates: ExchangeRates;
  company: CompanyProfile;
  onSaveOrder: (order: OrderDocument) => void;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onConvertOrderToTransaction: (order: OrderDocument) => void;
  onDeleteOrder: (orderId: string) => void;
  onQuickCreateAccount: (name: string) => void;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  bekliyor: 'Bekliyor',
  hazirlaniyor: 'Hazırlanıyor',
  tamamlandi: 'Tamamlandı',
  iptal: 'İptal',
};

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  accounts,
  transactions,
  products,
  rates,
  company,
  onSaveOrder,
  onUpdateStatus,
  onConvertOrderToTransaction,
  onDeleteOrder,
  onQuickCreateAccount,
}) => {
  const [search, setSearch] = useState('');
  const [dirFilter, setDirFilter] = useState<'all' | OrderDirection>('all');
  const [showForm, setShowForm] = useState(false);

  const [direction, setDirection] = useState<OrderDirection>('alinan');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [deliveryDate, setDeliveryDate] = useState(addDaysISO(todayISO(), 3));
  const [docNo, setDocNo] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [items, setItems] = useState<DocumentLineItem[]>([createEmptyLineItem('TRY')]);
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [notes, setNotes] = useState('');

  const openNewForm = () => {
    setDirection('alinan');
    setAccountId('');
    setDate(todayISO());
    setDeliveryDate(addDaysISO(todayISO(), 3));
    setDocNo(generateNextDocNo('SIP', orders.map((o) => o.docNo)));
    setCurrency('TRY');
    setItems([createEmptyLineItem('TRY')]);
    setDeliveryTerms('');
    setPaymentTerms('');
    setNotes('');
    setShowForm(true);
  };

  const handleCurrencyChange = (nextCur: CurrencyCode) => {
    setCurrency(nextCur);
    setItems((prev) => prev.map((it) => recalculateLine(it, nextCur, rates)));
  };

  const handleAccountChange = (accId: string) => {
    setAccountId(accId);
    const acc = accounts.find((a) => a.id === accId);
    if (acc) {
      handleCurrencyChange(acc.baseCurrency);
    }
  };

  const totalAmount = useMemo(
    () => round2(items.reduce((s, it) => s + it.lineTotalInDocCurrency, 0)),
    [items]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter(
      (it) => it.productName.trim() !== '' && it.quantity > 0
    );
    if (!accountId || validItems.length === 0) return;

    const order: OrderDocument = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docNo: docNo.trim() || generateNextDocNo('SIP', orders.map((o) => o.docNo)),
      direction,
      status: 'bekliyor',
      date,
      deliveryDate,
      accountId,
      currency,
      items: validItems,
      totalAmount: round2(
        validItems.reduce((s, it) => s + it.lineTotalInDocCurrency, 0)
      ),
      deliveryTerms: deliveryTerms.trim(),
      paymentTerms: paymentTerms.trim(),
      notes: notes.trim(),
      createdAt: todayISO(),
    };

    onSaveOrder(order);
    setShowForm(false);
  };

  const filtered = useMemo(() => {
    return orders
      .filter((o) => {
        if (dirFilter !== 'all' && o.direction !== dirFilter) return false;
        const acc = accounts.find((a) => a.id === o.accountId);
        return (
          matchesTurkishQuery(o.docNo, search) ||
          matchesTurkishQuery(acc?.name || '', search) ||
          o.items.some((i) => matchesTurkishQuery(i.productName, search))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.docNo.localeCompare(a.docNo));
  }, [orders, accounts, dirFilter, search]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Sipariş no, cari ünvan veya ürün ara..."
              className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/70">
            {(
              [
                ['all', 'Tümü'],
                ['alinan', 'Alınan Siparişler'],
                ['verilen', 'Verilen Siparişler'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setDirFilter(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dirFilter === k
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Yeni Sipariş Fişi
        </button>
      </div>

      {/* Order Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Yeni Sipariş Fişi
              </h2>
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setDirection('alinan')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    direction === 'alinan'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Alınan (Müşteri)
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('verilen')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    direction === 'verilen'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Verilen (Tedarikçi)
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
            <div className="md:col-span-4">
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
                Sipariş No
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
                Sipariş Tarihi
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Teslim Tarihi
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Fiş Dövizi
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

          <LineItemsEditor
            items={items}
            onChange={setItems}
            docCurrency={currency}
            rates={rates}
            products={products}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Teslimat Süresi / Koşulu
              </label>
              <input
                type="text"
                value={deliveryTerms}
                onChange={(e) => setDeliveryTerms(e.target.value)}
                placeholder="Örn: Sipariş onayından itibaren 4 iş günüdür."
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ödeme Koşulu
              </label>
              <input
                type="text"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                placeholder="Örn: %50 peşin, %50 teslimatta."
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ek teslimat adresi veya ambalaj notu (opsiyonel)..."
              className="flex-1 min-w-[260px] h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={!accountId || totalAmount <= 0}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40"
              >
                Sipariş Fişini Kaydet
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Orders Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Sipariş No</th>
                <th className="py-3 px-3">Tarih / Teslim</th>
                <th className="py-3 px-3">Tür</th>
                <th className="py-3 px-3">Cari Ünvan</th>
                <th className="py-3 px-3">Kalemler</th>
                <th className="py-3 px-3">Durum</th>
                <th className="py-3 px-3 text-right">Toplam</th>
                <th className="py-3 px-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    Kayıtlı sipariş fişi bulunamadı.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                  const acc = accounts.find((a) => a.id === ord.accountId);
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                        {ord.docNo}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                        <div>{formatDateTR(ord.date)}</div>
                        {ord.deliveryDate && (
                          <div className="text-[11px] text-slate-400">
                            Teslim: {formatDateTR(ord.deliveryDate)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {ord.direction === 'alinan' ? 'Alınan' : 'Verilen'}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {acc?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[240px] truncate">
                        {ord.items.map((i) => `${i.productName} (${i.quantity})`).join(', ')}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={ord.status}
                          disabled={ord.status === 'tamamlandi' || ord.status === 'iptal'}
                          onChange={(e) =>
                            onUpdateStatus(ord.id, e.target.value as OrderStatus)
                          }
                          className="h-7 px-2 bg-white border border-slate-200 rounded text-xs text-slate-700 focus:outline-none focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
                        >
                          {(['bekliyor', 'hazirlaniyor', 'tamamlandi', 'iptal'] as OrderStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {ORDER_STATUS_LABELS[st]}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(ord.totalAmount, ord.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!ord.convertedTransactionId &&
                          ord.status !== 'iptal' &&
                          ord.status !== 'tamamlandi' ? (
                            <button
                              type="button"
                              onClick={() => onConvertOrderToTransaction(ord)}
                              title="Cari hareketine (Satış/Alış) işle"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                            >
                              <ArrowRightCircle className="w-3.5 h-3.5" />
                              {ord.direction === 'alinan' ? 'Satışa İşle' : 'Alışa İşle'}
                            </button>
                          ) : ord.convertedTransactionId ? (
                            <span className="text-xs text-slate-400 px-2">Cariye İşlendi</span>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => acc && exportOrderPDF(ord, acc, company)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5 text-blue-600" />
                            PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteOrder(ord.id)}
                            aria-label="Siparişi sil"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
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
