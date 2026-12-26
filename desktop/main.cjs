// Mac-alkalmazás: a lefordított játékot (dist) saját app:// címről szolgálja ki, így a workerek és a fetch internet nélkül is működnek.
const { app, BrowserWindow, Menu, net, powerSaveBlocker, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..', 'dist');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
function open() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, title: 'H8 HÉV', backgroundColor: '#0b1014', show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: true },
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // külső hivatkozás (névjegy) a rendszer böngészőjében nyíljon, az ablak csak a játékot mutathatja
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://hev/')) e.preventDefault(); });
  win.on('closed', () => { win = null; });
  void win.loadURL('app://hev/index.html' + (process.env.HEV_QUERY ? `?${process.env.HEV_QUERY}` : ''));
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const u = new URL(req.url), file = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname)));
    if (u.host !== 'hev' || !file.startsWith(ROOT + path.sep)) return new Response('Nincs ilyen fájl', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'H8 HÉV', submenu: [{ role: 'about', label: 'A H8 HÉV névjegye' }, { type: 'separator' }, { role: 'hide', label: 'Elrejtés' }, { role: 'quit', label: 'Kilépés' }] },
    { label: 'Nézet', submenu: [{ role: 'togglefullscreen', label: 'Teljes képernyő' }, { role: 'reload', label: 'Játék újratöltése' }, { role: 'toggleDevTools', label: 'Fejlesztői eszközök' }] },
    { label: 'Ablak', submenu: [{ role: 'minimize', label: 'Kis méret' }, { role: 'close', label: 'Bezárás' }] },
  ]));
  powerSaveBlocker.start('prevent-display-sleep'); open();
  app.on('activate', () => { if (!win) open(); });
});
app.on('window-all-closed', () => app.quit());
