import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  CatalogProduct,
  CurrencyCode,
  DocumentLineItem,
  ExchangeRates,
  ProductUnit,
} from '../types';
import { convertCurrency, formatMoney, round2 } from '../utils/currency';
import { ProductCombobox } from './ProductCombobox';

const UNITS: ProductUnit[] = ['Adet', 'Kg', 'Koli', 'Metre', 'Paket', 'Lt', 'Saat', 'Takım'];

interface LineItemsEditorProps {
  items: DocumentLineItem[];
  onChange: (items: DocumentLineItem[]) => void;
  docCurrency: CurrencyCode;
  rates: ExchangeRates;
  products: CatalogProduct[];
}

export function recalculateLine(
  item: DocumentLineItem,
  docCurrency: CurrencyCode,
  rates: ExchangeRates
): DocumentLineItem {
  const gross = item.quantity * item.unitPrice;
  const discountFactor = 1 - Math.min(100, Math.max(0, item.discountRate)) / 100;
  const lineTotal = round2(gross * discountFactor);
  const lineTotalInDocCurrency = convertCurrency(
    lineTotal,
    item.currency,
    docCurrency,
    rates
  );
  return {
    ...item,
    lineTotal,
    lineTotalInDocCurrency,
  };
}

export function createEmptyLineItem(defaultCurrency: CurrencyCode): DocumentLineItem {
  return {
    id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productName: '',
    unit: 'Adet',
    quantity: 1,
    unitPrice: 0,
    currency: defaultCurrency,
    discountRate: 0,
    lineTotal: 0,
    lineTotalInDocCurrency: 0,
  };
}

export const LineItemsEditor: React.FC<LineItemsEditorProps> = ({
  items,
  onChange,
  docCurrency,
  rates,
  products,
}) => {
  const updateItem = (id: string, patch: Partial<DocumentLineItem>) => {
    const next = items.map((it) => {
      if (it.id !== id) return it;
      return recalculateLine({ ...it, ...patch }, docCurrency, rates);
    });
    onChange(next);
  };

  const handleSelectProduct = (id: string, prod: CatalogProduct) => {
    updateItem(id, {
      productName: prod.name,
      unit: prod.unit,
      unitPrice: prod.lastPrice,
      currency: prod.currency,
    });
  };

  const addLine = () => {
    onChange([...items, createEmptyLineItem(docCurrency)]);
  };

  const removeLine = (id: string) => {
    if (items.length <= 1) {
      onChange([createEmptyLineItem(docCurrency)]);
      return;
    }
    onChange(items.filter((i) => i.id !== id));
  };

  const grandTotal = round2(
    items.reduce((acc, it) => acc + it.lineTotalInDocCurrency, 0)
  );

  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-visible">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <th className="py-2.5 px-3 w-[34%]">Ürün / Hizmet (Yazdıkça Filtrelenir)</th>
              <th className="py-2.5 px-2 w-[10%] text-right">Miktar</th>
              <th className="py-2.5 px-2 w-[11%]">Birim</th>
              <th className="py-2.5 px-2 w-[14%] text-right">Birim Fiyat</th>
              <th className="py-2.5 px-2 w-[9%]">Döviz</th>
              <th className="py-2.5 px-2 w-[8%] text-right">İsk. %</th>
              <th className="py-2.5 px-3 w-[14%] text-right">Tutar ({docCurrency})</th>
              <th className="py-2.5 px-2 w-[4%]"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((it) => (
              <tr key={it.id} className="align-middle">
                <td className="p-2">
                  <ProductCombobox
                    products={products}
                    value={it.productName}
                    onChangeName={(name) => updateItem(it.id, { productName: name })}
                    onSelectProduct={(prod) => handleSelectProduct(it.id, prod)}
                  />
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={it.quantity || ''}
                    onChange={(e) =>
                      updateItem(it.id, { quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-sm text-right font-mono tabular-nums focus:outline-none focus:border-blue-600"
                  />
                </td>
                <td className="p-2">
                  <select
                    value={it.unit}
                    onChange={(e) =>
                      updateItem(it.id, { unit: e.target.value as ProductUnit })
                    }
                    className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-sm text-slate-800 focus:outline-none focus:border-blue-600"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={it.unitPrice || ''}
                    onChange={(e) =>
                      updateItem(it.id, { unitPrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-sm text-right font-mono tabular-nums focus:outline-none focus:border-blue-600"
                  />
                </td>
                <td className="p-2">
                  <select
                    value={it.currency}
                    onChange={(e) =>
                      updateItem(it.id, { currency: e.target.value as CurrencyCode })
                    }
                    className="w-full h-9 px-1.5 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-600"
                  >
                    <option value="TRY">TL</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={it.discountRate || ''}
                    onChange={(e) =>
                      updateItem(it.id, { discountRate: parseFloat(e.target.value) || 0 })
                    }
                    placeholder="0"
                    className="w-full h-9 px-2 bg-white border border-slate-200 rounded-md text-sm text-right font-mono tabular-nums focus:outline-none focus:border-blue-600"
                  />
                </td>
                <td className="p-2 text-right">
                  <div className="text-sm font-mono font-medium text-slate-900 tabular-nums">
                    {formatMoney(it.lineTotalInDocCurrency, docCurrency)}
                  </div>
                  {it.currency !== docCurrency && (
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                      ({formatMoney(it.lineTotal, it.currency)})
                    </div>
                  )}
                </td>
                <td className="p-2 text-center">
                  <button
                    type="button"
                    onClick={() => removeLine(it.id)}
                    aria-label="Satırı sil"
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between px-3 py-2.5 border-t border-slate-200 bg-slate-50/70">
        <button
          type="button"
          onClick={addLine}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Yeni Satır Ekle
        </button>
        <div className="text-right">
          <span className="text-xs text-slate-500 mr-2">Belge Toplamı:</span>
          <span className="text-base font-mono font-semibold text-slate-900 tabular-nums">
            {formatMoney(grandTotal, docCurrency)}
          </span>
        </div>
      </div>
    </div>
  );
};
