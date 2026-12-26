// Közös indító: saját vite-szerver (HMR nélkül) + a gépen lévő Chrome, Metal gyorsítással.
import path from 'node:path';
import fs from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

export const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export interface Session { server: ViteDevServer; browser: Browser; page: Page; base: string; log: string[]; close(): Promise<void> }

export async function open(o: { w?: number; h?: number; dpr?: number; headless?: boolean; query?: string; page?: string } = {}): Promise<Session> {
  const { w = 1600, h = 1000, dpr = 1, headless = true, query = '', page: file = '' } = o;
  const cacheDir = path.join(ROOT, 'node_modules/.vite-tools', String(process.pid));
  const server = await createServer({ root: ROOT, logLevel: 'error', cacheDir, server: { port: 5200 + Math.floor(Math.random() * 700), hmr: false, watch: null }, optimizeDeps: { include: ['three'] } });
  await server.listen();
  const base = server.resolvedUrls!.local[0], log: string[] = [];
  const browser = await puppeteer.launch({ executablePath: CHROME, headless, defaultViewport: { width: w, height: h, deviceScaleFactor: dpr }, protocolTimeout: 600000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h + 90}`] });
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) log.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => log.push(`[pageerror] ${(e as Error).stack ?? e}`));
  const close = async () => { await browser.close().catch(() => {}); await server.close().catch(() => {}); fs.rmSync(cacheDir, { recursive: true, force: true }); };
  await page.goto(`${base}${file}?${query}`, { waitUntil: 'domcontentloaded' });
  return { server, browser, page, base, log, close };
}
export async function waitReady(page: Page, timeout = 120000): Promise<void> {
  await page.waitForFunction(() => { const h = (window as any).__hev; return h && h.settled; }, { timeout, polling: 150 });
}
