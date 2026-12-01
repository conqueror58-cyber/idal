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
  QuoteDocument,
  QuoteStatus,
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
import { exportQuotePDF } from '../utils/pdfExport';
import { AccountCombobox } from './AccountCombobox';
import { LineItemsEditor, createEmptyLineItem, recalculateLine } from './LineItemsEditor';

interface QuotesViewProps {
  quotes: QuoteDocument[];
  accounts: Account[];
  transactions: LedgerTransaction[];
  products: CatalogProduct[];
  rates: ExchangeRates;
  company: CompanyProfile;
  onSaveQuote: (quote: QuoteDocument) => void;
  onUpdateStatus: (quoteId: string, status: QuoteStatus) => void;
  onConvertToOrder: (quote: QuoteDocument) => void;
  onDeleteQuote: (quoteId: string) => void;
  onQuickCreateAccount: (name: string) => void;
}

const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  taslak: 'Taslak',
  gonderildi: 'Gönderildi',
  onaylandi: 'Onaylandı',
  reddedildi: 'Reddedildi',
};

export const QuotesView: React.FC<QuotesViewProps> = ({
  quotes,
  accounts,
  transactions,
  products,
  rates,
  company,
  onSaveQuote,
  onUpdateStatus,
  onConvertToOrder,
  onDeleteQuote,
  onQuickCreateAccount,
}) => {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [validUntil, setValidUntil] = useState(addDaysISO(todayISO(), 14));
  const [docNo, setDocNo] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [items, setItems] = useState<DocumentLineItem[]>([createEmptyLineItem('TRY')]);
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [notes, setNotes] = useState('');

  const openNewForm = () => {
    setAccountId('');
    setDate(todayISO());
    setValidUntil(addDaysISO(todayISO(), 14));
    setDocNo(generateNextDocNo('TEK', quotes.map((q) => q.docNo)));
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

    const quote: QuoteDocument = {
      id: `quo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docNo: docNo.trim() || generateNextDocNo('TEK', quotes.map((q) => q.docNo)),
      date,
      validUntil,
      accountId,
      currency,
      items: validItems,
      totalAmount: round2(
        validItems.reduce((s, it) => s + it.lineTotalInDocCurrency, 0)
      ),
      deliveryTerms: deliveryTerms.trim(),
      paymentTerms: paymentTerms.trim(),
      notes: notes.trim(),
      status: 'gonderildi',
      createdAt: todayISO(),
    };

    onSaveQuote(quote);
    setShowForm(false);
  };

  const filtered = useMemo(() => {
    return quotes
      .filter((q) => {
        const acc = accounts.find((a) => a.id === q.accountId);
        return (
          matchesTurkishQuery(q.docNo, search) ||
          matchesTurkishQuery(acc?.name || '', search) ||
          q.items.some((i) => matchesTurkishQuery(i.productName, search))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.docNo.localeCompare(a.docNo));
  }, [quotes, accounts, search]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Teklif no, cari ünvan veya ürün ara..."
            className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
          />
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Yeni Fiyat Teklifi
        </button>
      </div>

      {/* Quote Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Yeni Fiyat Teklifi Oluştur
            </h2>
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
                Teklif No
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
                Teklif Tarihi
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
                Geçerlilik Tarihi
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Teklif Dövizi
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
              placeholder="Ek teklif notu (opsiyonel)..."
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
                Teklifi Kaydet
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Quotes Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Teklif No</th>
                <th className="py-3 px-3">Tarih / Opsiyon</th>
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
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Kayıtlı fiyat teklifi bulunamadı.
                  </td>
                </tr>
              ) : (
                filtered.map((quo) => {
                  const acc = accounts.find((a) => a.id === quo.accountId);
                  return (
                    <tr key={quo.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                        {quo.docNo}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                        <div>{formatDateTR(quo.date)}</div>
                        {quo.validUntil && (
                          <div className="text-[11px] text-slate-400">
                            Son: {formatDateTR(quo.validUntil)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {acc?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[260px] truncate">
                        {quo.items.map((i) => `${i.productName} (${i.quantity})`).join(', ')}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={quo.status}
                          disabled={quo.status === 'onaylandi' || quo.status === 'reddedildi'}
                          onChange={(e) =>
                            onUpdateStatus(quo.id, e.target.value as QuoteStatus)
                          }
                          className="h-7 px-2 bg-white border border-slate-200 rounded text-xs text-slate-700 focus:outline-none focus:border-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
                        >
                          {(['taslak', 'gonderildi', 'onaylandi', 'reddedildi'] as QuoteStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {QUOTE_STATUS_LABELS[st]}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(quo.totalAmount, quo.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!quo.convertedOrderId &&
                          quo.status !== 'reddedildi' &&
                          quo.status !== 'onaylandi' ? (
                            <button
                              type="button"
                              onClick={() => onConvertToOrder(quo)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                            >
                              <ArrowRightCircle className="w-3.5 h-3.5" />
                              Siparişe Dönüştür
                            </button>
                          ) : quo.convertedOrderId ? (
                            <span className="text-xs text-slate-400 px-2">Siparişleşti</span>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => acc && exportQuotePDF(quo, acc, company)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5 text-blue-600" />
                            PDF
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteQuote(quo.id)}
                            aria-label="Teklifi sil"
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
