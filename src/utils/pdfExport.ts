import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Account,
  CompanyProfile,
  CurrencyCode,
  LedgerTransaction,
  OrderDocument,
  QuoteDocument,
} from '../types';
import {
  CURRENCY_META,
  PAYMENT_METHOD_LABELS,
  formatDateTR,
  formatMoney,
} from './currency';
import { StatementResult } from './ledger';

let cachedRegularBase64: string | null = null;
let cachedBoldBase64: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function createTurkishPDF(): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  if (!cachedRegularBase64 || !cachedBoldBase64) {
    const [regRes, boldRes] = await Promise.all([
      fetch('/fonts/DejaVuSans.ttf'),
      fetch('/fonts/DejaVuSans-Bold.ttf'),
    ]);
    if (!regRes.ok || !boldRes.ok) {
      throw new Error('PDF Türkçe font dosyaları yüklenemedi.');
    }
    const [regBuf, boldBuf] = await Promise.all([
      regRes.arrayBuffer(),
      boldRes.arrayBuffer(),
    ]);
    cachedRegularBase64 = arrayBufferToBase64(regBuf);
    cachedBoldBase64 = arrayBufferToBase64(boldBuf);
  }

  doc.addFileToVFS('DejaVuSans.ttf', cachedRegularBase64);
  doc.addFileToVFS('DejaVuSans-Bold.ttf', cachedBoldBase64);
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
  doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
  doc.setFont('DejaVuSans', 'normal');

  return doc;
}

function drawHeader(
  doc: jsPDF,
  company: CompanyProfile,
  docTitle: string,
  metaLines: string[]
) {
  let textStartX = 14;

  if (company.logoDataUrl) {
    try {
      const props = doc.getImageProperties(company.logoDataUrl);
      const maxW = 24;
      const maxH = 15;
      const ratio = props.width / (props.height || 1);
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      const yOffset = 13 + (maxH - drawH) / 2;
      doc.addImage(company.logoDataUrl, 'PNG', 14, yOffset, drawW, drawH);
      textStartX = 14 + drawW + 4;
    } catch {
      textStartX = 14;
    }
  }

  const maxCompanyWidth = Math.max(60, 128 - textStartX);

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(company.name, textStartX, 18, { maxWidth: maxCompanyWidth });

  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  if (company.subtitle) {
    doc.text(company.subtitle, textStartX, 23, { maxWidth: maxCompanyWidth });
  }
  if (company.phone || company.address) {
    const contactLine = [company.phone, company.address].filter(Boolean).join(' · ');
    doc.text(contactLine, textStartX, 27.5, { maxWidth: maxCompanyWidth });
  }

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(37, 99, 235);
  doc.text(docTitle, 196, 18, { align: 'right' });

  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  metaLines.forEach((line, idx) => {
    doc.text(line, 196, 24 + idx * 4.5, { align: 'right' });
  });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(14, 34, 196, 34);
}

