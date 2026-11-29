// البيانات: نص المصحف (مجمع الملك فهد – حفص)، وتخطيط الصفحات (QPC V1)، والتخزين، والإحصاءات.

export const AYAH_COUNT = 6236;
export const PAGE_COUNT = 604;

// ---------------------------------------------------------------- العربية
const DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/g;
export const Arabic = {
  strip: (s) => s.replace(DIAC, ""),
  digits: (n) => String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]),
  normalize(w) {
    let x = w.replace(/[ٱأإآ]/g, "ا").replace(/ٰ/g, "ا").replace(DIAC, "");
    x = x.replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "");
    return x.replace(/[^ء-ي]/g, "");
  },
  num(n) { // فاصل ألفي «٬»
    return Arabic.digits(Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
  },
};

// ---------------------------------------------------------------- القرآن
export const Q = {
  ayat: [], surahs: [], surahFirst: [], pageFirst: [], quarterFirst: [], juzFirst: [],
  pages: [], stroke: [],

  async load(base) {
    const [qt, st, mt, sk] = await Promise.all([
      fetch(base + "data/quran.txt").then((r) => r.text()),
      fetch(base + "data/surahs.txt").then((r) => r.text()),
      fetch(base + "data/mushaf.txt").then((r) => r.text()),
      fetch(base + "data/page_stroke.json").then((r) => r.json()).catch(() => []),
    ]);
    let id = 0;
    for (const line of qt.split("\n")) {
      if (!line.trim()) continue;
      const p = line.split("|");
      const words = p[7].split(" ").filter(Boolean);
      let keys = p[8].split(" ");
      if (keys.length !== words.length) keys = words.map(Arabic.normalize);
      this.ayat.push({ id: id++, sura: +p[0], aya: +p[1], page: +p[2], juz: +p[3], quarter: +p[4], text: p[7], words, keys,
        letters: keys.reduce((n, k) => n + k.length, 0) });
    }
    for (const line of st.split("\n")) {
      if (!line.trim()) continue;
      const p = line.split("|");
      this.surahs.push({ index: +p[0], nameAr: p[1], nameEn: p[2], meccan: p[3] === "m", count: +p[4], startPage: +p[5], plain: Arabic.strip(p[1]) });
    }
    this.pageFirst = new Array(PAGE_COUNT + 2).fill(-1);
    this.quarterFirst = new Array(242).fill(-1);
    this.juzFirst = new Array(32).fill(-1);
    this.surahFirst = new Array(115).fill(0);
    for (const a of this.ayat) {
      if (a.aya === 1) this.surahFirst[a.sura] = a.id;
      if (this.pageFirst[a.page] < 0) this.pageFirst[a.page] = a.id;
      if (this.quarterFirst[a.quarter] < 0) this.quarterFirst[a.quarter] = a.id;
      if (this.juzFirst[a.juz] < 0) this.juzFirst[a.juz] = a.id;
    }
    // صفحات المصحف
    let cur = null;
    for (const l of mt.split("\n")) {
      if (!l) continue;
      const t = l[0], r = l.slice(1);
      if (t === "P") { cur = { number: +r, lines: [] }; this.pages.push(cur); }
      else if (t === "H") cur.lines.push({ type: "h", sura: +r });
      else if (t === "B") cur.lines.push({ type: "b", glyph: r });
      else if (t === "T") cur.lines.push({ type: "t", words: r.split("\x1f").map((w) => {
        const f = w.split("\x1e");
        return { ayahId: this.surahFirst[+f[0]] + +f[1] - 1, ours: f[2] ? f[2].split(",").map(Number) : [], glyph: f[3] || "", marker: f[4] || "" };
      }) });
    }
    this.stroke = sk;
  },

  surah(i) { return this.surahs[Math.min(113, Math.max(0, i - 1))]; },
  firstOfSurah(s) { return this.surahFirst[s]; },
  lastOfSurah(s) { return this.surahFirst[s] + this.surah(s).count - 1; },
  firstOfPage(p) { return this.pageFirst[Math.min(PAGE_COUNT, Math.max(1, p))]; },
  firstOfQuarter(q) { return this.quarterFirst[q]; },
  lastOfQuarter(q) { return q >= 240 ? AYAH_COUNT - 1 : this.quarterFirst[q + 1] - 1; },
  firstOfJuz(j) { return this.juzFirst[j]; },
  lastOfJuz(j) { return j >= 30 ? AYAH_COUNT - 1 : this.juzFirst[j + 1] - 1; },
  find(s, a) { return this.ayat[Math.min(AYAH_COUNT - 1, this.surahFirst[s] + a - 1)]; },
  label(id) { const a = this.ayat[id]; return `${this.surah(a.sura).plain} ${Arabic.digits(a.aya)}`; },
  startsQuarter(a) { return this.quarterFirst[a.quarter] === a.id; },
};

