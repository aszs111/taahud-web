// اختبار آلي: يفتح الموقع في Chrome، ويحمّل نموذج «تلاوة»، ويسمّعه الفاتحة بصوت الحصري، ويتحقق أنه تابعها حتى آخرها.
// الاستعمال: node scripts/test_engine.mjs <مجلد الموقع> <ملف pcm 16k s16le> <مسار chrome>
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [root, pcmFile, chrome] = process.argv.slice(2);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".css": "text/css" };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (f.endsWith("/")) f += "index.html";
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(r);
}).listen(8765);

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto("http://localhost:8765/", { waitUntil: "networkidle0" });
const pcm = fs.readFileSync(pcmFile).toString("base64");
const res = await page.evaluate(async (b64) => {
  const mod = await import("/app.js");
  const T = mod.TilawaHost;
  if (!T) return { err: "no TilawaHost export" };
  const t = await T.load("lite");
  const events = [];
  const s = t.startMemorization({ surah: 1, fromAyah: 1, toAyah: 7 }, { confirm: { after: "next-word" } });
  s.subscribe((e) => events.push(e));
  const bin = atob(b64); const n = bin.length >> 1; const f = new Float32Array(n);
  for (let i = 0; i < n; i++) { let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (v >= 0x8000) v -= 0x10000; f[i] = v / 32768; }
  for (let i = 0; i < n; i += 1600) s.pushAudio(f.subarray(i, i + 1600), 16000);
  await s.end();
  const pos = events.filter((e) => e.type === "position" && e.state === "locked" && e.observed[0]);
  const last = pos.at(-1);
  return { tier: t.model.tier, backend: t.model.backend, positions: pos.length, last: last && last.observed[0].word,
    mistakes: s.mistakes().map((m) => [m.errorClass, m.location]) };
}, pcm);
console.log(JSON.stringify(res));
await browser.close(); server.close();
if (!res.last || res.last.ayah !== 7) { console.error("FAIL"); process.exit(1); }
console.log("PASS");
