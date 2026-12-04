// Headless frame renderer: serves this folder, drives the deterministic
// renderFrame(t) in Chromium and writes numbered JPEG frames.
// usage: node render.mjs --out frames --w 1080 --h 1920 [--times 0.5,2.6] [--from 0 --to 360] [--workers 2]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1]]] : a), []));
const OUT = path.resolve(args.out || 'frames');
const Wd = +(args.w || 1080), Ht = +(args.h || 1920), FPS = +(args.fps || 30);
const workers = +(args.workers || 1);
fs.mkdirSync(OUT, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.m4a': 'audio/mp4', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

let jobs;
if (args.times) jobs = args.times.split(',').map((t, i) => ({ t: +t, name: `still_${String(i).padStart(2, '0')}_${t}.jpg` }));
else {
  const from = +(args.from || 0), to = +(args.to || 0) || null;
  jobs = { from, to };
}

async function worker(k) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: Wd, height: Ht }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[page ${k}]`, m.text()); });
  page.on('pageerror', (e) => console.log(`[pageerror ${k}]`, e.message));
  await page.goto(`http://localhost:${port}/${args.page || "index.html"}?render=1&w=${Wd}&h=${Ht}${args.msaa ? '&msaa=' + args.msaa : ''}`);
  await page.waitForFunction(() => window.SCENE_READY === true, null, { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  if (k === 0 && args.dump) {
    fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify(await page.evaluate(() => window.SCENE.events()), null, 1));
    fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(await page.evaluate(() => window.SCENE.meta()), null, 1));
  }
  if (!Array.isArray(jobs)) {
    const dur = await page.evaluate(() => window.SCENE.duration);
    const to = jobs.to || Math.round(dur * FPS);
    const list = []; for (let i = jobs.from; i < to; i++) list.push({ t: i / FPS, name: `f_${String(i).padStart(5, '0')}.jpg` });
    jobs = list;
  }
  if (args.debug) { for (const t of args.debug.split(',')) console.log(t, JSON.stringify(await page.evaluate((t) => window.SCENE.debug(+t), t))); await browser.close(); return; }
  for (let j = k; j < jobs.length; j += workers) {
    const job = jobs[j];
    const t0 = Date.now();
    const data = await page.evaluate((t) => { window.SCENE.renderFrame(t); return document.getElementById('c').toDataURL('image/jpeg', 0.94); }, job.t);
    fs.writeFileSync(path.join(OUT, job.name), Buffer.from(data.split(',')[1], 'base64'));
    if (j % 15 === k || jobs.length < 40) console.log(`w${k} ${job.name} ${Date.now() - t0}ms`);
  }
  await browser.close();
}
await Promise.all(Array.from({ length: workers }, (_, k) => worker(k)));
server.close();
