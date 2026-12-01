import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface TcmbRatesResponse {
  usd: number;
  eur: number;
  rateDate: string;
  bulletinNo: string;
  source: string;
}

function getIstanbulYesterdayAndBack(daysBackFromYesterday: number): {
  yyyyMm: string;
  ddMmYyyy: string;
  displayDate: string;
} {
  // Get today's date in Europe/Istanbul (YYYY-MM-DD)
  const istanbulTodayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const [y, m, d] = istanbulTodayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - (1 + daysBackFromYesterday));

  const yyyy = String(dt.getUTCFullYear());
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');

  return {
    yyyyMm: `${yyyy}${mm}`,
    ddMmYyyy: `${dd}${mm}${yyyy}`,
    displayDate: `${dd}.${mm}.${yyyy}`,
  };
}

function parseTcmbXml(xml: string): TcmbRatesResponse | null {
  const headerMatch = xml.match(
    /<Tarih_Date[^>]*Tarih="([^"]+)"[^>]*Bulten_No="([^"]*)"/i
  );
  const rateDate = headerMatch?.[1]?.trim() || '';
  const bulletinNo = headerMatch?.[2]?.trim() || '';

  const extractForexBuying = (code: string): number | null => {
    const blockRegex = new RegExp(
      `<Currency[^>]*CurrencyCode="${code}"[^>]*>([\\s\\S]*?)<\\/Currency>`,
      'i'
    );
    const blockMatch = xml.match(blockRegex);
    if (!blockMatch) return null;

    const unitMatch = blockMatch[1].match(/<Unit>(\d+)<\/Unit>/i);
    const buyingMatch = blockMatch[1].match(/<ForexBuying>([0-9.,]+)<\/ForexBuying>/i);
    if (!buyingMatch) return null;

    const unit = unitMatch ? parseInt(unitMatch[1], 10) || 1 : 1;
    const rawVal = parseFloat(buyingMatch[1].replace(',', '.'));
    if (!Number.isFinite(rawVal) || rawVal <= 0) return null;

    return Number((rawVal / unit).toFixed(4));
  };

  const usd = extractForexBuying('USD');
  const eur = extractForexBuying('EUR');
  if (!usd || !eur) return null;

  return {
    usd,
    eur,
    rateDate,
    bulletinNo,
    source: 'TCMB Döviz Alış',
  };
}

async function fetchTcmbPreviousDayRates(): Promise<TcmbRatesResponse> {
  // Walk backwards starting from yesterday (1 day before today in Istanbul)
  // to handle weekends and public holidays cleanly.
  for (let offset = 0; offset < 10; offset++) {
    const { yyyyMm, ddMmYyyy } = getIstanbulYesterdayAndBack(offset);
    const url = `https://www.tcmb.gov.tr/kurlar/${yyyyMm}/${ddMmYyyy}.xml`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'HesapDefteri/1.0',
          Accept: 'application/xml,text/xml,*/*',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const xml = await res.text();
        const parsed = parseTcmbXml(xml);
        if (parsed) return parsed;
      }
    } catch {
      // try previous business day
    }
  }

  // Fallback to today.xml if archive requests failed
  const fallbackRes = await fetch('https://www.tcmb.gov.tr/kurlar/today.xml', {
    headers: {
      'User-Agent': 'HesapDefteri/1.0',
      Accept: 'application/xml,text/xml,*/*',
    },
    signal: AbortSignal.timeout(6000),
  });
  if (!fallbackRes.ok) {
    throw new Error(`TCMB kur servisine ulaşılamadı (${fallbackRes.status})`);
  }
  const fallbackXml = await fallbackRes.text();
  const parsedFallback = parseTcmbXml(fallbackXml);
  if (!parsedFallback) {
    throw new Error('TCMB XML kur verisi çözümlenemedi.');
  }
  return parsedFallback;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.get('/api/tcmb-rates', async (_req: Request, res: Response) => {
    try {
      const rates = await fetchTcmbPreviousDayRates();
      res.json(rates);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'TCMB kurları alınamadı.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
