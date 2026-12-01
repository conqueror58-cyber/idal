import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';
import { Account, LedgerTransaction } from '../types';
import { CURRENCY_META, formatMoney, matchesTurkishQuery } from '../utils/currency';
import { getAccountBalance } from '../utils/ledger';

interface AccountComboboxProps {
  accounts: Account[];
  transactions: LedgerTransaction[];
  value: string; // selected accountId
  onChange: (accountId: string) => void;
  onQuickCreate?: (initialName: string) => void;
  placeholder?: string;
  label?: string;
  required?: boolean;
}

export const AccountCombobox: React.FC<AccountComboboxProps> = ({
  accounts,
  transactions,
  value,
  onChange,
  onQuickCreate,
  placeholder = 'Cari ünvan veya kod yazarak arayın...',
  label,
  required,
}) => {
  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === value) || null,
    [accounts, value]
  );

  const [query, setQuery] = useState(selectedAccount?.name || '');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(selectedAccount?.name || '');
  }, [selectedAccount]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(selectedAccount?.name || '');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [selectedAccount]);

  const filtered = useMemo(() => {
    const searchTerm = open && selectedAccount && query === selectedAccount.name ? '' : query;
    return accounts.filter(
      (a) =>
        matchesTurkishQuery(a.name, searchTerm) ||
        matchesTurkishQuery(a.code, searchTerm)
    );
  }, [accounts, query, open, selectedAccount]);

  const handleSelect = (acc: Account) => {
    onChange(acc.id);
    setQuery(acc.name);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[activeIndex]) {
        handleSelect(filtered[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery(selectedAccount?.name || '');
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label className="block text-xs font-medium text-slate-700 mb-1.5">
          {label}
          {required && <span className="text-red-600 ml-0.5">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full h-10 pl-9 pr-14 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-colors"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setQuery('');
              setOpen(true);
            }}
            aria-label="Seçimi temizle"
            className="absolute right-8 p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Listeyi aç"
          className="absolute right-2 p-1 text-slate-400 hover:text-slate-700"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-slate-500">
              Eşleşen cari ünvan bulunamadı.
            </div>
          ) : (
            filtered.map((acc, idx) => {
              const bal = getAccountBalance(acc, transactions);
              const isSelected = acc.id === value;
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(acc)}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 transition-colors ${
                    isHighlighted
                      ? 'bg-blue-50 text-slate-900'
                      : isSelected
                      ? 'bg-slate-50 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate text-slate-900">
                      {acc.name}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span className="font-mono">{acc.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{CURRENCY_META[acc.baseCurrency].shortLabel}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-mono font-medium tabular-nums ${
                        bal > 0.005
                          ? 'text-emerald-700'
                          : bal < -0.005
                          ? 'text-red-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {formatMoney(Math.abs(bal), acc.baseCurrency)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {bal > 0.005 ? 'Borçlu' : bal < -0.005 ? 'Alacaklı' : 'Kapalı'}
                    </div>
                  </div>
                </button>
              );
            })
          )}
          {onQuickCreate && query.trim().length > 0 && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onQuickCreate(query.trim());
              }}
              className="w-full text-left px-3 py-2 border-t border-slate-100 text-xs font-medium text-blue-600 hover:bg-blue-50 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>&ldquo;{query.trim()}&rdquo; adıyla yeni cari ekle</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
