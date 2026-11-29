// شاشة المصحف: صفحات مجمع الملك فهد، والتسميع بمحرّك «تلاوة»، والاستماع.
import { createTilawa, prepareMicrophone } from "@tilawa/core/web";
import { Q, Store, Arabic, reciter, ayahUrl, tafsir, TAFSIRS, translation, translationsIndex, AYAH_COUNT, PAGE_COUNT } from "./data.js";
import { Engine, ourWord, key, HIDDEN, OK, MISSED, WRONG, HINT } from "./engine.js";
import { BASE, esc, ic, on, modal, closeModal, toast } from "./ui.js";
import { topbar, back, startTest } from "./app.js";

const D = Arabic.digits;

// ---------------------------------------------------------------- محرّك «تلاوة»
export const TilawaHost = {
  tilawa: null, loading: null, ready: false, error: "", tier: "", progress: 0, stage: "", onProgress: () => {},
  load(tier = "auto") {
    if (this.ready) return Promise.resolve(this.tilawa);
    if (this.loading) return this.loading;
    this.error = "";
    this.loading = createTilawa({
      tier,
      wasmPaths: BASE + "ort/",
      onProgress: (p) => { this.progress = p.fraction || 0; this.stage = p.stage || ""; this.onProgress(); },
    }).then((t) => { this.tilawa = t; this.ready = true; this.tier = t.model.tier || ""; return t; })
      .catch((e) => { this.error = [e.name, e.stage, e.message].filter(Boolean).join(": "); throw e; })
      .finally(() => { this.loading = null; });
    return this.loading;
  },
};

// ---------------------------------------------------------------- أصوات واهتزاز
let actx = null;
function beep(freq = 440, ms = 140, type = "sine") {
  try {
    actx = actx || new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = 0.12;
    o.connect(g); g.connect(actx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + ms / 1000); o.stop(actx.currentTime + ms / 1000);
  } catch (_) {}
}
const vib = (ms) => navigator.vibrate && navigator.vibrate(ms);

// ---------------------------------------------------------------- الحالة
let R = null;   // حالة القارئ الحالية

export function leaveReader() {
  if (!R) return;
  const r = R; R = null;
  stopAll(r, true);
  document.removeEventListener("keydown", r.keys);
}

function stopAll(r, save) {
  const sess = r.session; r.session = null;
  if (r.mic) { const m = r.mic; r.mic = null; m.stop().catch(() => {}).finally(() => { try { sess && sess.dispose(); } catch (_) {} }); }
  else if (sess) { try { sess.dispose(); } catch (_) {} }
  if (r.audio) { r.audio.pause(); }
  if (r.wake) { r.wake.release().catch(() => {}); r.wake = null; }
  if (r.activeSince) { r.elapsed += Math.round((Date.now() - r.activeSince) / 1000); r.activeSince = 0; }
  if (r.mode !== "idle" && Store.settings.sessionSound) beep(330, 160);
  r.mode = "idle";
  if (save) saveSession(r);
}

function saveSession(r) {
  if (!r.sessionStart) return;
  const recited = [...r.engine.completed];
  const m = r.scr.mode === "test" ? "test" : !recited.length && r.listened.size ? "listen" : "recite";
  Store.addSession({ start: r.sessionStart, seconds: r.elapsed, mode: m, from: r.scr.from, to: Math.min(AYAH_COUNT - 1, Math.max(r.engine.ayahId, r.playId, r.scr.from)),
    ayat: m === "listen" ? [...r.listened] : recited, words: r.engine.wordsRecited, mistakes: r.engine.mistakes });
  if (Store.settings.resumable && m === "recite") { Store.resumeId = r.engine.ayahId; Store.resumeWord = r.engine.word; Store.save(); }
  r.sessionStart = 0; r.elapsed = 0; r.engine.completed.clear(); r.listened.clear();
}

