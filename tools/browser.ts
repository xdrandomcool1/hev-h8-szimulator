// Közös indító: saját vite-szerver (HMR nélkül) + a gépen lévő Chrome, Metal gyorsítással.
import path from 'node:path';
import fs from 'node:fs';
import { createServer, type ViteDevServer } from 'vite';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';

export const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export interface Session { server: ViteDevServer; browser: Browser; page: Page; base: string; log: string[]; close(): Promise<void> }

const OUT = path.join(ROOT, 'out'), alive = (f: string) => { try { process.kill(+fs.readFileSync(path.join(f, 'pid'), 'utf8'), 0); return true; } catch { return false; } };
/** Egyszerre legfeljebb két böngésző fusson, mérés (gpu-zár) alatt pedig semmi más. Az elárvult zárak maguktól feloldódnak. */
async function acquire(exclusive: boolean): Promise<() => void> {
  fs.mkdirSync(OUT, { recursive: true });
  const take = (n: string): string | null => { const f = path.join(OUT, `.lock-${n}`); if (fs.existsSync(f) && !alive(f) && Date.now() - fs.statSync(f).mtimeMs > 3000) fs.rmSync(f, { recursive: true, force: true }); try { fs.mkdirSync(f); fs.writeFileSync(path.join(f, 'pid'), String(process.pid)); return f; } catch { return null; } };
  const held: string[] = [], free = () => { for (const f of held.splice(0)) fs.rmSync(f, { recursive: true, force: true }); };
  process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => process.exit(1));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), need = async (names: string[]) => { for (;;) { for (const n of names) { const f = take(n); if (f) { held.push(f); return; } } await wait(500 + Math.random() * 500); } };
  if (exclusive) { await need(['gpu']); await need(['slot0']); await need(['slot1']); }
  else { const g = path.join(OUT, '.lock-gpu'); while (fs.existsSync(g) && alive(g)) await wait(1000); await need(['slot0', 'slot1']); }
  return free;
}

export async function open(o: { w?: number; h?: number; dpr?: number; headless?: boolean; query?: string; page?: string; /** méréshez: senki más ne használja közben a GPU-t */ exclusive?: boolean } = {}): Promise<Session> {
  if (fs.existsSync(path.join(OUT, '.pause-gpu'))) { console.error('A GPU-s képek és mérések szünetelnek (out/.pause-gpu).'); process.exit(2); }
  const { w = 1600, h = 1000, dpr = 1, headless = true, query = '', page: file = '' } = o;
  const release = await acquire(o.exclusive ?? false);
  const cacheDir = path.join(ROOT, 'node_modules/.vite-tools', String(process.pid));
  const server = await createServer({ root: ROOT, logLevel: 'error', cacheDir, server: { port: 5200 + Math.floor(Math.random() * 700), hmr: false, watch: null }, optimizeDeps: { include: ['three'] } });
  await server.listen();
  const base = server.resolvedUrls!.local[0], log: string[] = [];
  const browser = await puppeteer.launch({ executablePath: CHROME, headless, defaultViewport: { width: w, height: h, deviceScaleFactor: dpr }, protocolTimeout: 600000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h + 90}`] });
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) log.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => log.push(`[pageerror] ${(e as Error).stack ?? e}`));
  const close = async () => { await browser.close().catch(() => {}); await server.close().catch(() => {}); fs.rmSync(cacheDir, { recursive: true, force: true }); release(); };
  await page.goto(`${base}${file}?${query}`, { waitUntil: 'domcontentloaded' });
  return { server, browser, page, base, log, close };
}
export async function waitReady(page: Page, timeout = 120000): Promise<void> {
  await page.waitForFunction(() => { const h = (window as any).__hev; return h && h.settled; }, { timeout, polling: 150 });
}
/** Megvárja a játék felületét (window.__hev); modulhiba vagy elszállt indulás esetén azonnal kilép, nem vár az időkorlátig. */
export async function waitHev(S: Session, timeout = 180000): Promise<void> {
  const t = Date.now();
  for (;;) {
    if (await S.page.evaluate(() => !!(window as any).__hev).catch(() => false)) return;
    const bad = S.log.find((l) => /status of 500|\[pageerror\]|Failed to fetch dynamically|does not provide an export/.test(l)) ?? (await S.page.evaluate(() => document.getElementById('ui')?.textContent?.startsWith('Indítási hiba') ? document.getElementById('ui')!.textContent : null).catch(() => null));
    if (bad) { await new Promise((r) => setTimeout(r, 1500)); if (!(await S.page.evaluate(() => !!(window as any).__hev).catch(() => false))) throw new Error('A játék nem indult el: ' + bad); return; }
    if (Date.now() - t > timeout) throw new Error('A játék nem indult el az időkorláton belül'); await new Promise((r) => setTimeout(r, 200));
  }
}
