export type CurrencyCode = 'TRY' | 'USD' | 'EUR';

export interface ExchangeRates {
  TRY: 1;
  USD: number;
  EUR: number;
  updatedAt: string;
  rateDate?: string;
  source?: string;
}

export type AccountType = 'musteri' | 'tedarikci' | 'karma';

export interface Account {
  id: string;
  code: string;
  name: string; // Cari Ünvan
  type: AccountType;
  baseCurrency: CurrencyCode;
  openingBalance: number; // + Borçlu (alacağımız), - Alacaklı (borcumuz)
  phone: string;
  email: string;
  address: string;
  note: string;
  createdAt: string;
}

export type ProductUnit = 'Adet' | 'Kg' | 'Koli' | 'Metre' | 'Paket' | 'Lt' | 'Saat' | 'Takım';

export interface CatalogProduct {
  id: string;
  name: string;
  unit: ProductUnit;
  lastPrice: number;
  currency: CurrencyCode;
  lastUpdated: string;
}

export interface DocumentLineItem {
  id: string;
  productName: string;
  unit: ProductUnit;
  quantity: number;
  unitPrice: number;
  currency: CurrencyCode;
  discountRate: number; // 0 - 100
  lineTotal: number; // in line's currency after discount
  lineTotalInDocCurrency: number; // converted to document currency
}

export type PaymentMethod = 'nakit' | 'kredi_karti' | 'havale' | 'cek' | 'senet';

export interface PaymentLine {
  id: string;
  method: PaymentMethod;
  currency: CurrencyCode;
  amount: number;
  exchangeRateToAccount: number; // 1 unit of line currency = X account.baseCurrency
  convertedAmount: number; // amount * exchangeRateToAccount in account.baseCurrency
  dueDate?: string; // Vade tarihi (özellikle çek/senet için)
  referenceNo?: string; // Çek no / Senet no / Dekont no / Slip no
  bankOrIssuer?: string; // Banka veya Keşideci / Ciro bilgisi
}

export type TransactionType = 'satis' | 'alis' | 'tahsilat' | 'odeme';

export interface LedgerTransaction {
  id: string;
  docNo: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  accountId: string;
  currency: CurrencyCode; // Primary doc currency (or account baseCurrency for mixed cross receipts)
  totalAmount: number; // Total in `currency`
  exchangeRateToAccount: number; // 1 `currency` = X `account.baseCurrency`
  amountInAccountCurrency: number; // Exact delta in `account.baseCurrency`
  items?: DocumentLineItem[];
  paymentLines?: PaymentLine[];
  description: string;
  sourceOrderId?: string;
  createdAt: string;
}

export type OrderDirection = 'alinan' | 'verilen';
export type OrderStatus = 'bekliyor' | 'hazirlaniyor' | 'tamamlandi' | 'iptal';

export interface OrderDocument {
  id: string;
  docNo: string;
  direction: OrderDirection;
  status: OrderStatus;
  date: string;
  deliveryDate: string;
  accountId: string;
  currency: CurrencyCode;
  items: DocumentLineItem[];
  totalAmount: number;
  deliveryTerms?: string;
  paymentTerms?: string;
  notes: string;
  convertedTransactionId?: string;
  createdAt: string;
}

export type QuoteStatus = 'taslak' | 'gonderildi' | 'onaylandi' | 'reddedildi';

export interface QuoteDocument {
  id: string;
  docNo: string;
  date: string;
  validUntil: string;
  accountId: string;
  currency: CurrencyCode;
  items: DocumentLineItem[];
  totalAmount: number;
  deliveryTerms?: string;
  paymentTerms?: string;
  notes: string;
  status: QuoteStatus;
  convertedOrderId?: string;
  createdAt: string;
}

export interface CompanyProfile {
  name: string;
  subtitle: string;
  phone: string;
  address: string;
  logoDataUrl?: string;
  defaultDeliveryTerms?: string;
  defaultPaymentTerms?: string;
}

export type ActiveTab =
  | 'dashboard'
  | 'transactions'
  | 'accounts'
  | 'statement'
  | 'receipts'
  | 'orders'
  | 'quotes';
