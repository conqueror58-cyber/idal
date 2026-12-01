import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Account, AccountType, CurrencyCode } from '../types';
import { todayISO } from '../utils/currency';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (account: Omit<Account, 'id' | 'createdAt'>, existingId?: string) => void;
  editingAccount?: Account | null;
  initialName?: string;
  nextCode: string;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  onSave,
  editingAccount,
  initialName = '',
  nextCode,
}) => {
  const [code, setCode] = useState(nextCode);
  const [name, setName] = useState(initialName);
  const [type, setType] = useState<AccountType>('musteri');
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>('TRY');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      setCode(editingAccount.code);
      setName(editingAccount.name);
      setType(editingAccount.type);
      setBaseCurrency(editingAccount.baseCurrency);
      setOpeningBalance(String(editingAccount.openingBalance));
      setPhone(editingAccount.phone);
      setEmail(editingAccount.email);
      setAddress(editingAccount.address);
      setNote(editingAccount.note);
    } else {
      setCode(nextCode);
      setName(initialName);
      setType('musteri');
      setBaseCurrency('TRY');
      setOpeningBalance('0');
      setPhone('');
      setEmail('');
      setAddress('');
      setNote('');
    }
  }, [open, editingAccount, initialName, nextCode]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        code: code.trim() || nextCode,
        name: name.trim(),
        type,
        baseCurrency,
        openingBalance: parseFloat(openingBalance) || 0,
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        note: note.trim(),
      },
      editingAccount?.id
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            {editingAccount ? 'Cari Hesap Düzenle' : 'Yeni Cari Hesap'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cari Kodu
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-600"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cari Ünvan <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Örn: Yıldız Tekstil Ltd."
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Hesap Türü
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              >
                <option value="musteri">Müşteri (Alıcı)</option>
                <option value="tedarikci">Tedarikçi (Satıcı)</option>
                <option value="karma">Karma (Alıcı + Satıcı)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cari Para Birimi
              </label>
              <select
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value as CurrencyCode)}
                className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              >
                <option value="TRY">TL (₺)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Açılış / Devir Bakiyesi
              </label>
              <input
                type="number"
                step="any"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono text-right focus:outline-none focus:border-blue-600"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                + Borçlu (alacağımız), - Alacaklı (borcumuz)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Telefon
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0 (5xx) xxx xx xx"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-posta
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="muhasebe@firma.com"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Adres
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="İlçe / İl / Bölge"
              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Notlar
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Vade koşulu, özel anlaşma vb."
              className="w-full p-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              {editingAccount ? 'Değişiklikleri Kaydet' : 'Cariyi Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export function createNewAccountDefaults(
  partial: Omit<Account, 'id' | 'createdAt'>
): Account {
  return {
    ...partial,
    id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: todayISO(),
  };
}
