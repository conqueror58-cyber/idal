import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2, X } from 'lucide-react';
import {
  Account,
  CompanyProfile,
  CurrencyCode,
  ExchangeRates,
  LedgerTransaction,
  PaymentLine,
  PaymentMethod,
} from '../types';
import {
  CURRENCY_META,
  PAYMENT_METHOD_LABELS,
  formatDateTR,
  formatMoney,
  getCrossRate,
  round2,
  todayISO,
} from '../utils/currency';
import { generateNextDocNo, getAccountBalance } from '../utils/ledger';
import { exportReceiptPDF } from '../utils/pdfExport';
import { AccountCombobox } from './AccountCombobox';

interface ReceiptsViewProps {
  accounts: Account[];
  transactions: LedgerTransaction[];
  rates: ExchangeRates;
  company: CompanyProfile;
  preselectedAccountId?: string;
  onSaveReceipt: (tx: LedgerTransaction) => void;
  onDeleteTransaction: (txId: string) => void;
  onQuickCreateAccount: (name: string) => void;
}

const METHODS: PaymentMethod[] = ['nakit', 'kredi_karti', 'havale', 'cek', 'senet'];

function createPaymentLine(
  currency: CurrencyCode,
  accountCurrency: CurrencyCode,
  rates: ExchangeRates
): PaymentLine {
  const rate = getCrossRate(currency, accountCurrency, rates);
  return {
    id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    method: 'nakit',
    currency,
    amount: 0,
    exchangeRateToAccount: rate,
    convertedAmount: 0,
    dueDate: '',
    referenceNo: '',
    bankOrIssuer: '',
  };
}