// ---------------------------------------------------------------- المكتبة
export const RECITERS = [
  ["Abu_Bakr_Ash-Shaatree_128kbps", "أبو بكر الشاطري"], ["khalefa_al_tunaiji_64kbps", "خليفة الطنيجي"],
  ["Ghamadi_40kbps", "سعد الغامدي"], ["Saood_ash-Shuraym_128kbps", "سعود الشريم"],
  ["Abdul_Basit_Mujawwad_128kbps", "عبد الباسط عبد الصمد (مجود)"], ["Abdul_Basit_Murattal_192kbps", "عبد الباسط عبد الصمد (مرتل)"],
  ["Abdurrahmaan_As-Sudais_192kbps", "عبد الرحمن السديس"], ["Abdullah_Basfar_192kbps", "عبد الله بصفر"],
  ["Ali_Jaber_64kbps", "علي جابر"], ["Fares_Abbad_64kbps", "فارس عباد"], ["MaherAlMuaiqly128kbps", "ماهر المعيقلي"],
  ["Muhammad_Ayyoub_128kbps", "محمد أيوب"], ["Muhammad_Jibreel_128kbps", "محمد جبريل"],
  ["Minshawy_Murattal_128kbps", "محمد صديق المنشاوي (مرتل)"], ["Minshawy_Mujawwad_192kbps", "محمد صديق المنشاوي (مجود)"],
  ["Husary_128kbps_Mujawwad", "محمود خليل الحصري (مجود)"], ["Husary_128kbps", "محمود خليل الحصري (مرتل)"],
  ["Husary_Muallim_128kbps", "محمود خليل الحصري (معلم)"], ["Alafasy_128kbps", "مشاري العفاسي"],
  ["Nasser_Alqatami_128kbps", "ناصر القطامي"], ["Hani_Rifai_192kbps", "هاني الرفاعي"], ["Hudhaify_128kbps", "علي الحذيفي"],
  ["Yasser_Ad-Dussary_128kbps", "ياسر الدوسري"],
].map(([key, name]) => ({ key, name }));
export const reciter = (k) => RECITERS.find((r) => r.key === k) || RECITERS.find((r) => r.key === "Husary_128kbps");
export const ayahUrl = (r, a) => `https://everyayah.com/data/${r.key}/${String(a.sura).padStart(3, "0")}${String(a.aya).padStart(3, "0")}.mp3`;

export const TAFSIRS = [
  ["ar-tafsir-muyassar", "التفسير الميسر"], ["ar-tafsir-ibn-kathir", "تفسير ابن كثير"], ["ar-tafseer-al-saddi", "تفسير السعدي"],
  ["ar-tafsir-al-tabari", "تفسير الطبري"], ["ar-tafseer-al-qurtubi", "تفسير القرطبي"], ["ar-tafsir-al-baghawi", "تفسير البغوي"],
  ["ar-tafseer-tahrir-al-tanwir", "التحرير والتنوير"], ["ar-tafsir-al-wasit", "التفسير الوسيط"],
  ["ar-tafsir-al-jalalayn", "تفسير الجلالين"], ["ar-tafsir-al-mukhtasar", "المختصر في التفسير"],
].map(([slug, name]) => ({ slug, name }));