// ---------------------------------------------------------------- الرسم
export function renderReader(scr, root) {
  const s = Store.settings;
  const endId = scr.to < 0 ? AYAH_COUNT - 1 : scr.to;
  const engine = new Engine();
  engine.detectMistakes = s.detectMistakes;
  const startWord = scr.startWord || (s.resumable && scr.mode === "recite" && Store.resumeId === scr.from ? Store.resumeWord : 0);
  engine.start(scr.from, endId, scr.mode === "test" ? 1 : s.rounds, startWord);
  R = { scr, endId, engine, mode: "idle", preferred: scr.mode === "listen" ? "listen" : "recite", hide: s.hideAyat || scr.mode === "test",
    page: Q.ayat[scr.from].page, selected: -1, playId: -1, listened: new Set(), sessionStart: 0, elapsed: 0, activeSince: 0, tracking: "",
    layout: scr.mode === "test" ? 1 : s.layout };
  const r = R;

  engine.onChange = () => { if (R === r) { paintWords(r); paintControls(r); follow(r); } };
  engine.onMistake = () => { if (s.mistakeSound) beep(160, 180, "square"); if (s.mistakeHaptic) vib(80); };
  engine.onAyahDone = (id) => {
    Store.lastPos = id;
    if (s.autoMemorize && r.hide && Q.ayat[id].words.every((_, w) => engine.state(id, w) === OK)) Store.memorized[id] = 1;
  };
  engine.onFinished = () => {
    if (scr.mode === "test") { if (s.testSound) beep(660, 200); testResult(r); }
    stopAll(r, true);
    if (s.resumable) { Store.resumeId = -1; Store.save(); }
    paintControls(r);
  };

  root.innerHTML = `<div class="reader">
    ${topbar("", `${scr.mode === "test" ? `<span class="chip" style="background:var(--amber-soft);color:var(--orange)">وضع الاختبار</span>` : ""}
      <button class="iconbtn" data-act="rLayout">${ic("menu_book")}</button><button class="iconbtn" data-act="settings">${ic("settings")}</button>`)}
    <div class="rbody" id="rbody"></div>
    <div class="ctrl" id="ctrl"></div></div>`;
  root.querySelector(".top h1").id = "rtitle";
  renderBody(r);
  paintControls(r);

  // السحب لتقليب الصفحات (الصفحة التالية إلى اليسار كالمصحف)
  const body = document.getElementById("rbody");
  let x0 = null, y0 = 0;
  body.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  body.addEventListener("touchend", (e) => {
    if (x0 === null || r.layout !== 0) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(r, dx > 0 ? 1 : -1);
  });
  r.keys = (e) => { if (r.layout !== 0) return; if (e.key === "ArrowLeft") turn(r, 1); else if (e.key === "ArrowRight") turn(r, -1); };
  document.addEventListener("keydown", r.keys);

  if (scr.mode === "listen") startListen(r, scr.from);
  if (scr.mode === "test") { /* ينتظر ضغطة الزر: المتصفح يشترطها لفتح الميكروفون */ }
}

function turn(r, d) {
  const p = Math.min(PAGE_COUNT, Math.max(1, r.page + d));
  if (p === r.page) return;
  r.page = p;
  if (r.mode === "idle") Store.lastPos = Q.firstOfPage(p);
  renderBody(r);
}

function follow(r) {
  const id = r.mode === "listen" && r.playId >= 0 ? r.playId : r.engine.ayahId;
  if (r.layout === 0) {
    const p = Q.ayat[id].page;
    if (p !== r.page && r.mode !== "idle") { r.page = p; renderBody(r); }
  } else if (r.mode !== "idle") {
    const el = document.querySelector(`.acard[data-a="${id}"]`);
    if (el) { const b = el.getBoundingClientRect(), box = document.getElementById("rbody").getBoundingClientRect(); if (b.top < box.top || b.bottom > box.bottom) el.scrollIntoView({ block: "center", behavior: "smooth" }); }
  }
  const a = Q.ayat[r.layout === 0 && r.mode === "idle" ? Q.firstOfPage(r.page) : id];
  const t = document.getElementById("rtitle");
  if (t) t.innerHTML = `<div style="font-size:21px">${Q.surah(a.sura).plain}</div><div class="muted small">الجزء ${D(a.juz)} • الحزب ${D(Math.floor((a.quarter - 1) / 4) + 1)} • صفحة ${D(r.layout === 0 ? r.page : a.page)}</div>`;
}

