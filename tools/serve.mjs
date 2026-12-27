// A kész build (dist) kiszolgálása helyben, vite nélkül: node tools/serve.mjs [port=4180]. Csak a saját gépről érhető el.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../dist'), TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };
http.createServer((q, r) => {
  const p = path.normalize(path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname))), f = p === ROOT || p === ROOT + path.sep ? path.join(ROOT, 'index.html') : p;
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404).end('Nincs ilyen fájl'); return; }
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
}).listen(+(process.argv[2] ?? 4180), '127.0.0.1', () => console.log('http://localhost:' + (process.argv[2] ?? 4180)));
