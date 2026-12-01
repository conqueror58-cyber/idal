import React, { useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  ArrowLeftRight,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Receipt,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { AccountModal, createNewAccountDefaults } from './components/AccountModal';
import { AccountsView } from './components/AccountsView';
import { AuthScreen } from './components/AuthScreen';
import { CompanySettingsModal } from './components/CompanySettingsModal';
import { DashboardView } from './components/DashboardView';
import { OrdersView } from './components/OrdersView';
import { QuotesView } from './components/QuotesView';
import { ReceiptsView } from './components/ReceiptsView';
import { StatementView } from './components/StatementView';
import { TransactionsView } from './components/TransactionsView';
import {
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_EXCHANGE_RATES,
  SEED_ACCOUNTS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_QUOTES,
  SEED_TRANSACTIONS,
} from './data/seedData';
import { auth } from './firebase';
import {
  WorkspacePayload,
  clearAllWorkspaceCollections,
  deleteAccountDoc,
  deleteOrderDoc,
  deleteQuoteDoc,
  deleteTransactionDoc,
  ensureUserWorkspaceInitialized,
  saveAccountDoc,
  saveOrderDoc,
  saveQuoteDoc,
  saveTransactionDoc,
  saveWorkspaceMeta,
  subscribeWorkspace,
  updateOrderStatusDoc,
  updateQuoteStatusDoc,
  upsertCatalogProducts,
  writeFullWorkspaceBatch,
} from './services/firestoreSync';
import {
  Account,
  ActiveTab,
  CatalogProduct,
  CompanyProfile,
  DocumentLineItem,
  ExchangeRates,
  LedgerTransaction,
  OrderDocument,
  OrderStatus,
  QuoteDocument,
  QuoteStatus,
} from './types';
import { round2, todayISO } from './utils/currency';
import { generateNextDocNo } from './utils/ledger';

const LEGACY_STORAGE_KEY = 'hesapdefteri_state_v1';

function readLegacyLocalState(): Partial<WorkspacePayload> | undefined {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<WorkspacePayload>;
    if (parsed && Array.isArray(parsed.accounts)) {
      return parsed;
    }
  } catch {
    // ignore invalid localStorage
  }
  return undefined;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Genel Bakış', icon: LayoutDashboard },
  { id: 'transactions', label: 'Satış & Alış', icon: ArrowLeftRight },
  { id: 'accounts', label: 'Cari Hesaplar', icon: Users },
  { id: 'statement', label: 'Cari Ekstre & PDF', icon: FileText },
  { id: 'receipts', label: 'Tahsilat Makbuzu', icon: Receipt },
  { id: 'orders', label: 'Sipariş Fişleri', icon: ClipboardList },
  { id: 'quotes', label: 'Fiyat Teklifleri', icon: FileSpreadsheet },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [verificationTick, setVerificationTick] = useState(0);
  const [workspaceReady, setWorkspaceReady] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [orders, setOrders] = useState<OrderDocument[]>([]);
  const [quotes, setQuotes] = useState<QuoteDocument[]>([]);
  const [rates, setRates] = useState<ExchangeRates>(DEFAULT_EXCHANGE_RATES);
  const [company, setCompany] = useState<CompanyProfile>(DEFAULT_COMPANY_PROFILE);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [preselectAccountId, setPreselectAccountId] = useState<string | undefined>(
    undefined
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [quickAccountName, setQuickAccountName] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Exchange Rate Popover & TCMB Fetch
  const [ratePopoverOpen, setRatePopoverOpen] = useState(false);
  const [usdInput, setUsdInput] = useState(String(DEFAULT_EXCHANGE_RATES.USD));
  const [eurInput, setEurInput] = useState(String(DEFAULT_EXCHANGE_RATES.EUR));
  const [fetchingTcmb, setFetchingTcmb] = useState(false);
  const [tcmbError, setTcmbError] = useState<string | null>(null);
  const ratePopoverRef = useRef<HTMLDivElement>(null);

  // Subtle notice toast
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => setNotice(msg);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (!user) {
        setWorkspaceReady(false);
        setAccounts([]);
        setProducts([]);
        setTransactions([]);
        setOrders([]);
        setQuotes([]);
      }
    });
    return () => unsub();
  }, []);

  // Firestore Workspace Init + Realtime Subscriptions (strictly after auth & emailVerified)
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified) {
      return;
    }

    let cancelled = false;
    let unsubFirestore: (() => void) | null = null;

    async function bootWorkspace(user: User) {
      setWorkspaceReady(false);
      const legacy = readLegacyLocalState();
      await ensureUserWorkspaceInitialized(user, legacy);
      if (cancelled) return;

      unsubFirestore = subscribeWorkspace(user.uid, {
        onCompanyAndRates: (c, r) => {
          setCompany(c);
          setRates(r);
          setUsdInput(String(r.USD));
          setEurInput(String(r.EUR));
        },
        onAccounts: setAccounts,
        onProducts: setProducts,
        onTransactions: setTransactions,
        onOrders: setOrders,
        onQuotes: setQuotes,
      });

      setWorkspaceReady(true);
    }

    void bootWorkspace(currentUser);

    return () => {
      cancelled = true;
      if (unsubFirestore) unsubFirestore();
    };
  }, [authReady, currentUser, verificationTick]);

  // Notice auto-hide
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  // Outside click for rate popover
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        ratePopoverRef.current &&
        !ratePopoverRef.current.contains(e.target as Node)
      ) {
        setRatePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const fetchTcmbRates = async (options?: { silent?: boolean }) => {
    setFetchingTcmb(true);
    setTcmbError(null);
    try {
      const res = await fetch('/api/tcmb-rates');
      const data = (await res.json()) as {
        usd?: number;
        eur?: number;
        rateDate?: string;
        source?: string;
        error?: string;
      };
      if (!res.ok || !data.usd || !data.eur) {
        throw new Error(data.error || 'TCMB kurları alınamadı.');
      }
      const nextRates: ExchangeRates = {
        TRY: 1,
        USD: data.usd,
        EUR: data.eur,
        updatedAt: todayISO(),
        rateDate: data.rateDate,
        source: data.source || 'TCMB Döviz Alış',
      };
      setUsdInput(String(data.usd));
      setEurInput(String(data.eur));
      setRates(nextRates);

      if (currentUser && currentUser.emailVerified && workspaceReady) {
        await saveWorkspaceMeta(currentUser.uid, currentUser, company, nextRates);
      }

      if (!options?.silent) {
        showNotice(
          `TCMB ${data.rateDate || 'bir önceki iş günü'} Döviz Alış kurları uygulandı.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'TCMB bağlantısı başarısız.';
      if (!options?.silent) setTcmbError(msg);
    } finally {
      setFetchingTcmb(false);
    }
  };

  // Fetch TCMB previous-day ForexBuying rates once workspace is ready
  useEffect(() => {
    if (!workspaceReady) return;
    void fetchTcmbRates({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceReady]);

  const navigateTo = (tab: ActiveTab, accountId?: string) => {
    setActiveTab(tab);
    setPreselectAccountId(accountId);
    setMobileNavOpen(false);
  };

  const buildSyncedProducts = (items?: DocumentLineItem[]): CatalogProduct[] => {
    if (!items || items.length === 0) return [];
    const today = todayISO();
    const toUpsert: CatalogProduct[] = [];

    for (const item of items) {
      const cleanName = item.productName.trim();
      if (!cleanName) continue;
      const existing = products.find(
        (p) => p.name.toLocaleLowerCase('tr-TR') === cleanName.toLocaleLowerCase('tr-TR')
      );
      if (existing) {
        toUpsert.push({
          ...existing,
          unit: item.unit,
          lastPrice: item.unitPrice > 0 ? item.unitPrice : existing.lastPrice,
          currency: item.currency,
          lastUpdated: today,
        });
      } else {
        toUpsert.push({
          id: `prd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          unit: item.unit,
          lastPrice: item.unitPrice,
          currency: item.currency,
          lastUpdated: today,
        });
      }
    }
    return toUpsert;
  };

  // Account Handlers
  const nextAccountCode = `C-${String(accounts.length + 1).padStart(3, '0')}`;

  const handleSaveAccount = async (
    data: Omit<Account, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (!currentUser) return;
    if (existingId) {
      const prevAcc = accounts.find((a) => a.id === existingId);
      if (!prevAcc) return;
      await saveAccountDoc(currentUser.uid, { ...prevAcc, ...data }, false);
      showNotice('Cari hesap güncellendi.');
    } else {
      const created = createNewAccountDefaults(data);
      await saveAccountDoc(currentUser.uid, created, true);
      showNotice('Yeni cari hesap eklendi.');
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (!currentUser) return;
    await deleteAccountDoc(currentUser.uid, accountId);
    showNotice('Cari hesap silindi.');
  };

  const handleQuickCreateAccount = (initialName: string) => {
    setEditingAccount(null);
    setQuickAccountName(initialName);
    setAccountModalOpen(true);
  };

  // Transaction & Receipt Handlers
  const handleSaveTransaction = async (
    tx: LedgerTransaction,
    lineItems?: DocumentLineItem[]
  ) => {
    if (!currentUser) return;
    await saveTransactionDoc(currentUser.uid, tx);
    const toUpsert = buildSyncedProducts(lineItems);
    if (toUpsert.length > 0) {
      await upsertCatalogProducts(currentUser.uid, products, toUpsert);
    }
    showNotice(`${tx.docNo} numaralı işlem kaydedildi.`);
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (!currentUser) return;
    await deleteTransactionDoc(currentUser.uid, txId);
    showNotice('Kayıt silindi.');
  };

  // Order Handlers
  const handleSaveOrder = async (order: OrderDocument) => {
    if (!currentUser) return;
    await saveOrderDoc(currentUser.uid, order);
    const toUpsert = buildSyncedProducts(order.items);
    if (toUpsert.length > 0) {
      await upsertCatalogProducts(currentUser.uid, products, toUpsert);
    }
    showNotice(`${order.docNo} numaralı sipariş fişi kaydedildi.`);
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!currentUser) return;
    await updateOrderStatusDoc(currentUser.uid, orderId, status);
  };

  const handleConvertOrderToTransaction = async (order: OrderDocument) => {
    if (!currentUser) return;
    const acc = accounts.find((a) => a.id === order.accountId);
    if (!acc) return;
    const txType = order.direction === 'alinan' ? 'satis' : 'alis';
    const docNo = generateNextDocNo(
      txType === 'satis' ? 'SAT' : 'ALS',
      transactions.map((t) => t.docNo)
    );
    const rate =
      order.currency === acc.baseCurrency
        ? 1
        : Number(
            (
              (order.currency === 'TRY' ? 1 : rates[order.currency]) /
              (acc.baseCurrency === 'TRY' ? 1 : rates[acc.baseCurrency])
            ).toFixed(4)
          );
    const amountInAcc =
      order.currency === acc.baseCurrency
        ? order.totalAmount
        : round2(order.totalAmount * rate);

    const newTx: LedgerTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docNo,
      type: txType,
      date: todayISO(),
      accountId: order.accountId,
      currency: order.currency,
      totalAmount: order.totalAmount,
      exchangeRateToAccount: rate,
      amountInAccountCurrency: amountInAcc,
      items: order.items,
      description: `${order.docNo} siparişinden aktarıldı`,
      sourceOrderId: order.id,
      createdAt: todayISO(),
    };

    await saveTransactionDoc(currentUser.uid, newTx);
    await updateOrderStatusDoc(currentUser.uid, order.id, 'tamamlandi', newTx.id);
    showNotice(`${order.docNo} cariye ${docNo} olarak işlendi.`);
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!currentUser) return;
    await deleteOrderDoc(currentUser.uid, orderId);
    showNotice('Sipariş fişi silindi.');
  };

  // Quote Handlers
  const handleSaveQuote = async (quote: QuoteDocument) => {
    if (!currentUser) return;
    await saveQuoteDoc(currentUser.uid, quote);
    const toUpsert = buildSyncedProducts(quote.items);
    if (toUpsert.length > 0) {
      await upsertCatalogProducts(currentUser.uid, products, toUpsert);
    }
    showNotice(`${quote.docNo} numaralı fiyat teklifi kaydedildi.`);
  };

  const handleUpdateQuoteStatus = async (quoteId: string, status: QuoteStatus) => {
    if (!currentUser) return;
    await updateQuoteStatusDoc(currentUser.uid, quoteId, status);
  };

  const handleConvertQuoteToOrder = async (quote: QuoteDocument) => {
    if (!currentUser) return;
    const newOrderDocNo = generateNextDocNo(
      'SIP',
      orders.map((o) => o.docNo)
    );
    const newOrder: OrderDocument = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      docNo: newOrderDocNo,
      direction: 'alinan',
      status: 'bekliyor',
      date: todayISO(),
      deliveryDate: quote.validUntil || todayISO(),
      accountId: quote.accountId,
      currency: quote.currency,
      items: quote.items,
      totalAmount: quote.totalAmount,
      deliveryTerms: quote.deliveryTerms || '',
      paymentTerms: quote.paymentTerms || '',
      notes: quote.notes
        ? `${quote.docNo} teklifinden aktarıldı. ${quote.notes}`
        : `${quote.docNo} teklifinden aktarıldı.`,
      createdAt: todayISO(),
    };

    await saveOrderDoc(currentUser.uid, newOrder);
    await updateQuoteStatusDoc(currentUser.uid, quote.id, 'onaylandi', newOrder.id);
    showNotice(`${quote.docNo} → ${newOrderDocNo} siparişine dönüştürüldü.`);
  };

  const handleDeleteQuote = async (quoteId: string) => {
    if (!currentUser) return;
    await deleteQuoteDoc(currentUser.uid, quoteId);
    showNotice('Fiyat teklifi silindi.');
  };

  // Exchange rates update
  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const usd = parseFloat(usdInput);
    const eur = parseFloat(eurInput);
    if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(eur) || eur <= 0) {
      return;
    }
    const nextRates: ExchangeRates = {
      TRY: 1,
      USD: Number(usd.toFixed(4)),
      EUR: Number(eur.toFixed(4)),
      updatedAt: todayISO(),
      source: 'Manuel Kur',
      rateDate: undefined,
    };
    setRates(nextRates);
    setRatePopoverOpen(false);
    await saveWorkspaceMeta(currentUser.uid, currentUser, company, nextRates);
    showNotice('Döviz kurları güncellendi.');
  };

  // Backup / Reset
  const handleExportBackup = () => {
    const payload: WorkspacePayload = {
      accounts,
      products,
      transactions,
      orders,
      quotes,
      rates,
      company,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hesapdefteri_yedek_${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (jsonText: string): boolean => {
    if (!currentUser) return false;
    try {
      const parsed = JSON.parse(jsonText) as Partial<WorkspacePayload>;
      if (!parsed || !Array.isArray(parsed.accounts)) return false;
      const nextPayload: WorkspacePayload = {
        accounts: parsed.accounts,
        products: Array.isArray(parsed.products) ? parsed.products : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
        rates: parsed.rates || DEFAULT_EXCHANGE_RATES,
        company: parsed.company || DEFAULT_COMPANY_PROFILE,
      };
      void (async () => {
        await clearAllWorkspaceCollections(currentUser.uid);
        await writeFullWorkspaceBatch(currentUser.uid, currentUser, nextPayload, false);
        showNotice('Yedek verileri buluta yüklendi.');
      })();
      return true;
    } catch {
      return false;
    }
  };

  const handleResetToSample = () => {
    if (!currentUser) return;
    void (async () => {
      await clearAllWorkspaceCollections(currentUser.uid);
      await writeFullWorkspaceBatch(
        currentUser.uid,
        currentUser,
        {
          accounts: SEED_ACCOUNTS,
          products: SEED_PRODUCTS,
          transactions: SEED_TRANSACTIONS,
          orders: SEED_ORDERS,
          quotes: SEED_QUOTES,
          rates: DEFAULT_EXCHANGE_RATES,
          company: DEFAULT_COMPANY_PROFILE,
        },
        false
      );
      showNotice('Örnek başlangıç verileri geri yüklendi.');
    })();
  };

  const handleClearAllData = () => {
    if (!currentUser) return;
    void clearAllWorkspaceCollections(currentUser.uid).then(() => {
      showNotice('Tüm cari ve işlem kayıtları temizlendi.');
    });
  };

  // Auth Gates
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Oturum kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        unverifiedUser={null}
        onVerified={() => setVerificationTick((t) => t + 1)}
      />
    );
  }

  if (!currentUser.emailVerified) {
    return (
      <AuthScreen
        unverifiedUser={currentUser}
        onVerified={() => setVerificationTick((t) => t + 1)}
      />
    );
  }

  if (!workspaceReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
          <span>Çalışma alanınız hazırlanıyor...</span>
        </div>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile sidebar backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (240px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            HesapDefteri
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            {company.logoDataUrl ? (
              <img
                src={company.logoDataUrl}
                alt="Logo"
                className="w-6 h-6 object-contain rounded border border-slate-200 bg-white shrink-0"
              />
            ) : (
              <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <div className="min-w-0 text-left">
              <div className="truncate text-slate-800">{company.name}</div>
              <div className="text-[11px] text-slate-400">Logo &amp; Firma Ayarları</div>
            </div>
          </button>

          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 rounded-lg border border-slate-200/70">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-800 truncate">
                {currentUser.displayName || 'Kullanıcı'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {currentUser.email}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Çıkış Yap"
              aria-label="Çıkış Yap"
              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Menüyü aç"
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
              {currentNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Live Editable Exchange Rate Bar */}
            <div ref={ratePopoverRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setUsdInput(String(rates.USD));
                  setEurInput(String(rates.EUR));
                  setTcmbError(null);
                  setRatePopoverOpen((o) => !o);
                }}
                className="inline-flex items-center gap-2.5 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                title="Döviz kurlarını güncelle veya TCMB'den çek"
              >
                <span>USD {rates.USD.toFixed(4)} ₺</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>EUR {rates.EUR.toFixed(4)} ₺</span>
                {fetchingTcmb ? (
                  <Loader2 className="w-3 h-3 text-blue-600 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3 text-slate-400 hidden sm:inline" />
                )}
              </button>

              {ratePopoverOpen && (
                <form
                  onSubmit={handleSaveRates}
                  className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      Döviz Kurları (TL Karşılığı)
                    </div>
                    {rates.rateDate && (
                      <span className="text-[11px] font-mono text-slate-500">
                        TCMB {rates.rateDate}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={fetchingTcmb}
                    onClick={() => void fetchTcmbRates()}
                    className="w-full h-9 inline-flex items-center justify-center gap-2 px-3 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50 transition-colors"
                  >
                    {fetchingTcmb ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    TCMB 1 Gün Önceki Alış Kurunu Çek
                  </button>

                  {tcmbError && (
                    <p className="text-[11px] text-red-600">{tcmbError}</p>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        1 USD (₺)
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        value={usdInput}
                        onChange={(e) => setUsdInput(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono text-right focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        1 EUR (₺)
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        value={eurInput}
                        onChange={(e) => setEurInput(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono text-right focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-mono text-slate-400">
                      1 EUR = {(parseFloat(eurInput) / (parseFloat(usdInput) || 1)).toFixed(4)} USD
                    </span>
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                    >
                      Kuru Uygula
                    </button>
                  </div>
                </form>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingAccount(null);
                setQuickAccountName('');
                setAccountModalOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Yeni Cari
            </button>
          </div>
        </header>

        {/* Subtle Notice Banner */}
        {notice && (
          <div className="mx-4 sm:mx-6 mt-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium rounded-lg flex items-center justify-between">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-600 hover:text-emerald-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              accounts={accounts}
              transactions={transactions}
              orders={orders}
              quotes={quotes}
              rates={rates}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              accounts={accounts}
              transactions={transactions}
              products={products}
              rates={rates}
              onSaveTransaction={(tx, items) => void handleSaveTransaction(tx, items)}
              onDeleteTransaction={(id) => void handleDeleteTransaction(id)}
              onQuickCreateAccount={handleQuickCreateAccount}
            />
          )}

          {activeTab === 'accounts' && (
            <AccountsView
              accounts={accounts}
              transactions={transactions}
              rates={rates}
              onAddNew={() => {
                setEditingAccount(null);
                setQuickAccountName('');
                setAccountModalOpen(true);
              }}
              onEdit={(acc) => {
                setEditingAccount(acc);
                setQuickAccountName('');
                setAccountModalOpen(true);
              }}
              onDelete={(id) => void handleDeleteAccount(id)}
              onNavigate={navigateTo}
            />
          )}

          {activeTab === 'statement' && (
            <StatementView
              accounts={accounts}
              transactions={transactions}
              rates={rates}
              company={company}
              preselectedAccountId={preselectAccountId}
              onQuickCreateAccount={handleQuickCreateAccount}
            />
          )}

          {activeTab === 'receipts' && (
            <ReceiptsView
              accounts={accounts}
              transactions={transactions}
              rates={rates}
              company={company}
              preselectedAccountId={preselectAccountId}
              onSaveReceipt={(tx) => void handleSaveTransaction(tx)}
              onDeleteTransaction={(id) => void handleDeleteTransaction(id)}
              onQuickCreateAccount={handleQuickCreateAccount}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersView
              orders={orders}
              accounts={accounts}
              transactions={transactions}
              products={products}
              rates={rates}
              company={company}
              onSaveOrder={(o) => void handleSaveOrder(o)}
              onUpdateStatus={(id, st) => void handleUpdateOrderStatus(id, st)}
              onConvertOrderToTransaction={(o) => void handleConvertOrderToTransaction(o)}
              onDeleteOrder={(id) => void handleDeleteOrder(id)}
              onQuickCreateAccount={handleQuickCreateAccount}
            />
          )}

          {activeTab === 'quotes' && (
            <QuotesView
              quotes={quotes}
              accounts={accounts}
              transactions={transactions}
              products={products}
              rates={rates}
              company={company}
              onSaveQuote={(q) => void handleSaveQuote(q)}
              onUpdateStatus={(id, st) => void handleUpdateQuoteStatus(id, st)}
              onConvertToOrder={(q) => void handleConvertQuoteToOrder(q)}
              onDeleteQuote={(id) => void handleDeleteQuote(id)}
              onQuickCreateAccount={handleQuickCreateAccount}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        onSave={(data, id) => void handleSaveAccount(data, id)}
        editingAccount={editingAccount}
        initialName={quickAccountName}
        nextCode={nextAccountCode}
      />

      <CompanySettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        company={company}
        onSaveCompany={(nextCompany) => {
          setCompany(nextCompany);
          if (currentUser) {
            void saveWorkspaceMeta(currentUser.uid, currentUser, nextCompany, rates);
          }
        }}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetToSample={handleResetToSample}
        onClearAllData={handleClearAllData}
      />
    </div>
  );
}
