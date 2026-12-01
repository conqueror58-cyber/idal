import { User } from 'firebase/auth';
import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_EXCHANGE_RATES,
  SEED_ACCOUNTS,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_QUOTES,
  SEED_TRANSACTIONS,
} from '../data/seedData';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  Account,
  CatalogProduct,
  CompanyProfile,
  ExchangeRates,
  LedgerTransaction,
  OrderDocument,
  OrderStatus,
  QuoteDocument,
  QuoteStatus,
} from '../types';

export interface WorkspacePayload {
  accounts: Account[];
  products: CatalogProduct[];
  transactions: LedgerTransaction[];
  orders: OrderDocument[];
  quotes: QuoteDocument[];
  rates: ExchangeRates;
  company: CompanyProfile;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeLineItems(items?: OrderDocument['items']) {
  if (!items) return undefined;
  return items.slice(0, 50).map((it) => ({ ...it }));
}

function sanitizePaymentLines(lines?: LedgerTransaction['paymentLines']) {
  if (!lines) return undefined;
  return lines.slice(0, 20).map((l) => stripUndefined({ ...l }));
}

function workspaceDocPayload(
  uid: string,
  user: User,
  company: CompanyProfile,
  rates: ExchangeRates,
  isCreate: boolean
) {
  const payload: Record<string, unknown> = {
    email: (user.email || '').slice(0, 200),
    displayName: (user.displayName || '').slice(0, 120),
    companyName: (company.name || DEFAULT_COMPANY_PROFILE.name).slice(0, 160),
    companySubtitle: (company.subtitle || '').slice(0, 200),
    companyPhone: (company.phone || '').slice(0, 60),
    companyAddress: (company.address || '').slice(0, 300),
    ratesUsd: rates.USD,
    ratesEur: rates.EUR,
    ratesUpdatedAt: (rates.updatedAt || '').slice(0, 20),
    updatedAt: serverTimestamp(),
  };

  if (company.logoDataUrl && company.logoDataUrl.length <= 300000) {
    payload.logoDataUrl = company.logoDataUrl;
  } else {
    payload.logoDataUrl = '';
  }

  payload.ratesDate = (rates.rateDate || '').slice(0, 20);
  payload.ratesSource = (rates.source || '').slice(0, 80);

  if (isCreate) {
    payload.uid = uid;
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function buildAccountDoc(uid: string, acc: Account, isCreate: boolean) {
  const data: Record<string, unknown> = {
    code: acc.code.slice(0, 40),
    name: acc.name.slice(0, 160),
    type: acc.type,
    baseCurrency: acc.baseCurrency,
    openingBalance: acc.openingBalance,
    phone: (acc.phone || '').slice(0, 60),
    email: (acc.email || '').slice(0, 160),
    address: (acc.address || '').slice(0, 300),
    note: (acc.note || '').slice(0, 500),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    data.ownerId = uid;
    data.createdDate = (acc.createdAt || '').slice(0, 20);
    data.createdAt = serverTimestamp();
  }
  return data;
}

function buildProductDoc(uid: string, prod: CatalogProduct, isCreate: boolean) {
  const data: Record<string, unknown> = {
    name: prod.name.slice(0, 200),
    unit: prod.unit,
    lastPrice: prod.lastPrice,
    currency: prod.currency,
    lastUpdated: (prod.lastUpdated || '').slice(0, 20),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    data.ownerId = uid;
    data.createdAt = serverTimestamp();
  }
  return data;
}

function buildTransactionDoc(uid: string, tx: LedgerTransaction) {
  return stripUndefined({
    ownerId: uid,
    docNo: tx.docNo.slice(0, 60),
    type: tx.type,
    date: tx.date.slice(0, 20),
    accountId: tx.accountId,
    currency: tx.currency,
    totalAmount: tx.totalAmount,
    exchangeRateToAccount: tx.exchangeRateToAccount,
    amountInAccountCurrency: tx.amountInAccountCurrency,
    items: sanitizeLineItems(tx.items),
    paymentLines: sanitizePaymentLines(tx.paymentLines),
    description: (tx.description || '').slice(0, 500),
    sourceOrderId: tx.sourceOrderId ? tx.sourceOrderId.slice(0, 128) : undefined,
    createdDate: (tx.createdAt || '').slice(0, 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function buildOrderDoc(uid: string, order: OrderDocument) {
  return stripUndefined({
    ownerId: uid,
    docNo: order.docNo.slice(0, 60),
    direction: order.direction,
    status: order.status,
    date: order.date.slice(0, 20),
    deliveryDate: (order.deliveryDate || '').slice(0, 20),
    accountId: order.accountId,
    currency: order.currency,
    items: sanitizeLineItems(order.items) || [],
    totalAmount: order.totalAmount,
    deliveryTerms: (order.deliveryTerms || '').slice(0, 300),
    paymentTerms: (order.paymentTerms || '').slice(0, 300),
    notes: (order.notes || '').slice(0, 500),
    convertedTransactionId: order.convertedTransactionId
      ? order.convertedTransactionId.slice(0, 128)
      : undefined,
    createdDate: (order.createdAt || '').slice(0, 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function buildQuoteDoc(uid: string, quote: QuoteDocument) {
  return stripUndefined({
    ownerId: uid,
    docNo: quote.docNo.slice(0, 60),
    date: quote.date.slice(0, 20),
    validUntil: (quote.validUntil || '').slice(0, 20),
    accountId: quote.accountId,
    currency: quote.currency,
    items: sanitizeLineItems(quote.items) || [],
    totalAmount: quote.totalAmount,
    deliveryTerms: (quote.deliveryTerms || '').slice(0, 300),
    paymentTerms: (quote.paymentTerms || '').slice(0, 300),
    notes: (quote.notes || '').slice(0, 500),
    status: quote.status,
    convertedOrderId: quote.convertedOrderId
      ? quote.convertedOrderId.slice(0, 128)
      : undefined,
    createdDate: (quote.createdAt || '').slice(0, 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function ensureUserWorkspaceInitialized(
  user: User,
  localFallbackState?: Partial<WorkspacePayload>
): Promise<void> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (snap.exists()) return;

  const seedPayload: WorkspacePayload = {
    accounts:
      localFallbackState?.accounts && localFallbackState.accounts.length > 0
        ? localFallbackState.accounts
        : SEED_ACCOUNTS,
    products:
      localFallbackState?.products && localFallbackState.products.length > 0
        ? localFallbackState.products
        : SEED_PRODUCTS,
    transactions:
      localFallbackState?.transactions && localFallbackState.transactions.length > 0
        ? localFallbackState.transactions
        : SEED_TRANSACTIONS,
    orders:
      localFallbackState?.orders && localFallbackState.orders.length > 0
        ? localFallbackState.orders
        : SEED_ORDERS,
    quotes:
      localFallbackState?.quotes && localFallbackState.quotes.length > 0
        ? localFallbackState.quotes
        : SEED_QUOTES,
    rates: localFallbackState?.rates || DEFAULT_EXCHANGE_RATES,
    company: localFallbackState?.company || DEFAULT_COMPANY_PROFILE,
  };

  await writeFullWorkspaceBatch(uid, user, seedPayload, true);
}

export async function writeFullWorkspaceBatch(
  uid: string,
  user: User,
  payload: WorkspacePayload,
  createRoot: boolean
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);
    if (createRoot) {
      batch.set(
        userRef,
        workspaceDocPayload(uid, user, payload.company, payload.rates, true)
      );
    } else {
      batch.update(
        userRef,
        workspaceDocPayload(uid, user, payload.company, payload.rates, false)
      );
    }

    for (const acc of payload.accounts) {
      batch.set(doc(db, 'users', uid, 'accounts', acc.id), buildAccountDoc(uid, acc, true));
    }
    for (const prod of payload.products) {
      batch.set(doc(db, 'users', uid, 'products', prod.id), buildProductDoc(uid, prod, true));
    }
    for (const tx of payload.transactions) {
      batch.set(doc(db, 'users', uid, 'transactions', tx.id), buildTransactionDoc(uid, tx));
    }
    for (const ord of payload.orders) {
      batch.set(doc(db, 'users', uid, 'orders', ord.id), buildOrderDoc(uid, ord));
    }
    for (const quo of payload.quotes) {
      batch.set(doc(db, 'users', uid, 'quotes', quo.id), buildQuoteDoc(uid, quo));
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function clearAllWorkspaceCollections(uid: string): Promise<void> {
  const subcols = ['transactions', 'orders', 'quotes', 'products', 'accounts'] as const;
  for (const colName of subcols) {
    const path = `users/${uid}/${colName}`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, colName));
      if (snap.empty) continue;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }
}

export function subscribeWorkspace(
  uid: string,
  callbacks: {
    onCompanyAndRates: (company: CompanyProfile, rates: ExchangeRates) => void;
    onAccounts: (accounts: Account[]) => void;
    onProducts: (products: CatalogProduct[]) => void;
    onTransactions: (transactions: LedgerTransaction[]) => void;
    onOrders: (orders: OrderDocument[]) => void;
    onQuotes: (quotes: QuoteDocument[]) => void;
  }
): () => void {
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onCompanyAndRates(
          {
            name: String(d.companyName || DEFAULT_COMPANY_PROFILE.name),
            subtitle: String(d.companySubtitle || ''),
            phone: String(d.companyPhone || ''),
            address: String(d.companyAddress || ''),
            logoDataUrl: d.logoDataUrl ? String(d.logoDataUrl) : undefined,
          },
          {
            TRY: 1,
            USD: Number(d.ratesUsd || DEFAULT_EXCHANGE_RATES.USD),
            EUR: Number(d.ratesEur || DEFAULT_EXCHANGE_RATES.EUR),
            updatedAt: String(d.ratesUpdatedAt || DEFAULT_EXCHANGE_RATES.updatedAt),
            rateDate: d.ratesDate ? String(d.ratesDate) : undefined,
            source: d.ratesSource ? String(d.ratesSource) : undefined,
          }
        );
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'accounts'),
      (snap) => {
        const list: Account[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            code: String(d.code || ''),
            name: String(d.name || ''),
            type: d.type,
            baseCurrency: d.baseCurrency,
            openingBalance: Number(d.openingBalance || 0),
            phone: String(d.phone || ''),
            email: String(d.email || ''),
            address: String(d.address || ''),
            note: String(d.note || ''),
            createdAt: String(d.createdDate || ''),
          };
        });
        callbacks.onAccounts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/accounts`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'products'),
      (snap) => {
        const list: CatalogProduct[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            name: String(d.name || ''),
            unit: d.unit,
            lastPrice: Number(d.lastPrice || 0),
            currency: d.currency,
            lastUpdated: String(d.lastUpdated || ''),
          };
        });
        callbacks.onProducts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/products`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'transactions'),
      (snap) => {
        const list: LedgerTransaction[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            docNo: String(d.docNo || ''),
            type: d.type,
            date: String(d.date || ''),
            accountId: String(d.accountId || ''),
            currency: d.currency,
            totalAmount: Number(d.totalAmount || 0),
            exchangeRateToAccount: Number(d.exchangeRateToAccount || 1),
            amountInAccountCurrency: Number(d.amountInAccountCurrency || 0),
            items: Array.isArray(d.items) ? d.items : undefined,
            paymentLines: Array.isArray(d.paymentLines) ? d.paymentLines : undefined,
            description: String(d.description || ''),
            sourceOrderId: d.sourceOrderId ? String(d.sourceOrderId) : undefined,
            createdAt: String(d.createdDate || ''),
          };
        });
        callbacks.onTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'orders'),
      (snap) => {
        const list: OrderDocument[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            docNo: String(d.docNo || ''),
            direction: d.direction,
            status: d.status,
            date: String(d.date || ''),
            deliveryDate: String(d.deliveryDate || ''),
            accountId: String(d.accountId || ''),
            currency: d.currency,
            items: Array.isArray(d.items) ? d.items : [],
            totalAmount: Number(d.totalAmount || 0),
            deliveryTerms: String(d.deliveryTerms || ''),
            paymentTerms: String(d.paymentTerms || ''),
            notes: String(d.notes || ''),
            convertedTransactionId: d.convertedTransactionId
              ? String(d.convertedTransactionId)
              : undefined,
            createdAt: String(d.createdDate || ''),
          };
        });
        callbacks.onOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/orders`)
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'quotes'),
      (snap) => {
        const list: QuoteDocument[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            docNo: String(d.docNo || ''),
            date: String(d.date || ''),
            validUntil: String(d.validUntil || ''),
            accountId: String(d.accountId || ''),
            currency: d.currency,
            items: Array.isArray(d.items) ? d.items : [],
            totalAmount: Number(d.totalAmount || 0),
            deliveryTerms: String(d.deliveryTerms || ''),
            paymentTerms: String(d.paymentTerms || ''),
            notes: String(d.notes || ''),
            status: d.status,
            convertedOrderId: d.convertedOrderId
              ? String(d.convertedOrderId)
              : undefined,
            createdAt: String(d.createdDate || ''),
          };
        });
        callbacks.onQuotes(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/quotes`)
    )
  );

  return () => unsubs.forEach((u) => u());
}

export async function saveWorkspaceMeta(
  uid: string,
  user: User,
  company: CompanyProfile,
  rates: ExchangeRates
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, 'users', uid),
      workspaceDocPayload(uid, user, company, rates, false)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveAccountDoc(
  uid: string,
  acc: Account,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/accounts/${acc.id}`;
  try {
    const ref = doc(db, 'users', uid, 'accounts', acc.id);
    if (isNew) {
      await setDoc(ref, buildAccountDoc(uid, acc, true));
    } else {
      await updateDoc(ref, buildAccountDoc(uid, acc, false));
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteAccountDoc(uid: string, accountId: string): Promise<void> {
  const path = `users/${uid}/accounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'accounts', accountId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function upsertCatalogProducts(
  uid: string,
  existingProducts: CatalogProduct[],
  newProducts: CatalogProduct[]
): Promise<void> {
  if (newProducts.length === 0) return;
  const path = `users/${uid}/products`;
  try {
    const batch = writeBatch(db);
    const existingIds = new Set(existingProducts.map((p) => p.id));
    for (const prod of newProducts) {
      const ref = doc(db, 'users', uid, 'products', prod.id);
      if (existingIds.has(prod.id)) {
        batch.update(ref, buildProductDoc(uid, prod, false));
      } else {
        batch.set(ref, buildProductDoc(uid, prod, true));
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveTransactionDoc(
  uid: string,
  tx: LedgerTransaction
): Promise<void> {
  const path = `users/${uid}/transactions/${tx.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', tx.id), buildTransactionDoc(uid, tx));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTransactionDoc(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveOrderDoc(uid: string, order: OrderDocument): Promise<void> {
  const path = `users/${uid}/orders/${order.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'orders', order.id), buildOrderDoc(uid, order));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusDoc(
  uid: string,
  orderId: string,
  status: OrderStatus,
  convertedTransactionId?: string
): Promise<void> {
  const path = `users/${uid}/orders/${orderId}`;
  try {
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (convertedTransactionId) {
      patch.convertedTransactionId = convertedTransactionId;
    }
    await updateDoc(doc(db, 'users', uid, 'orders', orderId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteOrderDoc(uid: string, orderId: string): Promise<void> {
  const path = `users/${uid}/orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'orders', orderId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveQuoteDoc(uid: string, quote: QuoteDocument): Promise<void> {
  const path = `users/${uid}/quotes/${quote.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'quotes', quote.id), buildQuoteDoc(uid, quote));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateQuoteStatusDoc(
  uid: string,
  quoteId: string,
  status: QuoteStatus,
  convertedOrderId?: string
): Promise<void> {
  const path = `users/${uid}/quotes/${quoteId}`;
  try {
    const patch: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (convertedOrderId) {
      patch.convertedOrderId = convertedOrderId;
    }
    await updateDoc(doc(db, 'users', uid, 'quotes', quoteId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteQuoteDoc(uid: string, quoteId: string): Promise<void> {
  const path = `users/${uid}/quotes/${quoteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'quotes', quoteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
