import React, { useEffect, useMemo, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import {
  Account,
  CompanyProfile,
  CurrencyCode,
  ExchangeRates,
  LedgerTransaction,
} from '../types';
import {
  CURRENCY_META,
  addDaysISO,
  formatDateTR,
  formatMoney,
  todayISO,
} from '../utils/currency';
import { buildAccountStatement } from '../utils/ledger';
import { exportStatementPDF } from '../utils/pdfExport';
import { AccountCombobox } from './AccountCombobox';

interface StatementViewProps {
  accounts: Account[];
  transactions: LedgerTransaction[];
  rates: ExchangeRates;
  company: CompanyProfile;
  preselectedAccountId?: string;
  onQuickCreateAccount: (name: string) => void;
}

export const StatementView: React.FC<StatementViewProps> = ({
  accounts,
  transactions,
  rates,
  company,
  preselectedAccountId,
  onQuickCreateAccount,
}) => {
  const [accountId, setAccountId] = useState(preselectedAccountId || '');
  const [startDate, setStartDate] = useState(addDaysISO(todayISO(), -30));
  const [endDate, setEndDate] = useState(todayISO());
  const [currencyMode, setCurrencyMode] = useState<'account' | CurrencyCode>('account');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setAccountId(preselectedAccountId || '');
  }, [preselectedAccountId]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) || null,
    [accounts, accountId]
  );

  const viewCurrency: CurrencyCode =
    currencyMode === 'account'
      ? selectedAccount?.baseCurrency || 'TRY'
      : currencyMode;

  const statement = useMemo(() => {
    if (!selectedAccount) return null;
    return buildAccountStatement(
      selectedAccount,
      transactions,
      startDate,
      endDate,
      viewCurrency,
      rates
    );
  }, [selectedAccount, transactions, startDate, endDate, viewCurrency, rates]);

  const handleExportPDF = async () => {
    if (!statement) return;
    setExporting(true);
    try {
      await exportStatementPDF(statement, company);
    } finally {
      setExporting(false);
    }
  };

  const applyPreset = (preset: 'month' | '30d' | '90d' | 'all') => {
    const today = todayISO();
    if (preset === 'month') {
      setStartDate(today.slice(0, 8) + '01');
      setEndDate(today);
    } else if (preset === '30d') {
      setStartDate(addDaysISO(today, -30));
      setEndDate(today);
    } else if (preset === '90d') {
      setStartDate(addDaysISO(today, -90));
      setEndDate(today);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter & Export Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4">
            <AccountCombobox
              accounts={accounts}
              transactions={transactions}
              value={accountId}
              onChange={setAccountId}
              onQuickCreate={onQuickCreateAccount}
              label="Cari Hesap Seçimi"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Başlangıç Tarihi
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Bitiş Tarihi
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Ekstre Para Birimi
            </label>
            <select
              value={currencyMode}
              onChange={(e) =>
                setCurrencyMode(e.target.value as 'account' | CurrencyCode)
              }
              className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium focus:outline-none focus:border-blue-600"
            >
              <option value="account">
                Cari Döviz ({selectedAccount ? CURRENCY_META[selectedAccount.baseCurrency].shortLabel : 'TL'})
              </option>
              <option value="TRY">TL (₺) Çevrimi</option>
              <option value="USD">USD ($) Çevrimi</option>
              <option value="EUR">EUR (€) Çevrimi</option>
            </select>
          </div>

          <div className="lg:col-span-2 flex justify-end">
            <button
              type="button"
              disabled={!statement || exporting}
              onClick={handleExportPDF}
              className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              PDF İndir
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 mr-1">Hızlı Aralık:</span>
            {(
              [
                ['month', 'Bu Ay'],
                ['30d', 'Son 30 Gün'],
                ['90d', 'Son 90 Gün'],
                ['all', 'Tüm Tarihler'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200/70 rounded-md transition-colors"
              >
                {label}
              </button>
            ))}
          </div>

          {selectedAccount && (
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span>Cari Kodu: <strong className="font-mono text-slate-700">{selectedAccount.code}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Ana Döviz: <strong className="font-mono text-slate-700">{CURRENCY_META[selectedAccount.baseCurrency].shortLabel}</strong></span>
            </div>
          )}
        </div>
      </div>

      {/* Statement Table & Summary */}
      {statement ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/70">
            <div className="p-4">
              <div className="text-xs text-slate-500">Dönem Başı Devir</div>
              <div className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                {formatMoney(statement.openingBalance, statement.viewCurrency)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Dönem Borç Toplamı</div>
              <div className="mt-1 text-base font-mono font-semibold text-emerald-700 tabular-nums">
                {formatMoney(statement.totalDebit, statement.viewCurrency)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Dönem Alacak Toplamı</div>
              <div className="mt-1 text-base font-mono font-semibold text-red-700 tabular-nums">
                {formatMoney(statement.totalCredit, statement.viewCurrency)}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Dönem Sonu Bakiye</div>
              <div className="mt-1 text-base font-mono font-semibold text-slate-900 tabular-nums">
                {formatMoney(Math.abs(statement.closingBalance), statement.viewCurrency)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500">
                  {statement.closingBalance > 0.005
                    ? '(Borçlu)'
                    : statement.closingBalance < -0.005
                    ? '(Alacaklı)'
                    : '(Kapalı)'}
                </span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Tarih</th>
                  <th className="py-3 px-3">Belge No</th>
                  <th className="py-3 px-3">İşlem Türü</th>
                  <th className="py-3 px-3">Açıklama</th>
                  <th className="py-3 px-3 text-right">İşlem Tutarı</th>
                  <th className="py-3 px-3 text-right">Borç (+)</th>
                  <th className="py-3 px-3 text-right">Alacak (-)</th>
                  <th className="py-3 px-4 text-right">Bakiye</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                <tr className="bg-slate-50/40 text-slate-600">
                  <td className="py-2.5 px-4 font-mono text-xs">
                    {statement.startDate ? formatDateTR(statement.startDate) : '-'}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs">-</td>
                  <td className="py-2.5 px-3 text-xs font-medium">Devir</td>
                  <td className="py-2.5 px-3 text-xs">Dönem Başı Devir Bakiyesi</td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs">-</td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                    {statement.openingBalance > 0
                      ? formatMoney(statement.openingBalance, statement.viewCurrency)
                      : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                    {statement.openingBalance < 0
                      ? formatMoney(
                          Math.abs(statement.openingBalance),
                          statement.viewCurrency
                        )
                      : '-'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {formatMoney(statement.openingBalance, statement.viewCurrency)}
                  </td>
                </tr>

                {statement.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                      Seçilen tarih aralığında hareket bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  statement.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTR(row.date)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {row.docNo}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {row.typeLabel}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[300px] truncate">
                        {row.description}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {row.originalAmountText}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-emerald-700 tabular-nums whitespace-nowrap">
                        {row.debit > 0
                          ? formatMoney(row.debit, statement.viewCurrency)
                          : '-'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-red-700 tabular-nums whitespace-nowrap">
                        {row.credit > 0
                          ? formatMoney(row.credit, statement.viewCurrency)
                          : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatMoney(row.runningBalance, statement.viewCurrency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Ekstre görüntülemek için yukarıdan bir cari hesap seçin.
        </div>
      )}
    </div>
  );
};