function drawTermsBlock(
  doc: jsPDF,
  startY: number,
  deliveryTerms?: string,
  paymentTerms?: string,
  notes?: string
) {
  const rows: Array<{ label: string; value: string }> = [];
  if (deliveryTerms?.trim()) {
    rows.push({ label: 'Teslimat Süresi:', value: deliveryTerms.trim() });
  }
  if (paymentTerms?.trim()) {
    rows.push({ label: 'Ödeme Koşulu:', value: paymentTerms.trim() });
  }
  if (notes?.trim()) {
    rows.push({ label: 'Notlar:', value: notes.trim() });
  }
  if (rows.length === 0) return;

  let y = startY;
  doc.setDrawColor(226, 232, 240);
  doc.line(14, y - 3, 196, y - 3);
  doc.setFontSize(8.5);

  for (const r of rows) {
    doc.setFont('DejaVuSans', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(r.label, 14, y);
    doc.setFont('DejaVuSans', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(r.value, 148);
    doc.text(wrapped, 46, y);
    y += Math.max(1, wrapped.length) * 4.5 + 1.5;
  }
}

function balanceStatusText(balance: number): string {
  if (balance > 0.005) return 'Borçlu (Alacağımız)';
  if (balance < -0.005) return 'Alacaklı (Borcumuz)';
  return 'Bakiyesi Sıfır';
}

export async function exportStatementPDF(
  statement: StatementResult,
  company: CompanyProfile
): Promise<void> {
  const doc = await createTurkishPDF();
  const curLabel = CURRENCY_META[statement.viewCurrency].shortLabel;

  drawHeader(doc, company, 'CARİ HESAP EKSTRESİ', [
    `Dönem: ${statement.startDate ? formatDateTR(statement.startDate) : 'Başlangıç'} - ${
      statement.endDate ? formatDateTR(statement.endDate) : 'Bugün'
    }`,
    `Para Birimi: ${curLabel} (${CURRENCY_META[statement.viewCurrency].symbol})`,
    `Düzenleme: ${formatDateTR(new Date().toISOString().slice(0, 10))}`,
  ]);

  // Account info block
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, 182, 22, 2, 2, 'FD');

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`${statement.account.code} — ${statement.account.name}`, 18, 45);

  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const subParts = [
    `Cari Para Birimi: ${CURRENCY_META[statement.account.baseCurrency].shortLabel}`,
    statement.account.phone ? `Tel: ${statement.account.phone}` : '',
    statement.account.address ? statement.account.address : '',
  ].filter(Boolean);
  doc.text(subParts.join('  ·  '), 18, 51, { maxWidth: 174 });

  doc.setFont('DejaVuSans', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Dönem Sonu Bakiye: ${formatMoney(Math.abs(statement.closingBalance), statement.viewCurrency)} (${balanceStatusText(
      statement.closingBalance
    )})`,
    18,
    56.5
  );

  const tableBody = [
    [
      statement.startDate ? formatDateTR(statement.startDate) : '-',
      '-',
      'Devir',
      'Dönem Başı Devir Bakiye',
      '-',
      statement.openingBalance > 0
        ? formatMoney(statement.openingBalance, statement.viewCurrency)
        : '-',
      statement.openingBalance < 0
        ? formatMoney(Math.abs(statement.openingBalance), statement.viewCurrency)
        : '-',
      formatMoney(statement.openingBalance, statement.viewCurrency),
    ],
    ...statement.rows.map((r) => [
      formatDateTR(r.date),
      r.docNo,
      r.typeLabel,
      r.description,
      r.originalAmountText,
      r.debit > 0 ? formatMoney(r.debit, statement.viewCurrency) : '-',
      r.credit > 0 ? formatMoney(r.credit, statement.viewCurrency) : '-',
      formatMoney(r.runningBalance, statement.viewCurrency),
    ]),
  ];

  autoTable(doc, {
    startY: 65,
    head: [
      ['Tarih', 'Belge No', 'Tür', 'Açıklama', 'İşlem Tutarı', 'Borç', 'Alacak', 'Bakiye'],
    ],
    body: tableBody,
    styles: {
      font: 'DejaVuSans',
      fontSize: 7.8,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    columnStyles: {
      0: { cellWidth: 19 },
      1: { cellWidth: 24 },
      2: { cellWidth: 16 },
      3: { cellWidth: 42 },
      4: { cellWidth: 23, halign: 'right' },
      5: { cellWidth: 19, halign: 'right' },
      6: { cellWidth: 19, halign: 'right' },
      7: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, finalY, 182, 18, 2, 2, 'FD');

  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dönem Borç Toplamı: ${formatMoney(statement.totalDebit, statement.viewCurrency)}`, 18, finalY + 6.5);
  doc.text(`Dönem Alacak Toplamı: ${formatMoney(statement.totalCredit, statement.viewCurrency)}`, 18, finalY + 12.5);

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Net Bakiye: ${formatMoney(Math.abs(statement.closingBalance), statement.viewCurrency)} (${balanceStatusText(
      statement.closingBalance
    )})`,
    192,
    finalY + 10,
    { align: 'right' }
  );

  const safeName = statement.account.name
    .replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ_-]+/g, '_')
    .slice(0, 32);
  doc.save(`Ekstre_${safeName}_${statement.endDate || 'guncel'}.pdf`);
}

export async function exportReceiptPDF(
  tx: LedgerTransaction,
  account: Account,
  company: CompanyProfile
): Promise<void> {
  const doc = await createTurkishPDF();
  const title = tx.type === 'tahsilat' ? 'TAHSİLAT MAKBUZU' : 'ÖDEME MAKBUZU';

  drawHeader(doc, company, title, [
    `Makbuz No: ${tx.docNo}`,
    `Tarih: ${formatDateTR(tx.date)}`,
    `Cari Para Birimi: ${CURRENCY_META[account.baseCurrency].shortLabel}`,
  ]);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, 182, 18, 2, 2, 'FD');

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Sayın / Firma: ${account.name} (${account.code})`, 18, 45);
  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Açıklama: ${tx.description || '-'}`, 18, 51.5, { maxWidth: 174 });

  const lines = tx.paymentLines && tx.paymentLines.length > 0
    ? tx.paymentLines
    : [
        {
          id: 'single',
          method: 'nakit' as const,
          currency: tx.currency,
          amount: tx.totalAmount,
          exchangeRateToAccount: tx.exchangeRateToAccount,
          convertedAmount: tx.amountInAccountCurrency,
          referenceNo: '-',
          bankOrIssuer: '-',
          dueDate: undefined,
        },
      ];

  autoTable(doc, {
    startY: 62,
    head: [['Ödeme Yöntemi', 'Referans / Belge No', 'Vade', 'Banka / Keşideci', 'Ödenen Tutar', 'Kur', `Cari Karşılığı (${CURRENCY_META[account.baseCurrency].shortLabel})`]],
    body: lines.map((l) => [
      PAYMENT_METHOD_LABELS[l.method],
      l.referenceNo || '-',
      l.dueDate ? formatDateTR(l.dueDate) : '-',
      l.bankOrIssuer || '-',
      formatMoney(l.amount, l.currency),
      l.currency === account.baseCurrency ? '1,0000' : l.exchangeRateToAccount.toFixed(4),
      formatMoney(l.convertedAmount, account.baseCurrency),
    ]),
    styles: {
      font: 'DejaVuSans',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Toplam İşlenen Tutar: ${formatMoney(tx.amountInAccountCurrency, account.baseCurrency)}`,
    196,
    finalY,
    { align: 'right' }
  );

  // Signature area
  const sigY = finalY + 20;
  doc.setDrawColor(203, 213, 225);
  doc.line(22, sigY, 78, sigY);
  doc.line(132, sigY, 188, sigY);
  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Teslim Eden (İmza)', 50, sigY + 5, { align: 'center' });
  doc.text('Teslim Alan (İmza / Kaşe)', 160, sigY + 5, { align: 'center' });

  doc.save(`${tx.docNo}_${account.code}.pdf`);
}