export const ReceiptsView: React.FC<ReceiptsViewProps> = ({
  accounts,
  transactions,
  rates,
  company,
  preselectedAccountId,
  onSaveReceipt,
  onDeleteTransaction,
  onQuickCreateAccount,
}) => {
  const [showBuilder, setShowBuilder] = useState(true);
  const [receiptType, setReceiptType] = useState<'tahsilat' | 'odeme'>('tahsilat');
  const [accountId, setAccountId] = useState(preselectedAccountId || '');
  const [date, setDate] = useState(todayISO());
  const [docNo, setDocNo] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<PaymentLine[]>([]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  useEffect(() => {
    setAccountId(preselectedAccountId || '');
    if (preselectedAccountId) {
      setShowBuilder(true);
    }
  }, [preselectedAccountId]);

  useEffect(() => {
    const accCur = selectedAccount?.baseCurrency || 'TRY';
    if (lines.length === 0) {
      setLines([createPaymentLine(accCur, accCur, rates)]);
    } else {
      setLines((prev) =>
        prev.map((l) => {
          const newRate = getCrossRate(l.currency, accCur, rates);
          return {
            ...l,
            exchangeRateToAccount: newRate,
            convertedAmount: round2(l.amount * newRate),
          };
        })
      );
    }
    setDocNo(
      generateNextDocNo(
        receiptType === 'tahsilat' ? 'TAH' : 'ODM',
        transactions.map((t) => t.docNo)
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, receiptType]);

  const accountBalance = useMemo(() => {
    if (!selectedAccount) return 0;
    return getAccountBalance(selectedAccount, transactions);
  }, [selectedAccount, transactions]);

  const updateLine = (id: string, patch: Partial<PaymentLine>) => {
    const accCur = selectedAccount?.baseCurrency || 'TRY';
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const next = { ...l, ...patch };
        if (patch.currency !== undefined && patch.exchangeRateToAccount === undefined) {
          next.exchangeRateToAccount = getCrossRate(patch.currency, accCur, rates);
        }
        next.convertedAmount = round2(next.amount * next.exchangeRateToAccount);
        return next;
      })
    );
  };

  const addLine = () => {
    const accCur = selectedAccount?.baseCurrency || 'TRY';
    setLines((prev) => [...prev, createPaymentLine(accCur, accCur, rates)]);
  };

  const removeLine = (id: string) => {
    const accCur = selectedAccount?.baseCurrency || 'TRY';
    if (lines.length <= 1) {
      setLines([createPaymentLine(accCur, accCur, rates)]);
      return;
    }
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const totalConverted = useMemo(
    () => round2(lines.reduce((s, l) => s + l.convertedAmount, 0)),
    [lines]
  );

  const projectedBalance = useMemo(() => {
    if (receiptType === 'tahsilat') return round2(accountBalance - totalConverted);
    return round2(accountBalance + totalConverted);
  }, [accountBalance, totalConverted, receiptType]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;
    const validLines = lines.filter((l) => l.amount > 0);
    if (validLines.length === 0) return;

    const methodSummary = validLines
      .map((l) => PAYMENT_METHOD_LABELS[l.method])
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join(' + ');

    const newTx: LedgerTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docNo:
        docNo.trim() ||
        generateNextDocNo(
          receiptType === 'tahsilat' ? 'TAH' : 'ODM',
          transactions.map((t) => t.docNo)
        ),
      type: receiptType,
      date,
      accountId: selectedAccount.id,
      currency:
        validLines.length === 1
          ? validLines[0].currency
          : selectedAccount.baseCurrency,
      totalAmount:
        validLines.length === 1 ? validLines[0].amount : totalConverted,
      exchangeRateToAccount:
        validLines.length === 1 ? validLines[0].exchangeRateToAccount : 1,
      amountInAccountCurrency: totalConverted,
      paymentLines: validLines,
      description:
        description.trim() ||
        `${validLines.length > 1 ? 'Çapraz ' : ''}${
          receiptType === 'tahsilat' ? 'Tahsilat' : 'Ödeme'
        }: ${methodSummary}`,
      createdAt: todayISO(),
    };

    onSaveReceipt(newTx);
    const accCur = selectedAccount.baseCurrency;
    setLines([createPaymentLine(accCur, accCur, rates)]);
    setDescription('');
    setDocNo(
      generateNextDocNo(
        receiptType === 'tahsilat' ? 'TAH' : 'ODM',
        [...transactions.map((t) => t.docNo), newTx.docNo]
      )
    );
  };

  const receiptHistory = useMemo(() => {
    return transactions
      .filter((t) => t.type === 'tahsilat' || t.type === 'odeme')
      .sort((a, b) => b.date.localeCompare(a.date) || b.docNo.localeCompare(a.docNo));
  }, [transactions]);

  return (
    <div className="space-y-6">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200/70">
          <button
            type="button"
            onClick={() => {
              setReceiptType('tahsilat');
              setShowBuilder(true);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              receiptType === 'tahsilat'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tahsilat Makbuzu (Giriş)
          </button>
          <button
            type="button"
            onClick={() => {
              setReceiptType('odeme');
              setShowBuilder(true);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              receiptType === 'odeme'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ödeme Makbuzu (Çıkış)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 whitespace-nowrap"
        >
          {showBuilder ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showBuilder ? 'Makbuz Formunu Gizle' : 'Yeni Makbuz Oluştur'}
        </button>
      </div>

      {/* Cross-Collection Receipt Builder */}
      {showBuilder && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <AccountCombobox
                accounts={accounts}
                transactions={transactions}
                value={accountId}
                onChange={setAccountId}
                onQuickCreate={onQuickCreateAccount}
                label="Cari Hesap"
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

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Makbuz No
              </label>
              <input
                type="text"
                value={docNo}
                onChange={(e) => setDocNo(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            {selectedAccount && (
              <div className="md:col-span-3 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-500">Mevcut Bakiye</span>
                <span
                  className={`text-sm font-mono font-semibold tabular-nums ${
                    accountBalance > 0.005
                      ? 'text-emerald-700'
                      : accountBalance < -0.005
                      ? 'text-red-700'
                      : 'text-slate-600'
                  }`}
                >
                  {formatMoney(Math.abs(accountBalance), selectedAccount.baseCurrency)}{' '}
                  <span className="text-[11px] font-sans font-normal text-slate-400">
                    {accountBalance > 0.005
                      ? 'Borçlu'
                      : accountBalance < -0.005
                      ? 'Alacaklı'
                      : ''}
                  </span>
                </span>
              </div>
            )}
          </div>

          {/* Multi-method Cross-Collection Lines */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Ödeme / Çapraz Tahsilat Kalemleri (Nakit, Kart, Havale, Çek, Senet)
              </span>
              <span className="text-xs text-slate-500">
                Farklı döviz ve yöntemleri tek makbuzda birleştirebilirsiniz
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {lines.map((line) => {
                const accCur = selectedAccount?.baseCurrency || 'TRY';
                const isCheckOrNote = line.method === 'cek' || line.method === 'senet';
                return (
                  <div
                    key={line.id}
                    className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Yöntem
                      </label>
                      <select
                        value={line.method}
                        onChange={(e) =>
                          updateLine(line.id, {
                            method: e.target.value as PaymentMethod,
                          })
                        }
                        className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-xs font-medium focus:outline-none focus:border-blue-600"
                      >
                        {METHODS.map((m) => (
                          <option key={m} value={m}>
                            {PAYMENT_METHOD_LABELS[m]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Tutar
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={line.amount || ''}
                        onChange={(e) =>
                          updateLine(line.id, {
                            amount: parseFloat(e.target.value) || 0,
                          })
                        }
                        placeholder="0.00"
                        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-md text-sm font-mono text-right tabular-nums focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div className="sm:col-span-1">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Döviz
                      </label>
                      <select
                        value={line.currency}
                        onChange={(e) =>
                          updateLine(line.id, {
                            currency: e.target.value as CurrencyCode,
                          })
                        }
                        className="w-full h-9 px-1.5 bg-white border border-slate-200 rounded-md text-xs font-medium focus:outline-none focus:border-blue-600"
                      >
                        <option value="TRY">TL</option>
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        {line.currency === accCur
                          ? 'Kur'
                          : `Kur (1 ${CURRENCY_META[line.currency].shortLabel} → ${CURRENCY_META[accCur].shortLabel})`}
                      </label>
                      <input
                        type="number"
                        step="any"
                        disabled={line.currency === accCur}
                        value={line.exchangeRateToAccount}
                        onChange={(e) =>
                          updateLine(line.id, {
                            exchangeRateToAccount: parseFloat(e.target.value) || 1,
                          })
                        }
                        className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-xs font-mono text-right tabular-nums disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        {isCheckOrNote ? 'Vade Tarihi' : 'Ref / Belge No'}
                      </label>
                      {isCheckOrNote ? (
                        <input
                          type="date"
                          value={line.dueDate || ''}
                          onChange={(e) =>
                            updateLine(line.id, { dueDate: e.target.value })
                          }
                          className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-xs font-mono focus:outline-none focus:border-blue-600"
                        />
                      ) : (
                        <input
                          type="text"
                          value={line.referenceNo || ''}
                          onChange={(e) =>
                            updateLine(line.id, { referenceNo: e.target.value })
                          }
                          placeholder="Dekont / POS"
                          className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
                        />
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        {isCheckOrNote ? 'Çek/Senet No & Banka' : 'Banka / Kasa Notu'}
                      </label>
                      <input
                        type="text"
                        value={
                          isCheckOrNote
                            ? line.referenceNo || ''
                            : line.bankOrIssuer || ''
                        }
                        onChange={(e) =>
                          updateLine(
                            line.id,
                            isCheckOrNote
                              ? { referenceNo: e.target.value }
                              : { bankOrIssuer: e.target.value }
                          )
                        }
                        placeholder={isCheckOrNote ? 'Çek no / Banka' : 'Kasa / Banka'}
                        className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:border-blue-600"
                      />
                    </div>

                    <div className="sm:col-span-1 flex items-center justify-between sm:justify-end gap-1">
                      <span className="text-xs font-mono font-medium text-slate-800 tabular-nums sm:hidden">
                        = {formatMoney(line.convertedAmount, accCur)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        aria-label="Kalemi sil"
                        className="p-2 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Show converted line subtotal & extra bank input for checks */}
                    {(isCheckOrNote || line.currency !== accCur) && (
                      <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
                        {isCheckOrNote && (
                          <input
                            type="text"
                            value={line.bankOrIssuer || ''}
                            onChange={(e) =>
                              updateLine(line.id, { bankOrIssuer: e.target.value })
                            }
                            placeholder="Banka Şubesi / Keşideci veya Ciro Bilgisi..."
                            className="h-8 px-2.5 w-full sm:w-80 bg-slate-50 border border-slate-200 rounded text-xs focus:outline-none focus:border-blue-600"
                          />
                        )}
                        <span className="ml-auto font-mono text-slate-700 tabular-nums">
                          Cari Karşılığı: <strong>{formatMoney(line.convertedAmount, accCur)}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Çapraz Kalem Ekle (Farklı Yöntem / Döviz)
              </button>

              {selectedAccount && (
                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <div>
                    <span className="text-slate-500">Toplam İşlenen: </span>
                    <strong className="text-sm font-mono text-slate-900 tabular-nums">
                      {formatMoney(totalConverted, selectedAccount.baseCurrency)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">İşlem Sonrası Kalan: </span>
                    <strong className="text-sm font-mono text-slate-900 tabular-nums">
                      {formatMoney(Math.abs(projectedBalance), selectedAccount.baseCurrency)}{' '}
                      <span className="font-sans font-normal text-slate-500">
                        {projectedBalance > 0.005
                          ? 'Borçlu'
                          : projectedBalance < -0.005
                          ? 'Alacaklı'
                          : 'Kapalı'}
                      </span>
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Makbuz açıklaması (opsiyonel)..."
              className="flex-1 min-w-[240px] h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={!selectedAccount || totalConverted <= 0}
              className="px-5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
            >
              {receiptType === 'tahsilat'
                ? 'Tahsilat Makbuzunu Kaydet'
                : 'Ödeme Makbuzunu Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Receipt History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Kayıtlı Tahsilat ve Ödeme Makbuzları
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Tarih</th>
                <th className="py-3 px-3">Makbuz No</th>
                <th className="py-3 px-3">Tür</th>
                <th className="py-3 px-3">Cari Ünvan</th>
                <th className="py-3 px-3">Ödeme Kırılımı</th>
                <th className="py-3 px-3 text-right">Cariye İşlenen</th>
                <th className="py-3 px-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {receiptHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    Henüz makbuz kaydı bulunmuyor.
                  </td>
                </tr>
              ) : (
                receiptHistory.map((tx) => {
                  const acc = accounts.find((a) => a.id === tx.accountId);
                  const accCur = acc?.baseCurrency || tx.currency;
                  const breakdown = tx.paymentLines
                    ? tx.paymentLines
                        .map(
                          (l) =>
                            `${PAYMENT_METHOD_LABELS[l.method]} (${formatMoney(
                              l.amount,
                              l.currency
                            )})`
                        )
                        .join(' + ')
                    : tx.description;

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTR(tx.date)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {tx.docNo}
                      </td>
                      <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            tx.type === 'tahsilat' ? 'text-emerald-700' : 'text-red-700'
                          }
                        >
                          {tx.type === 'tahsilat' ? 'Tahsilat' : 'Ödeme'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {acc?.name || '-'}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[320px] truncate">
                        {breakdown}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(tx.amountInAccountCurrency, accCur)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => acc && exportReceiptPDF(tx, acc, company)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5 text-blue-600" />
                            PDF Makbuz
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            aria-label="Makbuzu sil"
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
