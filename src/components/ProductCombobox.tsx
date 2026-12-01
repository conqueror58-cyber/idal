import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CatalogProduct } from '../types';
import { CURRENCY_META, formatMoney, matchesTurkishQuery } from '../utils/currency';

interface ProductComboboxProps {
  products: CatalogProduct[];
  value: string;
  onChangeName: (name: string) => void;
  onSelectProduct: (product: CatalogProduct) => void;
  placeholder?: string;
}

export const ProductCombobox: React.FC<ProductComboboxProps> = ({
  products,
  value,
  onChangeName,
  onSelectProduct,
  placeholder = 'Ürün adı yazın veya seçin...',
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    return products
      .filter((p) => matchesTurkishQuery(p.name, value))
      .slice(0, 12);
  }, [products, value]);

  const handlePick = (p: CatalogProduct) => {
    onSelectProduct(p);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && e.key === 'ArrowDown') {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      handlePick(filtered[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="text"
        value={value}
        onFocus={() => {
          setOpen(true);
          setActiveIndex(0);
        }}
        onChange={(e) => {
          onChangeName(e.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-md text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-50 mt-1 left-0 min-w-[320px] w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto py-1">
          {filtered.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => handlePick(p)}
              className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 text-xs transition-colors ${
                idx === activeIndex ? 'bg-blue-50 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-900 truncate">{p.name}</div>
                <div className="text-slate-500">
                  Birim: {p.unit} · {CURRENCY_META[p.currency].shortLabel}
                </div>
              </div>
              <div className="font-mono font-medium text-slate-800 shrink-0 tabular-nums">
                {formatMoney(p.lastPrice, p.currency)}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