const tafsirCache = new Map();
export async function tafsir(slug, a) {
  const k = slug + "/" + a.sura;
  if (!tafsirCache.has(k)) {
    tafsirCache.set(k, fetch(`https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${slug}/${a.sura}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status))).catch((e) => { tafsirCache.delete(k); throw e; }));
  }
  const arr = await tafsirCache.get(k);
  const x = arr.find((o) => o.ayah === a.aya);
  return x ? x.text.replace(/\[\[[^\]]*\]\]/g, "").trim() : null;
}

let translationsList = null;
export async function translationsIndex(base) {
  if (!translationsList) {
    const t = await fetch(base + "data/translations.txt").then((r) => r.text());
    translationsList = t.split("\n").filter(Boolean).map((l) => { const p = l.split("|"); return { key: p[0], author: p[1], language: p[2], rtl: p[3] === "rtl" }; });
  }
  return translationsList;
}
const trCache = new Map();
export async function translation(key) {
  if (!trCache.has(key)) {
    trCache.set(key, fetch(`https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/${key}.min.json`)
      .then((r) => r.json()).then((d) => {
        const m = new Map();
        for (const o of d.quran) m.set(Q.firstOfSurah(o.chapter) + o.verse - 1, o.text);
        return m;
      }).catch((e) => { trCache.delete(key); throw e; }));
  }
  return trCache.get(key);
}

// ---------------------------------------------------------------- التخزين
const DEFAULTS = {
  theme: 0, detectMistakes: true, waitForCorrection: false, resumable: true, autoMemorize: false, keepAwake: true,
  reciter: "Husary_128kbps_Mujawwad", speed: 1, repeatAyah: 1, rounds: 1,
  layout: 0, translation: "", tafsir: "ar-tafsir-muyassar", fontScale: 1, hideAyat: false, hideAyahNumbers: false,
  pastMistakes: true, mistakeSound: true, mistakeHaptic: true, sessionSound: true, testSound: true, tilawaTier: "auto", userName: "",
};

function rangesEncode(ids) {
  const s = [...new Set(ids)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(i === j ? `${s[i]}` : `${s[i]}-${s[j]}`);
    i = j + 1;
  }
  return out.join(",");
}
function rangesDecode(t) {
  const out = [];
  for (const p of (t || "").split(",")) {
    if (!p) continue;
    const [a, b] = p.split("-").map(Number);
    if (b === undefined) out.push(a); else for (let i = a; i <= b; i++) out.push(i);
  }
  return out;
}

export const Store = {
  settings: { ...DEFAULTS },
  sessions: [], goals: [], memorized: new Uint8Array(AYAH_COUNT), mistakes: {}, reviewed: {},
  shares: 0, searches: 0, lastPos: 0, joined: Date.now(), resumeId: -1, resumeWord: 0,
  listeners: new Set(),

  load() {
    try {
      const o = JSON.parse(localStorage.getItem("taahud") || "null");
      if (!o) { this.save(); return; }
      this.settings = { ...DEFAULTS, ...(o.settings || {}) };
      this.sessions = (o.sessions || []).map((s) => ({ ...s, ayat: rangesDecode(s.ayat) }));
      this.goals = o.goals || [];
      for (const i of rangesDecode(o.memorized)) if (i < AYAH_COUNT) this.memorized[i] = 1;
      this.mistakes = o.mistakes || {}; this.reviewed = o.reviewed || {};
      this.shares = o.shares || 0; this.searches = o.searches || 0; this.lastPos = o.lastPos || 0;
      this.joined = o.joined || Date.now(); this.resumeId = o.resumeId ?? -1; this.resumeWord = o.resumeWord || 0;
    } catch (_) {}
  },
  save() {
    const mem = [];
    this.memorized.forEach((v, i) => v && mem.push(i));
    try {
      localStorage.setItem("taahud", JSON.stringify({
        settings: this.settings, goals: this.goals, memorized: rangesEncode(mem), mistakes: this.mistakes, reviewed: this.reviewed,
        sessions: this.sessions.map((s) => ({ ...s, ayat: rangesEncode(s.ayat) })),
        shares: this.shares, searches: this.searches, lastPos: this.lastPos, joined: this.joined, resumeId: this.resumeId, resumeWord: this.resumeWord,
      }));
    } catch (_) {}
    this.listeners.forEach((f) => f());
  },
  set(patch) { Object.assign(this.settings, patch); this.save(); },
  addSession(s) {
    if (s.seconds < 3 && !s.ayat.length) return;
    this.sessions.push(s);
    if (s.mode !== "listen") for (const id of s.ayat) this.reviewed[Q.ayat[id].sura] = s.start;
    this.save();
  },
  addMistake(id, w) { const k = id + ":" + w; this.mistakes[k] = (this.mistakes[k] || 0) + 1; },
  mistakeCount(id, w) { return this.mistakes[id + ":" + w] || 0; },
  setMemorized(a, b, v) { for (let i = a; i <= b; i++) this.memorized[i] = v ? 1 : 0; this.save(); },
  memCount(a = 0, b = AYAH_COUNT - 1) { let n = 0; for (let i = a; i <= b; i++) n += this.memorized[i]; return n; },
  surahFrac(s) { const a = Q.firstOfSurah(s), b = Q.lastOfSurah(s); return this.memCount(a, b) / (b - a + 1); },
  clearAll() {
    this.sessions = []; this.goals = []; this.memorized.fill(0); this.mistakes = {}; this.reviewed = {};
    this.shares = 0; this.searches = 0; this.resumeId = -1; this.save();
  },
};

// ---------------------------------------------------------------- الإحصاءات
export const DAY = 86400000;
export const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const prevDay = (d) => { const x = new Date(d); x.setDate(x.getDate() - 1); return x.getTime(); };

export const Stats = {
  activeDays() { return new Set(Store.sessions.filter((s) => s.mode !== "listen" || s.seconds > 60).map((s) => dayStart(s.start))); },
  streak() {
    const days = this.activeDays(); let d = dayStart(Date.now());
    if (!days.has(d)) d = prevDay(d);
    let n = 0; while (days.has(d)) { n++; d = prevDay(d); } return n;
  },
  longest() {
    const days = [...this.activeDays()].sort((a, b) => a - b);
    let best = 0, run = 0, last = -1;
    for (const d of days) { run = last >= 0 && prevDay(d) === last ? run + 1 : 1; best = Math.max(best, run); last = d; }
    return best;
  },
  since(p) {
    const d = new Date(dayStart(Date.now()));
    if (p === 1) d.setDate(d.getDate() - 6); else if (p === 2) d.setMonth(d.getMonth() - 1); else if (p === 3) d.setFullYear(d.getFullYear() - 1); else if (p !== 0) return 0;
    return d.getTime();
  },
  ss(t) { return Store.sessions.filter((s) => s.start >= t); },
  total(t) { return this.ss(t).reduce((n, s) => n + s.seconds, 0); },
  recite(t) { return this.ss(t).filter((s) => s.mode !== "listen").reduce((n, s) => n + s.seconds, 0); },
  ayat(t) { return this.ss(t).filter((s) => s.mode !== "listen").reduce((n, s) => n + s.ayat.length, 0); },
  hasanat(t) { return this.ss(t).filter((s) => s.mode !== "listen").reduce((n, s) => n + s.ayat.reduce((m, id) => m + Q.ayat[id].letters, 0), 0) * 10; },
  pagesSince(t) { const p = new Set(); for (const s of this.ss(t)) if (s.mode !== "listen") for (const id of s.ayat) p.add(Q.ayat[id].page); return p; },
  khatma() { return this.pagesSince(0).size / PAGE_COUNT; },
  buckets(n) { const out = []; const d = new Date(dayStart(Date.now())); d.setDate(d.getDate() - (n - 1)); for (let i = 0; i < n; i++) { out.push(d.getTime()); d.setDate(d.getDate() + 1); } return out; },
  pagesPerDay(n) { return this.buckets(n).map((d) => { const p = new Set(); for (const s of Store.sessions) if (s.start >= d && s.start < d + DAY && s.mode !== "listen") for (const id of s.ayat) p.add(Q.ayat[id].page); return p.size; }); },
  minutesPerDay(n) { return this.buckets(n).map((d) => Math.floor(Store.sessions.filter((s) => s.start >= d && s.start < d + DAY).reduce((m, s) => m + s.seconds, 0) / 60)); },
  duration(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60, p = (x) => String(x).padStart(2, "0");
    return Arabic.digits(h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`);
  },
  compact(n) { return n >= 1e6 ? Arabic.digits((n / 1e6).toFixed(2)) + " مليون" : n >= 1000 ? Arabic.digits((n / 1000).toFixed(1)) + " ألف" : Arabic.digits(n); },
  pct(f) { return Arabic.digits((Math.round(f * 1000) / 10).toString()) + "٪"; },

  // الأهداف
  goalTitle(t) { return { memorize: "هدف الحفظ", review: "هدف المراجعة", time: "هدف الوقت اليومي" }[t] || "ختمة"; },
  goalPages(g) { return Q.ayat[g.to].page - Q.ayat[g.from].page + 1; },
  goalProgress(g) {
    let p = 0;
    if (g.type === "memorize") p = Store.memCount(g.from, g.to) / (g.to - g.from + 1);
    else if (g.type === "khatma") { const a = Q.ayat[g.from].page, b = Q.ayat[g.to].page; p = [...this.pagesSince(g.created)].filter((x) => x >= a && x <= b).length / (b - a + 1); }
    else { const days = Math.max(1, Math.round((g.end - g.created) / DAY)); p = [...this.activeDays()].filter((d) => d >= dayStart(g.created)).length / days; }
    return Math.min(1, Math.max(0, p));
  },
  goalToday(g) {
    const ss = this.ss(dayStart(Date.now()));
    const pages = (f) => new Set(ss.filter((s) => s.mode !== "listen").flatMap((s) => s.ayat).filter(f).map((id) => Q.ayat[id].page)).size;
    const done = g.type === "time" ? ss.reduce((n, s) => n + s.seconds, 0) / 60
      : g.type === "review" ? pages((id) => Store.memorized[id]) : pages((id) => id >= g.from && id <= g.to);
    return [done, g.perDay];
  },
  goalNext(g) {
    const pages = Math.max(1, Math.ceil(g.perDay));
    let start;
    if (g.type === "memorize") { start = g.from; while (start <= g.to && Store.memorized[start]) start++; if (start > g.to) start = g.from; }
    else if (g.type === "review") {
      const mem = []; for (let s = 1; s <= 114; s++) if (Store.surahFrac(s) > 0) mem.push(s);
      mem.sort((a, b) => (Store.reviewed[a] || 0) - (Store.reviewed[b] || 0));
      start = Q.firstOfSurah(mem[0] || 1);
    } else {
      const read = this.pagesSince(g.created); let p = Q.ayat[g.from].page; const pt = Q.ayat[g.to].page;
      while (p <= pt && read.has(p)) p++;
      start = p > pt ? g.from : Math.max(Q.firstOfPage(p), g.from);
    }
    const endPage = Math.min(PAGE_COUNT, Q.ayat[start].page + pages - 1);
    const end = endPage >= PAGE_COUNT ? AYAH_COUNT - 1 : Q.firstOfPage(endPage + 1) - 1;
    return [start, Math.max(start, Math.min(end, g.type === "review" ? AYAH_COUNT - 1 : g.to))];
  },

  badges: [
    ["ملتزم", "أتممت أول جلسة تلاوة", "verified", () => Store.sessions.length > 0],
    ["مداوم ٣", "تلاوة ٣ أيام متتالية", "local_fire_department", () => Stats.longest() >= 3],
    ["مداوم أسبوع", "تلاوة ٧ أيام متتالية", "local_fire_department", () => Stats.longest() >= 7],
    ["مداوم شهر", "تلاوة ٣٠ يومًا متتالية", "local_fire_department", () => Stats.longest() >= 30],
    ["مئة آية", "تلوت ١٠٠ آية", "menu_book", () => Stats.ayat(0) >= 100],
    ["ألف آية", "تلوت ١٠٠٠ آية", "auto_stories", () => Stats.ayat(0) >= 1000],
    ["ختمة", "قرأت جميع صفحات المصحف", "emoji_events", () => Stats.khatma() >= 1],
    ["حافظ سورة", "حفظت سورة كاملة", "psychology", () => { for (let s = 1; s <= 114; s++) if (Store.surahFrac(s) >= 1) return true; return false; }],
    ["حافظ جزء", "حفظت ما يعادل جزءًا (٢٠٨ آيات)", "star", () => Store.memCount() >= 208],
    ["بلا أخطاء", "جلسة تسميع من ١٠ آيات فأكثر دون خطأ", "bolt", () => Store.sessions.some((s) => s.mode !== "listen" && s.ayat.length >= 10 && s.mistakes === 0)],
    ["عشر ساعات", "١٠ ساعات مع القرآن", "schedule", () => Stats.total(0) >= 36000],
  ].map(([title, desc, icon, earned]) => ({ title, desc, icon, earned })),
};