// ---- صفحة المصحف بخطوط QPC V1
const fontsLoaded = new Map();
const loadedFace = (fam) => [...document.fonts].some((f) => f.family.replace(/["']/g, "") === fam && f.status === "loaded");
/** يحمّل خط الصفحة بقاعدة @font-face ثم يتحقق منه؛ ويعيد المحاولة مرة عند الفشل. */
function pageFont(n) {
  if (fontsLoaded.has(n)) return fontsLoaded.get(n);
  const fam = `qpc${n}`, url = `${BASE}fonts/qpc/p${String(n).padStart(3, "0")}.ttf?v=2`;
  const st = document.createElement("style");
  st.textContent = `@font-face{font-family:"${fam}";src:url("${url}") format("truetype");font-display:block}`;
  document.head.appendChild(st);
  const tryLoad = async () => {
    await document.fonts.load(`20px "${fam}"`, "\uFB51");
    if (!loadedFace(fam)) throw new Error("font");
  };
  const p = tryLoad().catch(() => new Promise((r) => setTimeout(r, 800)).then(tryLoad))
    .catch(async () => {
      // آخر محاولة: FontFace مباشرة
      const f = new FontFace(fam, `url(${url})`); await f.load(); document.fonts.add(f);
      if (!loadedFace(fam)) throw new Error("font");
    })
    .then(() => true, () => { fontsLoaded.delete(n); return false; });
  fontsLoaded.set(n, p);
  return p;
}
const fitCache = new Map();
function fit(page, w, h) {
  const k = `${page.number}:${w}:${h}`;
  if (fitCache.has(k)) return fitCache.get(k);
  const c = document.createElement("canvas").getContext("2d");
  c.font = `100px "qpc${page.number}"`;
  const space = c.measureText(" ").width;
  const nat = page.lines.map((l) => {
    if (l.type !== "t") return 0;
    const items = l.words.flatMap((x) => [x.glyph, x.marker].filter(Boolean));
    return items.reduce((n, g) => n + c.measureText(g).width, 0) + space * (items.length - 1);
  });
  const max = Math.max(1, ...nat);
  let px = (100 * w) / max;
  if (page.number <= 2 && fitCache.has("ref")) px = Math.min(px, fitCache.get("ref"));
  px = Math.min(px * 0.97, h / 15 / 1.72);
  const res = { px, just: nat.map((n) => n >= max * 0.8 && page.number > 2) };
  if (page.number === 3) fitCache.set("ref", res.px);
  fitCache.set(k, res);
  return res;
}

async function renderBody(r) {
  const body = document.getElementById("rbody");
  if (!body) return;
  if (r.layout === 0) {
    const n = r.page, page = Q.pages[n - 1];
    body.innerHTML = `<div class="mpage" id="mpage"><div style="display:grid;place-items:center;height:100%"><div class="spinner"></div></div></div>`;
    const [okFont] = await Promise.all([pageFont(n), n <= 2 ? pageFont(3) : true]);
    if (R !== r || r.page !== n) return;
    const box = document.getElementById("mpage");
    const w = box.clientWidth - 24, h = box.clientHeight - 34;
    if (n <= 2 && !fitCache.has("ref")) fit(Q.pages[2], w, h);
    const f = okFont ? fit(page, w, h) : { px: Math.min(w / 14, h / 15 / 1.72), just: page.lines.map(() => false) };
    const lh = f.px * 1.72;
    const gl = (wd) => okFont ? wd.glyph : wd.ours.map((i) => Q.ayat[wd.ayahId].words[i]).join(" ");
    const mk = (wd) => okFont ? wd.marker : "\u06DD" + D(Q.ayat[wd.ayahId].aya);
    let html = "";
    page.lines.forEach((l, i) => {
      if (l.type === "h") html += `<div class="mline center" style="height:${lh}px"><div class="mhead" style="height:${lh * 0.82}px"><div style="line-height:${lh * 0.82 - 10}px">سُورَةُ ${esc(Q.surah(l.sura).nameAr)}</div></div></div>`;
      else if (l.type === "b") html += `<div class="mline center" style="height:${lh}px;font-family:QPCBSML;font-size:${f.px * 1.05}px;direction:ltr">${esc(l.glyph)}</div>`;
      else {
        html += `<div class="mline ${f.just[i] ? "just" : "center"}" style="height:${lh}px;font-family:${okFont ? `'qpc${n}'` : "Hafs"};font-size:${okFont ? f.px : f.px * 0.62}px;${f.just[i] ? "" : `gap:${f.px * 0.25}px`}">`;
        for (const w of l.words) {
          if (w.glyph) html += `<span class="mw" data-a="${w.ayahId}" data-w="${w.ours.join(",")}">${esc(gl(w))}</span>`;
          if (w.marker && !Store.settings.hideAyahNumbers) html += `<span class="mk" data-a="${w.ayahId}">${esc(mk(w))}</span>`;
        }
        html += "</div>";
      }
    });
    box.innerHTML = html + `<div class="pnum">${D(n)}</div>`;
    const stroke = (Q.stroke[n - 1] || 0) + 0.004;
    box.style.webkitTextStroke = okFont ? `${(stroke * f.px).toFixed(2)}px currentColor` : "";
  } else {
    // نص قرآني أو ترجمة
    const first = Q.firstOfSurah(Q.ayat[r.scr.from].sura);
    const last = Math.min(AYAH_COUNT - 1, Math.max(r.endId, r.engine.ayahId, first + 40));
    const fs = 24 * Store.settings.fontScale;
    let html = `<div class="alist" id="alist">`;
    for (let id = first; id <= last; id++) {
      const a = Q.ayat[id];
      if (a.aya === 1) html += `<div class="mhead" style="margin:8px 0"><div>سُورَةُ ${esc(Q.surah(a.sura).nameAr)}</div></div>`;
      html += `<div class="acard" data-a="${id}"><div class="muted small">${Q.label(id)}</div><div class="q" style="font-size:${fs}px">` +
        a.words.map((w, i) => `<span class="tw mw" data-a="${id}" data-w="${i}">${esc(w)}</span>`).join(" ") +
        (Store.settings.hideAyahNumbers ? "" : ` <span class="anum mk" data-a="${id}">${D(a.aya)}</span>`) + `</div>` +
        (r.layout === 2 && r.scr.mode !== "test" ? `<div class="tr" data-tr="${id}">…</div>` : "") + `</div>`;
    }
    body.innerHTML = html + "</div>";
    if (r.layout === 2) fillTranslation(r);
  }
  paintWords(r);
  follow(r);
}

async function fillTranslation(r) {
  const k = Store.settings.translation;
  const els = document.querySelectorAll("[data-tr]");
  if (!k) { els.forEach((e) => (e.textContent = "اختر ترجمة من الإعدادات ← التنزيلات ← ترجمة")); return; }
  try {
    const m = await translation(k);
    const info = (await translationsIndex(BASE)).find((t) => t.key === k);
    els.forEach((e) => { e.textContent = m.get(+e.dataset.tr) || ""; e.dir = info && info.rtl ? "rtl" : "ltr"; });
  } catch (_) { els.forEach((e) => (e.textContent = "تعذّر تحميل الترجمة")); }
}

/** يحدّث ألوان الكلمات حسب حالة التسميع. */
function paintWords(r) {
  const e = r.engine, s = Store.settings;
  const active = r.mode === "recite";
  const hide = r.hide && r.mode !== "listen";
  document.querySelectorAll("#rbody .mw").forEach((el) => {
    const id = +el.dataset.a, ws = el.dataset.w ? el.dataset.w.split(",").map(Number) : [];
    let st = OK;
    if (ws.length) {
      let hidden = false, hint = false, missed = false, wrong = false;
      for (const w of ws) { const x = e.state(id, w); if (x === WRONG) wrong = true; else if (x === MISSED) missed = true; else if (x === HINT) hint = true; else if (x === HIDDEN) hidden = true; }
      st = wrong ? WRONG : missed ? MISSED : hint ? HINT : hidden ? HIDDEN : OK;
    }
    const cur = active && !e.finished && e.ayahId === id && ws.includes(e.word);
    const past = s.pastMistakes && !hide && st === HIDDEN && ws.some((w) => Store.mistakeCount(id, w) > 0);
    el.className = "mw" + (el.classList.contains("tw") ? " tw" : "") +
      (hide && st === HIDDEN ? " s-hidden" : "") + (st === WRONG ? " s-wrong" : "") + (st === MISSED ? " s-missed" : "") + (st === HINT ? " s-hint" : "") +
      (cur ? " s-cur" : "") + (id === r.playId && r.mode === "listen" ? " s-play" : "") + (id === r.selected ? " s-sel" : "") + (past ? " s-past" : "");
  });
  document.querySelectorAll("#rbody .mk").forEach((el) => {
    const id = +el.dataset.a;
    el.classList.toggle("s-play", id === r.playId && r.mode === "listen");
    el.classList.toggle("s-sel", id === r.selected);
  });
}

function paintControls(r) {
  const c = document.getElementById("ctrl");
  if (!c) return;
  const e = r.engine, s = Store.settings;
  const cur = r.mode === "listen" && r.playId >= 0 ? r.playId : e.ayahId;
  const total = Math.max(1, r.endId - e.from + 1);
  const done = Math.min(total, Math.max(0, cur - e.from));
  const status = r.mode === "recite" ? ({ locked: "أسمعك…", ambiguous: "أتحقّق من الموضع…", lost: "لم أتعرّف على الموضع" }[r.tracking] || "ابدأ التلاوة") : "";
  const mainIcon = r.mode === "recite" ? "pause" : r.mode === "listen" ? (r.audio && !r.audio.paused ? "pause" : "play_arrow") : r.preferred === "listen" ? "headphones" : "mic";
  const fa = Q.ayat[e.from], ta = Q.ayat[r.endId];
  c.innerHTML = `<div class="meta"><span class="grow">الجولة: ${D(r.mode === "listen" ? r.round || 1 : e.round)} من ${D(r.mode === "listen" ? s.rounds : e.rounds)}</span>
    <span>${r.scr.to < 0 ? `من ${Q.surah(fa.sura).plain} ${D(fa.aya)}` : `${Q.surah(fa.sura).plain} ${D(fa.aya)} - ${fa.sura === ta.sura ? D(ta.aya) : Q.surah(ta.sura).plain + " " + D(ta.aya)}`}</span></div>
  <div class="prog ${e.mistakes ? "err" : ""}"><i style="width:${(done / total) * 100}%"></i></div>
  <div class="row" style="margin-top:8px">
    <div class="grow">
      <div class="badges"><span class="cnt" style="background:var(--red-soft);color:var(--red)">${ic("warning")}${D(e.mistakes)}</span>
        <span class="cnt" style="background:var(--amber-soft);color:var(--orange)">${ic("local_fire_department")}${D(e.streak)}</span><span class="muted small">${status}</span></div>
      <div class="row" style="gap:4px;margin-top:6px">
        <button class="sbtn" data-act="rRestart">${ic("skip_previous")}</button>
        <button class="sbtn" data-act="rHide">${ic(r.hide ? "visibility_off" : "visibility")}</button>
        <button class="sbtn" data-act="rPrev">${ic("fast_forward")}</button>
        <button class="sbtn" data-act="rNext">${ic("fast_rewind")}</button>
        ${r.mode === "recite" ? `<button class="sbtn" data-act="rHint">${ic("tips_and_updates")}</button>` : ""}
      </div>
    </div>
    ${r.mode !== "idle" ? `<button class="stop" data-act="rStop">${ic("stop")}</button>` : ""}
    <button class="main" id="mainbtn">${ic(mainIcon, "fill")}</button>
  </div>
  <div class="hintline">اضغط مطولًا على الزر الأخضر للتبديل بين التلاوة والاستماع</div>`;
  const btn = document.getElementById("mainbtn");
  let t = 0, long = false;
  btn.onpointerdown = () => { long = false; t = setTimeout(() => { long = true; vib(30); switchMode(r); }, 550); };
  btn.onpointerup = () => clearTimeout(t);
  btn.onpointerleave = () => clearTimeout(t);
  btn.oncontextmenu = (ev) => ev.preventDefault();
  btn.onclick = () => { if (long) return; mainAction(r); };
}

function mainAction(r) {
  if (r.mode === "idle") { if (r.preferred === "listen") startListen(r, r.engine.ayahId); else startRecite(r); }
  else if (r.mode === "listen") { if (r.audio.paused) r.audio.play(); else r.audio.pause(); paintControls(r); }
  else { stopAll(r, false); paintControls(r); paintWords(r); }
}
function switchMode(r) {
  r.preferred = r.preferred === "listen" ? "recite" : "listen";
  toast(r.preferred === "listen" ? "الاستماع" : "التلاوة", 1200);
  if (r.mode !== "idle") { stopAll(r, false); if (r.preferred === "listen") startListen(r, r.engine.ayahId); else startRecite(r); }
  else paintControls(r);
}

on("rStop", () => { if (R) { stopAll(R, true); paintControls(R); paintWords(R); } });
on("rHide", () => { if (R) { R.hide = !R.hide; paintWords(R); paintControls(R); } });
on("rRestart", () => { if (!R) return; const r = R; r.engine.start(r.scr.from, r.endId, Store.settings.rounds); if (r.mode === "listen") startListen(r, r.scr.from); renderBody(r); });
on("rPrev", () => { if (!R) return; const r = R, t = Math.max(0, r.engine.ayahId - 1); r.engine.jumpTo(t); restartListening(r, t); });
on("rNext", () => { if (!R) return; const r = R, t = Math.min(AYAH_COUNT - 1, r.engine.ayahId + 1); r.engine.jumpTo(t); restartListening(r, t); });
on("rHint", () => R && R.engine.hint());
on("rLayout", () => { if (!R) return; const r = R; r.layout = (r.layout + 1) % 3; Store.set({ layout: r.layout }); renderBody(r); });

function restartListening(r, id) {
  if (r.mode === "listen") startListen(r, id);
  else if (r.mode === "recite") { stopAll(r, false); startRecite(r); }
}

// ---- النقر على الكلمات
document.addEventListener("click", (ev) => {
  if (!R) return;
  const el = ev.target.closest("#rbody .mw, #rbody .mk");
  if (!el) return;
  const id = +el.dataset.a;
  if (R.mode === "listen") { R.engine.jumpTo(id); startListen(R, id); }
  else if (R.mode === "idle") { R.selected = id; paintWords(R); ayahSheet(R, id); }
});

// ---------------------------------------------------------------- التسميع
async function startRecite(r) {
  // يجب فتح الميكروفون أثناء الضغطة (iOS)، قبل أي انتظار
  let prepared = null;
  try { prepared = prepareMicrophone(); } catch (_) {}
  if (r.audio) r.audio.pause();
  if (r.engine.finished) r.engine.start(r.scr.from, r.endId, Store.settings.rounds);
  let dlg = null;
  if (!TilawaHost.ready) {
    dlg = modal(`<h3>تجهيز محرّك «تلاوة»</h3><p>يُنزَّل نموذج التسميع مرة واحدة (٢٥–٦٨ ميغابايت)، ثم يعمل دون إنترنت على جهازك.</p>
      <div class="bar"><i id="mdlbar" style="width:0%"></i></div><div class="muted small" id="mdltxt">جارٍ التحميل</div>`, { center: true });
    TilawaHost.onProgress = () => {
      const b = document.getElementById("mdlbar"), t = document.getElementById("mdltxt");
      if (b) b.style.width = TilawaHost.progress * 100 + "%";
      if (t) t.textContent = ({ model: "تنزيل النموذج", warmup: "تهيئة النموذج", reference: "تحميل المرجع" }[TilawaHost.stage] || "جارٍ التحميل") + " " + D(Math.round(TilawaHost.progress * 100)) + "٪";
    };
  }
  let tilawa;
  try { tilawa = await TilawaHost.load(Store.settings.tilawaTier); }
  catch (e) {
    prepared && prepared.release();
    if (dlg) dlg.innerHTML = `<button class="x" data-act="closeModal">${ic("close")}</button><h3>تعذّر تحميل النموذج</h3><p class="red">تحقّق من الاتصال بالإنترنت ثم أعد المحاولة.</p><div class="muted small">${esc(TilawaHost.error)}</div>`;
    return;
  }
  if (dlg) closeModal();
  if (R !== r) { prepared && prepared.release(); return; }
  const e = r.engine;
  const a = Q.ayat[e.ayahId], b = Q.ayat[e.to];
  const session = a.sura === b.sura
    ? tilawa.startMemorization({ surah: a.sura, fromAyah: a.aya, toAyah: b.aya }, { confirm: { after: "next-word" } })
    : tilawa.startFreeRecitation();
  r.session = session;
  session.subscribe((ev) => {
    if (R !== r || r.session !== session) return;
    if (ev.type === "position") {
      r.tracking = ev.state;
      const o = ev.observed && ev.observed[0];
      if ((ev.state === "locked" || ev.state === "ambiguous") && o) {
        const w = o.word;
        e.position(Q.find(w.surah, w.ayah).id, ourWord(w.surah, w.ayah, w.word));
      } else paintControls(r);
    } else if (ev.type === "checker" && ev.location) {
      const l = ev.location;
      e.mistake(ev.state, ev.errorClass, Q.find(l.surah, l.ayah).id, ourWord(l.surah, l.ayah, Math.max(1, l.word)));
    }
  });
  try {
    r.mic = await tilawa.listen(session, prepared ? { prepared } : {});
  } catch (err) {
    r.session = null; try { session.dispose(); } catch (_) {}
    const why = { denied: "اسمح للموقع باستعمال الميكروفون من إعدادات المتصفح.", unavailable: "لا يوجد ميكروفون متاح.", "insecure-context": "يحتاج الميكروفون اتصالًا آمنًا (https)." }[err.reason] || String(err.message || err);
    toast(why, 4000);
    return;
  }
  if (!r.sessionStart) r.sessionStart = Date.now();
  r.activeSince = Date.now();
  r.mode = "recite"; r.tracking = "acquiring";
  if (Store.settings.sessionSound) beep(523, 120);
  if (Store.settings.keepAwake && navigator.wakeLock) navigator.wakeLock.request("screen").then((w) => (r.wake = w)).catch(() => {});
  paintControls(r); paintWords(r);
}

// ---------------------------------------------------------------- الاستماع
function startListen(r, from) {
  if (r.mic || r.session) { const m = r.mic; r.mic = null; m && m.stop().catch(() => {}); r.session = null; }
  const s = Store.settings, rec = reciter(s.reciter);
  const list = [];
  for (let round = 1; round <= Math.max(1, s.rounds); round++) for (let id = from; id <= r.endId; id++) for (let k = 0; k < Math.max(1, s.repeatAyah); k++) list.push([id, round]);
  r.queue = list; r.qi = 0;
  if (!r.audio) {
    r.audio = new Audio();
    r.audio.onended = () => { if (R !== r) return; r.qi++; playIdx(r); };
    r.audio.onerror = () => { if (R === r && r.mode === "listen") toast("تعذّر تشغيل التلاوة — تحقّق من الاتصال أو جرّب قارئًا آخر", 3500); };
    r.audio.onplay = r.audio.onpause = () => R === r && paintControls(r);
  }
  r.rec = rec;
  if (!r.sessionStart) r.sessionStart = Date.now();
  r.activeSince = Date.now();
  r.mode = "listen";
  playIdx(r);
}
function playIdx(r) {
  if (r.qi >= r.queue.length) { stopAll(r, true); r.playId = -1; paintControls(r); paintWords(r); return; }
  const [id, round] = r.queue[r.qi];
  r.playId = id; r.round = round; r.listened.add(id); Store.lastPos = id;
  r.audio.src = ayahUrl(r.rec, Q.ayat[id]);
  r.audio.playbackRate = Store.settings.speed;
  r.audio.play().catch(() => {});
  const nx = r.queue[r.qi + 1];
  if (nx) { const pre = new Audio(); pre.preload = "auto"; pre.src = ayahUrl(r.rec, Q.ayat[nx[0]]); }
  paintWords(r); paintControls(r); follow(r);
}

// ---------------------------------------------------------------- نافذة الآية
function ayahSheet(r, id) {
  const a = Q.ayat[id], s = Store.settings;
  const shareText = `${a.text} ﴿${D(a.aya)}﴾\n[${Q.surah(a.sura).plain}: ${D(a.aya)}]`;
  const sheet = modal(`<h3>${Q.surah(a.sura).plain} • الآية ${D(a.aya)} • صفحة ${D(a.page)}</h3>
    <div style="font-family:Hafs;font-size:22px;line-height:2;text-align:justify;max-height:200px;overflow:auto">${esc(a.text)} ${D(a.aya)}</div>
    <div class="acts">
      <button data-act="aRec">${ic("mic")}سمّع من هنا</button><button data-act="aLis">${ic("headphones")}استمع من هنا</button>
      <button data-act="aTaf">${ic("menu_book")}التفسير</button><button data-act="aTr">${ic("translate")}الترجمة</button>
      <button data-act="aShare">${ic("share")}مشاركة</button><button data-act="aCopy">${ic("content_copy")}نسخ</button>
      <button data-act="aMem">${ic(Store.memorized[id] ? "bookmark" : "bookmark_border")}${Store.memorized[id] ? "إزالة من المحفوظ" : "محفوظة"}</button>
    </div><div id="aPanel"></div>`, { onClose: () => { if (R === r) { r.selected = -1; paintWords(r); } } });
  sheet.dataset.id = id;
  sheet._share = shareText;
}
const sheetId = () => +document.querySelector(".sheet").dataset.id;
on("aRec", () => { const id = sheetId(), r = R; closeModal(); r.engine.jumpTo(id); if (id > r.endId) r.endId = r.engine.to; startRecite(r); });
on("aLis", () => { const id = sheetId(), r = R; closeModal(); r.engine.jumpTo(id); startListen(r, id); });
on("aShare", () => { const t = document.querySelector(".sheet")._share; Store.shares++; Store.save(); navigator.share ? navigator.share({ text: t }).catch(() => {}) : (navigator.clipboard.writeText(t), toast("نُسخ النص")); });
on("aCopy", () => { navigator.clipboard.writeText(document.querySelector(".sheet")._share); toast("نُسخ النص"); });
on("aMem", () => { const id = sheetId(); Store.setMemorized(id, id, !Store.memorized[id]); closeModal(); });
let tafSlug = null;
async function showTafsir(slug) {
  const id = sheetId(), p = document.getElementById("aPanel");
  tafSlug = slug;
  p.innerHTML = `<div class="pills" style="padding:8px 0">${TAFSIRS.map((t) => `<button class="gpill ${t.slug === slug ? "on" : ""}" data-act="aTafS" data-s="${t.slug}">${t.name}</button>`).join("")}</div>
    <div class="tbox"><div class="spinner"></div></div>`;
  let txt;
  try { txt = (await tafsir(slug, Q.ayat[id])) || "لا يوجد تفسير مستقل لهذه الآية في هذا الكتاب."; } catch (_) { txt = "تعذّر تحميل التفسير — تحقّق من الاتصال"; }
  if (tafSlug === slug && document.getElementById("aPanel")) p.querySelector(".tbox").textContent = txt;
}
on("aTaf", () => showTafsir(Store.settings.tafsir));
on("aTafS", (el) => showTafsir(el.dataset.s));
on("aTr", async () => {
  const id = sheetId(), p = document.getElementById("aPanel"), k = Store.settings.translation;
  if (!k) { p.innerHTML = `<div class="tbox">لم تختر ترجمة بعد. اختر من الإعدادات ← التنزيلات ← ترجمة.</div>`; return; }
  p.innerHTML = `<div class="tbox"><div class="spinner"></div></div>`;
  try { const m = await translation(k); p.querySelector(".tbox").textContent = m.get(id) || ""; } catch (_) { p.querySelector(".tbox").textContent = "تعذّر تحميل الترجمة"; }
});

function testResult(r) {
  const m = r.engine.mistakes;
  modal(`<h3>${m ? "انتهى السؤال" : "أحسنت! إجابة متقنة"}</h3><p>${Q.label(r.scr.from)} — الأخطاء: ${D(m)}</p>
    <div class="row" style="gap:10px"><button class="gbtn" data-act="nextTest">سؤال آخر</button><button class="obtn" data-act="closeModal">إغلاق</button></div>`, { center: true });
}
on("nextTest", () => { closeModal(); back(); setTimeout(startTest, 50); });