export async function exportOrderPDF(
  order: OrderDocument,
  account: Account,
  company: CompanyProfile
): Promise<void> {
  const doc = await createTurkishPDF();
  const title =
    order.direction === 'alinan' ? 'ALINAN SİPARİŞ FİŞİ' : 'VERİLEN SİPARİŞ FİŞİ';

  drawHeader(doc, company, title, [
    `Sipariş No: ${order.docNo}`,
    `Sipariş Tarihi: ${formatDateTR(order.date)}`,
    `Teslim Tarihi: ${order.deliveryDate ? formatDateTR(order.deliveryDate) : '-'}`,
  ]);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, 182, 18, 2, 2, 'FD');

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Cari: ${account.name} (${account.code})`, 18, 45);
  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    [account.phone, account.address].filter(Boolean).join(' · ') || '-',
    18,
    51.5,
    { maxWidth: 174 }
  );

  autoTable(doc, {
    startY: 62,
    head: [['#', 'Ürün / Hizmet Adı', 'Miktar', 'Birim', 'Birim Fiyat', 'İsk. %', 'Tutar']],
    body: order.items.map((it, idx) => [
      String(idx + 1),
      it.productName,
      it.quantity.toLocaleString('tr-TR'),
      it.unit,
      formatMoney(it.unitPrice, it.currency),
      it.discountRate > 0 ? `%${it.discountRate}` : '-',
      formatMoney(it.lineTotalInDocCurrency, order.currency),
    ]),
    styles: {
      font: 'DejaVuSans',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 10 },
      2: { halign: 'right', cellWidth: 18 },
      3: { cellWidth: 16 },
      4: { halign: 'right', cellWidth: 28 },
      5: { halign: 'right', cellWidth: 15 },
      6: { halign: 'right', cellWidth: 30, fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Genel Toplam: ${formatMoney(order.totalAmount, order.currency)}`,
    196,
    finalY,
    { align: 'right' }
  );

  drawTermsBlock(doc, finalY + 10, order.deliveryTerms, order.paymentTerms, order.notes);

  doc.save(`${order.docNo}_${account.code}.pdf`);
}

export async function exportQuotePDF(
  quote: QuoteDocument,
  account: Account,
  company: CompanyProfile
): Promise<void> {
  const doc = await createTurkishPDF();

  drawHeader(doc, company, 'FİYAT TEKLİFİ', [
    `Teklif No: ${quote.docNo}`,
    `Teklif Tarihi: ${formatDateTR(quote.date)}`,
    `Geçerlilik: ${quote.validUntil ? formatDateTR(quote.validUntil) : '-'}`,
  ]);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 38, 182, 18, 2, 2, 'FD');

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Sayın / Firma: ${account.name}`, 18, 45);
  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    [account.phone, account.email, account.address].filter(Boolean).join(' · ') || '-',
    18,
    51.5,
    { maxWidth: 174 }
  );

  autoTable(doc, {
    startY: 62,
    head: [['#', 'Ürün / Hizmet Adı', 'Miktar', 'Birim', 'Birim Fiyat', 'İsk. %', 'Toplam']],
    body: quote.items.map((it, idx) => [
      String(idx + 1),
      it.productName,
      it.quantity.toLocaleString('tr-TR'),
      it.unit,
      formatMoney(it.unitPrice, it.currency),
      it.discountRate > 0 ? `%${it.discountRate}` : '-',
      formatMoney(it.lineTotalInDocCurrency, quote.currency),
    ]),
    styles: {
      font: 'DejaVuSans',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 10 },
      2: { halign: 'right', cellWidth: 18 },
      3: { cellWidth: 16 },
      4: { halign: 'right', cellWidth: 28 },
      5: { halign: 'right', cellWidth: 15 },
      6: { halign: 'right', cellWidth: 30, fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 7;
  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Teklif Toplamı: ${formatMoney(quote.totalAmount, quote.currency)}`,
    196,
    finalY,
    { align: 'right' }
  );

  drawTermsBlock(doc, finalY + 10, quote.deliveryTerms, quote.paymentTerms, quote.notes);

  doc.save(`${quote.docNo}_${account.code}.pdf`);
}
