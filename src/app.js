// «تعاهُد» — نسخة الويب: الواجهة والتنقل والشاشات.
import { Q, Store, Stats, Arabic, RECITERS, reciter, TAFSIRS, translationsIndex, dayStart, DAY, PAGE_COUNT, AYAH_COUNT } from "./data.js";
import { renderReader, leaveReader, TilawaHost } from "./reader.js";
import { BASE, esc, ic, on, modal, closeModal, toast } from "./ui.js";
export { BASE, esc, ic, on, modal, closeModal, toast, TilawaHost };
const $app = () => document.getElementById("app");
const D = Arabic.digits;

// ---------------------------------------------------------------- التنقل
const stack = [{ s: "home" }];
let homeTab = 0;
export function go(s) { stack.push(s); show(); }
export function back() { if (stack.length > 1) { stack.pop(); show(); } }
export function replace(s) { stack[stack.length - 1] = s; show(); }
export function home(tab) { if (tab !== undefined) homeTab = tab; stack.length = 1; show(); }
window.addEventListener("popstate", () => { if (stack.length > 1) { stack.pop(); show(true); } });

function show(fromPop) {
  leaveReader();
  closeModal();
  const top = stack[stack.length - 1];
  if (!fromPop && stack.length > 1) history.pushState({ d: stack.length }, "");
  const r = SCREENS[top.s];
  r(top);
  window.scrollTo(0, 0);
}

export function topbar(title, actions = "") {
  return `<div class="top"><button class="back" data-act="back">${ic("arrow_back")}</button><h1>${esc(title)}</h1>${actions}</div>`;
}

on("back", () => history.length > 1 && stack.length > 1 ? history.back() : back());

export function ring(p, size = 44, color = "var(--green)", label = "") {
  const r = 18, c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="${r}" fill="none" stroke="var(--line)" stroke-width="4"/>
  <circle cx="22" cy="22" r="${r}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg><span>${label}</span></div>`;
}
const sw = (on_) => `<span class="switch ${on_ ? "on" : ""}"></span>`;
const fmtNum = (f) => (f === Math.floor(f) ? String(f) : f.toFixed(1));
const fmtDate = (t, o = { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) => new Date(t).toLocaleString("ar-SA-u-nu-arab-ca-gregory", o);

// ---------------------------------------------------------------- الرئيسية
const ayahOfDay = () => Math.abs((Math.floor(Date.now() / DAY) * 2654435761) % AYAH_COUNT);

function homeScreen() {
  const tabs = ["اللوحة الرئيسية", "الأهداف", "الحفظ", "نشاط"];
  const body = [dashboard, goalsTab, memorizeTab, activityTab][homeTab]();
  $app().innerHTML = `
  <div class="top">
    <button class="iconbtn" data-act="search">${ic("search")}</button>
    <div class="grow" style="display:flex;justify-content:center"><div class="logo"><i>${ic("auto_stories")}</i>تعاهُد</div></div>
    <button class="iconbtn" data-act="account">${ic("account_circle")}</button>
    <button class="iconbtn" data-act="settings">${ic("settings")}</button>
  </div>
  <div class="tabs">${tabs.map((t, i) => `<button class="${i === homeTab ? "on" : ""}" data-act="tab" data-i="${i}">${t}</button>`).join("")}</div>
  <div class="scroll">${body}</div>
  <button class="fab" data-act="mushaf">${ic("auto_stories")} المصحف</button>`;
}
on("tab", (el) => { homeTab = +el.dataset.i; homeScreen(); });
on("search", () => go({ s: "search" }));
on("account", () => go({ s: "account" }));
on("settings", () => go({ s: "settings" }));
on("mushaf", () => go({ s: "index" }));

function dashboard() {
  const last = Math.min(AYAH_COUNT - 1, Store.lastPos);
  const aod = Q.ayat[ayahOfDay()];
  const goals = Store.goals.filter((g) => !g.archived);
  const ss = Store.sessions.slice(-2).reverse();
  return `
  <div style="height:8px"></div>
  <div class="card click" data-act="open" data-from="${last}"><div class="row">${ic("mic", "green")}<div class="grow"><b>تابع التلاوة</b>
    <div class="muted">${Q.label(last)} — صفحة ${D(Q.ayat[last].page)}</div></div>${ic("chevron_left", "muted")}</div></div>
  <div class="card click" data-act="open" data-from="${aod.id}" data-mode="read">
    <div class="row">${ic("wb_sunny")}<b class="grow">آية اليوم</b><span class="muted">${Q.label(aod.id)}</span></div>
    <div class="ayah-day">${esc(aod.text)} ${D(aod.aya)}</div></div>
  <div class="hdr"><h2>التقدم</h2></div>
  <div class="grid2">
    ${tile("psychology", "الحفظ", Stats.pct(Store.memCount() / AYAH_COUNT))}${tile("auto_stories", "ختم القرآن", Stats.pct(Stats.khatma()))}
    ${tile("schedule", "إجمالي الوقت", Stats.duration(Stats.total(0)))}${tile("mic", "آيات تمت تلاوتها", Arabic.num(Stats.ayat(0)))}
  </div>
  <div class="hdr"><h2>أهداف اليوم</h2><button data-act="tab" data-i="1">إظهار الكل</button></div>
  ${goals.length ? goals.slice(0, 3).map(goalCard).join("") : `<div class="card click" data-act="newgoal" style="text-align:center"><b>ابدأ هدفًا جديدًا</b> ${ic("add_circle", "green")}</div>`}
  <div class="hdr"><h2>نشاط</h2><button data-act="sessions">إظهار الكل</button></div>
  ${ss.length ? ss.map(sessionCard).join("") : `<div class="note">لا توجد جلسات بعد. اضغط «المصحف» لتبدأ التلاوة.</div>`}
  <div class="hdr"><h2>إنجازات</h2><button data-act="badges">إظهار الكل</button></div>
  ${badgesRow()}
  <div class="hdr"><h2>أدوات</h2></div>
  <div class="grid3">
    <button class="tool" data-act="test">${ic("quiz")}اختبار الحفظ</button>
    <button class="tool" data-act="open" data-from="${last}" data-mode="listen">${ic("headphones")}استماع</button>
    <button class="tool" data-act="hiddenRecite">${ic("visibility_off")}تسميع مخفي</button>
    <button class="tool" data-act="review">${ic("psychology")}مراجعة</button>
    <button class="tool" data-act="search">${ic("search")}بحث</button>
    <button class="tool" data-act="mushaf">${ic("list")}الفهرس</button>
  </div>`;
}
const tile = (icon, label, value) => `<div class="card"><div class="row"><span class="dot">${ic(icon)}</span><span class="muted">${label}</span></div><div class="big" style="margin-top:6px">${value}</div></div>`;

on("open", (el) => go({ s: "reader", from: +el.dataset.from, to: el.dataset.to !== undefined ? +el.dataset.to : -1, mode: el.dataset.mode || "recite" }));
on("hiddenRecite", () => { Store.set({ hideAyat: true }); go({ s: "reader", from: Store.lastPos, to: -1, mode: "recite" }); });
on("sessions", () => go({ s: "sessions" }));
on("badges", () => go({ s: "badges" }));
on("review", () => go({ s: "review" }));
on("newgoal", (el) => go({ s: "goal", type: el.dataset.type || "" }));
on("test", () => startTest());

export function startTest() {
  const mem = []; Store.memorized.forEach((v, i) => v && mem.push(i));
  const pool = mem.length ? mem : null;
  const id = pool ? pool[Math.floor(Math.random() * pool.length)] : Math.floor(Math.random() * AYAH_COUNT);
  const a = Q.ayat[id];
  go({ s: "reader", from: id, to: id, mode: "test", startWord: a.words.length > 4 ? 2 : 0 });
}

function sessionCard(s) {
  const mode = { listen: "استماع", test: "اختبار" }[s.mode] || "تلاوة";
  const a = Q.ayat[s.from], b = Q.ayat[s.to];
  const title = s.from === s.to ? Q.label(s.from) : `${Q.surah(a.sura).plain} ${D(a.aya)} - ${Q.surah(b.sura).plain} ${D(b.aya)}`;
  return `<div class="card click" data-act="open" data-from="${s.from}" data-to="${s.to}" data-mode="read">
    <div class="row"><span class="chip" style="background:var(--green-soft);color:var(--green-deep)">${mode}</span>
    ${s.mode !== "listen" ? `<span class="chip" style="background:var(--red-soft);color:var(--red)">${D(s.mistakes)} أخطاء</span>` : ""}</div>
    <b style="display:block;margin-top:6px">${title}</b>
    <div class="muted">${D(s.ayat.length)} آيات • ${Stats.duration(s.seconds)}</div><div class="muted">${fmtDate(s.start)}</div></div>`;
}

function badgesRow() {
  const e = Stats.badges.filter((b) => b.earned());
  if (!e.length) return `<div class="note">أتمم أول جلسة لتحصل على أول شارة.</div>`;
  return `<div class="pills">${e.map((b) => badgeTile(b, true)).join("")}</div>`;
}
const badgeTile = (b, on_) => `<div style="width:92px;flex:none;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px;text-align:center">
  <div style="width:46px;height:46px;border-radius:50%;margin:auto;display:grid;place-items:center;background:${on_ ? "linear-gradient(135deg,#ffb347,#ff7a59)" : "var(--line)"}">${ic(b.icon, "")}</div>
  <div class="small" style="margin-top:4px">${b.title}</div></div>`;

// ---- الأهداف
function goalsTab() {
  const active = Store.goals.filter((g) => !g.archived);
  const today = active.filter((g) => { const [d, n] = Stats.goalToday(g); return d < n; });
  const rest = active.filter((g) => !today.includes(g));
  const arch = Store.goals.filter((g) => g.archived);
  const empty = (t) => `<div class="card" style="text-align:center">${t}</div>`;
  return `<div style="height:8px"></div>
  <div class="card click" data-act="newgoal" style="text-align:center"><b>ابدأ هدفًا جديدًا</b> ${ic("add_circle", "green")}</div>
  <div class="hdr"><h2>الأهداف الحالية</h2></div><div class="note">الأهداف التي تحاول إكمالها. اضغط على الهدف لبدء ورد اليوم.</div>
  <div class="section-t">أهداف اليوم</div>${today.length ? today.map(goalCard).join("") : empty(active.length ? "أتممت أهداف اليوم ✓" : "لا شيء")}
  <div class="section-t">الأهداف القادمة</div>${rest.length ? rest.map(goalCard).join("") : empty("لا شيء")}
  <div class="hdr"><h2>مؤرشف</h2></div><div class="note">الأهداف التي أكملتها أو لم تعد تعمل عليها.</div>
  ${arch.length ? arch.map(goalCard).join("") : empty("لا شيء")}`;
}
function goalCard(g) {
  const p = Stats.goalProgress(g), [done, need] = Stats.goalToday(g);
  const range = g.type === "time" ? `${D(g.perDay)} دقيقة يوميًا` : `${Q.label(g.from)} ← ${Q.label(g.to)}`;
  const unit = g.type === "time" ? "دقيقة" : "صفحة";
  return `<div class="card"><div class="row click" data-act="goalgo" data-id="${g.id}" style="cursor:pointer">${ring(p, 44, "var(--green)", D(Math.round(p * 100)))}
    <div class="grow"><b>${Stats.goalTitle(g.type)}</b><div class="muted">${range}</div>
    <div class="muted">اليوم: ${D(Math.floor(done))} / ${D(fmtNum(need))} ${unit} • حتى ${fmtDate(g.end, { day: "numeric", month: "long", year: "numeric" })}</div></div></div>
    <div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, (done / Math.max(0.1, need)) * 100)}%"></i></div>
    <div class="row" style="margin-top:8px;gap:8px"><button class="gpill" data-act="goalarch" data-id="${g.id}">${g.archived ? "استعادة" : "أرشفة"}</button>
    <button class="gpill" data-act="goaldel" data-id="${g.id}">حذف</button></div></div>`;
}
const goalById = (id) => Store.goals.find((g) => String(g.id) === String(id));
on("goalgo", (el) => { const [a, b] = Stats.goalNext(goalById(el.dataset.id)); go({ s: "reader", from: a, to: b, mode: "recite" }); });
on("goalarch", (el) => { const g = goalById(el.dataset.id); g.archived = !g.archived; Store.save(); show(); });
on("goaldel", (el) => { if (confirm("حذف الهدف؟")) { Store.goals = Store.goals.filter((g) => String(g.id) !== el.dataset.id); Store.save(); show(); } });

// ---- الحفظ
function memorizeTab() {
  const slot = (type) => {
    const g = Store.goals.find((x) => x.type === type && !x.archived);
    return g ? goalCard(g) : `<div class="card click" data-act="newgoal" data-type="${type}"><div class="row"><div class="grow"><b>${Stats.goalTitle(type)}</b>
      <div class="big green">غير مضبوط</div></div>${ic("chevron_left")}</div></div>`;
  };
  const mem = [];
  for (let s = 1; s <= 114; s++) if (Store.surahFrac(s) > 0) mem.push(s);
  mem.sort((a, b) => (Store.reviewed[a] || 0) - (Store.reviewed[b] || 0));
  return `<div style="height:8px"></div>
  <div class="card click" data-act="editmem"><div class="row"><div class="grow"><div class="big">إتمام الحفظ</div>
    <div class="big green">${Stats.pct(Store.memCount() / AYAH_COUNT)}</div>
    <div class="muted">${Arabic.num(Store.memCount())} آية محفوظة • اضغط لتحديد محفوظك</div></div>${ic("chevron_left")}</div></div>
  <div class="hdr"><h2>الأهداف</h2></div>
  <div class="section-t">حفظ</div>${slot("memorize")}<div class="section-t">مراجعة</div>${slot("review")}
  <div class="hdr"><h2>مراجعة المحفوظ</h2><button data-act="review">إظهار الكل</button></div>
  ${mem.length ? mem.slice(0, 4).map(reviewRow).join("") : `<div class="note">حدّد السور التي تحفظها من «إتمام الحفظ» لتظهر هنا مرتبةً حسب أقدم مراجعة.</div>`}
  <div class="hdr"><h2>اختبر حفظك</h2></div>
  <div class="card click" data-act="test"><div class="row">${ic("quiz", "green")}<div class="grow"><b>وضع الاختبار</b>
    <div class="muted">يعرض بداية آية عشوائية من محفوظك ويطلب منك إكمالها غيبًا.</div></div></div></div>`;
}
on("editmem", () => go({ s: "index", edit: true }));
function reviewRow(s) {
  const sur = Q.surah(s), last = Store.reviewed[s];
  const days = last ? Math.floor((Date.now() - last) / DAY) : null;
  const a = Q.firstOfSurah(s), b = Q.lastOfSurah(s);
  const errs = Object.keys(Store.mistakes).filter((k) => { const id = +k.split(":")[0]; return id >= a && id <= b; }).length;
  return `<div class="card click" data-act="open" data-from="${a}" data-to="${b}"><div class="row">${ring(Store.surahFrac(s), 40, "var(--green)", D(s))}
    <div class="grow"><b>${sur.plain}</b><div class="muted">${days === null ? "لم تُراجع بعد" : days === 0 ? "رُوجعت اليوم" : `آخر مراجعة قبل ${D(days)} يوم`} • ${D(errs)} مواضع أخطاء</div></div>
    ${ic("mic", "green")}</div></div>`;
}

// ---- النشاط
let period = 4, chartDays = 7;
function activityTab() {
  const t = Stats.since(period);
  const active = Stats.activeDays();
  const st = Stats.streak();
  const items = [
    ["auto_stories", "ختم القرآن الكريم", Stats.pct(Stats.khatma())], ["schedule", "إجمالي وقت تعهد القرآن", Stats.duration(Stats.total(t))],
    ["mic", "زمن التلاوة", Stats.duration(Stats.recite(t))], ["psychology", "آيات تمت تلاوتها", Arabic.num(Stats.ayat(t))],
    ["star", "تقدير عدد الحسنات", Stats.compact(Stats.hasanat(t))], ["workspace_premium", "الشارات التي حصلت عليها", D(Stats.badges.filter((b) => b.earned()).length)],
    ["share", "آيات تمت مشاركتها", D(Store.shares)], ["search", "استعلامات البحث", D(Store.searches)],
  ];
  return `<div style="height:8px"></div>
  <div class="card"><div class="row">${ring(Math.min(1, st / 7), 56, "var(--orange)", ic("local_fire_department"))}
    <div class="grow"><div class="week">${Stats.buckets(7).map((d) => `<i class="${active.has(d) ? "on" : ""}">${active.has(d) ? "✓" : ""}</i>`).join("")}</div>
    <div class="row" style="margin-top:4px"><span class="grow" style="color:var(--green-deep)">المداومة الحالية: ${D(st)} يوم</span><span class="muted">الأطول: ${D(Stats.longest())}</span></div></div></div></div>
  <div class="card click" data-act="sessions"><div class="row"><div class="grow"><div class="big">تاريخ الجلسات</div><div class="big green">${D(Store.sessions.length)}</div></div>${ic("chevron_left")}</div></div>
  <div class="hdr"><h2>إنجازات</h2><button data-act="badges">إظهار الكل</button></div>${badgesRow()}
  <div class="hdr"><h2>تعقب حالة النشاط</h2></div>${heatmap()}
  <div class="hdr"><h2>الصفحات</h2><button class="gpill ${chartDays === 7 ? "on" : ""}" data-act="chart" data-d="7">٧ أيام</button>&nbsp;<button class="gpill ${chartDays === 30 ? "on" : ""}" data-act="chart" data-d="30">٣٠ يومًا</button></div>
  ${chart(Stats.pagesPerDay(chartDays), chartDays)}
  <div class="hdr"><h2>إجمالي وقت تعهد القرآن (دقائق)</h2></div>${chart(Stats.minutesPerDay(chartDays), chartDays)}
  <div class="hdr"><h2>إحصائيات</h2></div>
  <div class="pills">${["يوم", "أسبوع", "شهر", "سنة", "مدى الحياة"].map((x, i) => `<button class="gpill ${period === i ? "on" : ""}" data-act="period" data-i="${i}">${x}</button>`).join("")}</div>
  <div class="grid2">${items.map(([i, l, v]) => `<div class="card"><div class="row"><b class="grow">${v}</b>${ic(i, "green")}</div><div class="muted">${l}</div></div>`).join("")}</div>
  <div class="note">تقدير الحسنات: عدد حروف الآيات المتلوة × ١٠، لحديث «من قرأ حرفًا من كتاب الله فله به حسنة، والحسنة بعشر أمثالها».</div>`;
}
on("period", (el) => { period = +el.dataset.i; homeScreen(); });
on("chart", (el) => { chartDays = +el.dataset.d; homeScreen(); });
function heatmap() {
  const weeks = 12, today = dayStart(Date.now());
  const d0 = new Date(today); const dow = (d0.getDay() + 1) % 7; d0.setDate(d0.getDate() - dow - 7 * (weeks - 1));
  const per = {}; for (const s of Store.sessions) { const d = dayStart(s.start); per[d] = (per[d] || 0) + s.seconds; }
  let html = `<div class="card"><div class="heat">`;
  for (let w = 0; w < weeks; w++) {
    html += "<div>";
    for (let d = 0; d < 7; d++) {
      const x = new Date(d0); x.setDate(x.getDate() + w * 7 + d); const t = x.getTime(), sec = per[t] || 0;
      const bg = t > today ? "transparent" : !sec ? "var(--green-soft)" : sec < 300 ? "#3dbe7a66" : sec < 1200 ? "#3dbe7ab3" : "var(--green)";
      html += `<i style="background:${bg}"></i>`;
    }
    html += "</div>";
  }
  return html + "</div></div>";
}
function chart(vals, days) {
  const max = Math.max(1, ...vals);
  const labels = Stats.buckets(days).map((d) => new Date(d).toLocaleDateString("ar-SA-u-nu-arab-ca-gregory", days <= 7 ? { weekday: "short" } : { day: "numeric" }));
  return `<div class="card"><div class="muted small">${D(max)}</div><div class="chart">${vals.map((v) => `<i class="${v ? "" : "z"}" style="height:${(v / max) * 100}%"></i>`).join("")}</div>
  <div class="chartl">${labels.map((l, i) => `<span>${days <= 7 || i % 5 === 0 ? l : ""}</span>`).join("")}</div></div>`;
}

// ---------------------------------------------------------------- الفهرس
let idxTab = 0, idxQuery = "", idxOpen = -1;
function indexScreen(s) {
  const edit = !!s.edit;
  const qn = Arabic.normalize(idxQuery);
  let body = "";
  if (idxTab === 0) {
    const pageNo = parseInt(idxQuery, 10);
    if (pageNo >= 1 && pageNo <= PAGE_COUNT) body += `<div class="card click" data-act="open" data-from="${Q.firstOfPage(pageNo)}"><b>افتح الصفحة ${D(pageNo)}</b></div>`;
    for (const sur of Q.surahs) {
      if (qn && !Arabic.normalize(sur.nameAr).includes(qn) && String(sur.index) !== idxQuery.trim()) continue;
      const f = Store.surahFrac(sur.index), a = Q.firstOfSurah(sur.index), b = Q.lastOfSurah(sur.index);
      body += `<div class="sur"><div class="row grow" style="cursor:pointer" data-act="${edit ? "memsur" : "open"}" data-s="${sur.index}" data-from="${a}" data-to="${b}">
        ${ring(f, 38, "var(--green)", D(sur.index))}<div class="grow"><b>${sur.plain}</b><div class="muted">${sur.meccan ? "مكية" : "مدنية"} • ${D(sur.count)} آية • ص ${D(sur.startPage)}</div></div>
        <span class="nm">${esc(sur.nameAr)}</span>${edit ? ic(f >= 1 ? "check_circle" : "radio_button_unchecked", f > 0 ? "green" : "") : ""}</div>
        <button class="iconbtn" data-act="idxopen" data-s="${sur.index}">${ic(idxOpen === sur.index ? "expand_less" : "expand_more")}</button></div>`;
      if (idxOpen === sur.index) {
        if (!edit) body += `<div class="pills"><button class="gpill on" data-act="open" data-from="${a}" data-to="${b}">تلاوة</button>
          <button class="gpill" data-act="open" data-from="${a}" data-to="${b}" data-mode="listen">استماع</button>
          <button class="gpill" data-act="open" data-from="${a}" data-to="${b}" data-mode="read">قراءة</button></div>`;
        body += `<div class="ayahgrid">${Array.from({ length: sur.count }, (_, i) => `<button class="${Store.memorized[a + i] ? "on" : ""}" data-act="${edit ? "memayah" : "open"}" data-id="${a + i}" data-from="${a + i}" data-to="${b}">${D(i + 1)}</button>`).join("")}</div>`;
      }
    }
  } else if (idxTab === 1) {
    for (let j = 1; j <= 30; j++) {
      const a = Q.firstOfJuz(j), b = Q.lastOfJuz(j);
      body += unitRow(j, `الجزء ${D(j)}`, `${Q.label(a)} • ص ${D(Q.ayat[a].page)}`, a, b, edit);
    }
  } else {
    for (let q = 1; q <= 240; q++) {
      const a = Q.firstOfQuarter(q), b = Q.lastOfQuarter(q), h = Math.floor((q - 1) / 4) + 1;
      const part = ["الحزب", "ربع الحزب", "نصف الحزب", "ثلاثة أرباع الحزب"][(q - 1) % 4];
      body += unitRow(h, `${part} ${D(h)}`, `${Q.label(a)} — ${Q.ayat[a].words.slice(0, 4).join(" ")}`, a, b, edit);
    }
  }
  $app().innerHTML = topbar(edit ? "تحديد المحفوظ" : "الفهرس", `<button class="iconbtn" data-act="toggleEdit">${ic("edit", edit ? "green" : "")}</button>`) + `
  <div class="pills"><button class="pill ${idxTab === 0 ? "on" : ""}" data-act="idxtab" data-i="0">سورة (١١٤)</button>
  <button class="pill ${idxTab === 1 ? "on" : ""}" data-act="idxtab" data-i="1">جزء (٣٠)</button><button class="pill ${idxTab === 2 ? "on" : ""}" data-act="idxtab" data-i="2">حزب (٦٠)</button></div>
  ${edit ? `<div class="note">اضغط على السورة لتحديدها محفوظةً كاملة، أو افتحها لتحديد آيات بعينها.</div>` : ""}
  ${idxTab === 0 ? `<div style="padding:4px 14px"><input id="idxq" style="width:100%" placeholder="ابحث عن سورة أو اكتب رقم الصفحة" value="${esc(idxQuery)}"></div>` : ""}
  <div class="scroll" id="idxlist">${body}</div>`;
  const inp = document.getElementById("idxq");
  if (inp) inp.oninput = () => { idxQuery = inp.value; const p = inp.selectionStart; indexScreen(s); const n = document.getElementById("idxq"); n.focus(); n.setSelectionRange(p, p); };
}
const unitRow = (n, title, sub, a, b, edit) => {
  const f = Store.memCount(a, b) / (b - a + 1);
  return `<div class="sur"><div class="row grow" style="cursor:pointer" data-act="${edit ? "memrange" : "open"}" data-from="${a}" data-to="${b}">${ring(f, 38, "var(--green)", D(n))}
  <div class="grow"><b>${title}</b><div class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sub)}</div></div></div>
  ${edit ? ic(f >= 1 ? "check_circle" : "radio_button_unchecked", f > 0 ? "green" : "") : `<button class="iconbtn" data-act="open" data-from="${a}" data-to="${b}" data-mode="listen">${ic("headphones", "green")}</button>`}</div>`;
};
on("idxtab", (el) => { idxTab = +el.dataset.i; show(); });
on("idxopen", (el) => { const s = +el.dataset.s; idxOpen = idxOpen === s ? -1 : s; const y = document.getElementById("idxlist").scrollTop; show(); document.getElementById("idxlist").scrollTop = y; });
on("toggleEdit", () => { const t = stack[stack.length - 1]; t.edit = !t.edit; show(); });
const keepScroll = () => { const el = document.getElementById("idxlist"); const y = el ? el.scrollTop : 0; show(); const n = document.getElementById("idxlist"); if (n) n.scrollTop = y; };
on("memsur", (el) => { const s = +el.dataset.s; Store.setMemorized(Q.firstOfSurah(s), Q.lastOfSurah(s), Store.surahFrac(s) < 1); keepScroll(); });
on("memayah", (el) => { const id = +el.dataset.id; Store.setMemorized(id, id, !Store.memorized[id]); keepScroll(); });
on("memrange", (el) => { const a = +el.dataset.from, b = +el.dataset.to; Store.setMemorized(a, b, Store.memCount(a, b) < b - a + 1); keepScroll(); });

// ---------------------------------------------------------------- شاشات فرعية
function sessionsScreen() {
  const l = Store.sessions.slice().reverse();
  $app().innerHTML = topbar("تاريخ الجلسات", `<button class="iconbtn" data-act="clearHist">${ic("delete", "")}</button>`) +
    `<div class="scroll">${l.length ? l.map(sessionCard).join("") : `<div class="note">لا توجد جلسات بعد.</div>`}</div>`;
}
on("clearHist", () => { if (confirm("حذف سجل الجلسات؟")) { Store.sessions = []; Store.mistakes = {}; Store.save(); show(); } });
function badgesScreen() {
  $app().innerHTML = topbar("إنجازات") + `<div class="scroll">${Stats.badges.map((b) => { const e = b.earned(); return `<div class="row" style="padding:6px 14px">${badgeTile(b, e)}
    <div class="grow"><b>${b.title}</b><div class="muted">${b.desc}</div></div>${e ? ic("check", "green") : ""}</div>`; }).join("")}</div>`;
}
function reviewScreen() {
  const mem = []; for (let s = 1; s <= 114; s++) if (Store.surahFrac(s) > 0) mem.push(s);
  mem.sort((a, b) => (Store.reviewed[a] || 0) - (Store.reviewed[b] || 0));
  $app().innerHTML = topbar("مراجعة المحفوظ") + `<div class="scroll">${mem.length ? mem.map(reviewRow).join("") : `<div class="note">لم تحدّد محفوظك بعد. افتح «الحفظ» ← «إتمام الحفظ» وحدّد السور.</div>`}</div>`;
}

function searchScreen() {
  $app().innerHTML = topbar("البحث") + `<div style="padding:0 14px"><input id="sq" style="width:100%" placeholder="ابحث في القرآن (بلا تشكيل)"></div>
    <div class="muted" id="scount" style="padding:6px 18px"></div><div class="scroll" id="sres"></div>`;
  const inp = document.getElementById("sq"); inp.focus();
  let timer = 0, counted = false;
  inp.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const terms = inp.value.trim().split(/\s+/).map(Arabic.normalize).filter(Boolean);
      const out = [];
      if (terms.join("").length >= 2) for (const a of Q.ayat) { const j = a.keys.join(" "); if (terms.every((t) => j.includes(t))) { out.push(a); if (out.length >= 300) break; } }
      if (out.length && !counted) { counted = true; Store.searches++; Store.save(); }
      document.getElementById("scount").textContent = inp.value.trim() ? `${D(out.length)} نتيجة` : "";
      document.getElementById("sres").innerHTML = out.map((a) => `<div class="item" style="display:block;cursor:pointer" data-act="open" data-from="${a.id}" data-mode="read">
        <div class="green small">${Q.label(a.id)}</div><div style="font-family:Hafs;font-size:21px;line-height:2">${a.words.map((w, i) =>
          terms.some((t) => a.keys[i].includes(t)) ? `<span style="background:var(--amber-soft);color:var(--green-deep)">${esc(w)}</span>` : esc(w)).join(" ")}</div></div>`).join("");
    }, 250);
  };
}

function accountScreen() {
  $app().innerHTML = topbar("حساب") + `<div class="scroll">
  <div class="row" style="padding:18px"><div style="width:64px;height:64px;border-radius:50%;background:var(--chip);display:grid;place-items:center;font-size:30px">${esc((Store.settings.userName || "ت")[0])}</div>
  <input id="uname" class="grow" placeholder="الاسم" value="${esc(Store.settings.userName)}"></div>
  <div class="row" style="padding:6px 18px"><span class="grow">انضم</span><span class="muted">${D(new Date(Store.joined).toLocaleDateString("en-GB"))}</span></div>
  <div class="row" style="padding:6px 18px"><span class="grow">حالة الاشتراك</span><span class="green small">كل المزايا مجانية</span></div>
  <div class="note">لا يحتاج «تعاهُد» إلى حساب: كل بياناتك محفوظة في متصفحك.</div>
  <div class="list">
    ${[["info", "عن تعاهُد", "about"], ["help", "مركز المساعدة", "help"], ["description", "شروط الاستخدام", "terms"], ["policy", "سياسة الخصوصية", "privacy"], ["star", "المصادر والشكر", "credits"]]
      .map(([i, t, d]) => `<button class="item" data-act="doc" data-d="${d}">${ic(i)}<span class="grow">${t}</span>${ic("chevron_right", "chev")}</button>`).join("")}
    <button class="item" data-act="shareApp">${ic("share")}<span class="grow">شارك التطبيق</span></button>
  </div></div>`;
  const u = document.getElementById("uname"); u.onchange = () => Store.set({ userName: u.value });
}
on("doc", (el) => go({ s: "doc", d: el.dataset.d }));
on("shareApp", () => { const t = "«تعاهُد» — تسميع القرآن وحفظه ومراجعته بالصوت: " + location.href.split("#")[0]; navigator.share ? navigator.share({ text: t }).catch(() => {}) : (navigator.clipboard.writeText(t), toast("نُسخ الرابط")); });

const DOCS = {
  about: ["عن تعاهُد", `«تعاهُد» تطبيق لتعاهد القرآن الكريم: تلاوته وتسميعه وحفظه ومراجعته، مستلهَم من قول النبي ﷺ: «تعاهدوا القرآن، فوالذي نفسي بيده لهو أشد تفصّيًا من الإبل في عُقُلها».

• تسميع بالصوت بمحرّك «تلاوة» على جهازك: يتابعك كلمة بكلمة، ويكشف الكلمة الخاطئة والمتروكة والزائدة والمقطع المتجاوز.
• إخفاء الآيات، ووضع الاختبار، وتلميح الكلمة التالية.
• صفحات المصحف كما في المطبوع بخطوط مجمع الملك فهد.
• الاستماع لأكثر من عشرين قارئًا مع التكرار والجولات وتغيير السرعة.
• الأهداف والأوراد، والإحصاءات والمداومة والشارات.
• تفاسير عربية وترجمات بأكثر من ستين لغة.`],
  help: ["مركز المساعدة", `كيف أبدأ التسميع؟
افتح «المصحف» واختر سورة، ثم اضغط الزر الأخضر واسمح بالميكروفون، وابدأ القراءة. أول مرة يُنزَّل نموذج التسميع (٢٥–٦٨ ميغابايت) ثم يُحفظ في المتصفح.

كيف أبدّل بين التلاوة والاستماع؟
اضغط مطولًا على الزر الأخضر.

هل يكشف أخطاء الحركات والتجويد؟
لا بعد؛ المحرّك يكشف أخطاء الحفظ: الكلمة الخاطئة والمتروكة والزائدة والمقطع المتجاوز.

هل أحتاج الإنترنت؟
بعد أول تحميل يعمل التسميع دون اتصال. أما التلاوات والتفاسير والترجمات فتحتاج الاتصال.

ما المصباح في شريط التحكم؟
يكشف الكلمة التالية حين تنساها، وتُحسب خطأً.

أين بياناتي؟
في هذا المتصفح فقط. إن مسحت بيانات الموقع حُذفت.`],
  terms: ["شروط الاستخدام", `• التطبيق مجاني ومقدَّم «كما هو» لخدمة كتاب الله.
• محرّك «تلاوة» إصدار تجريبي، فنتائجه تقريبية ولا تغني عن التلقي من مُقرئ متقن.
• نصوص التفاسير والترجمات من مصادرها المذكورة، والعهدة فيها على أصحابها.`],
  privacy: ["سياسة الخصوصية", `• لا يجمع «تعاهُد» أي بيانات شخصية، ولا يملك خوادم.
• الصوت يُعالج في متصفحك على جهازك، ولا يُرسل إلى أي مكان.
• الجلسات والأهداف والمحفوظ تُحفظ في متصفحك فقط.
• يتصل التطبيق بالإنترنت لتنزيل نموذج التسميع (tilawa.dev)، والتلاوات (everyayah.com)، والتفاسير والترجمات (jsDelivr).`],
  credits: ["المصادر والشكر", `• نص المصحف وخطوطه: مجمع الملك فهد لطباعة المصحف الشريف (KFGQPC HAFS v18 وQPC V1).
• تخطيط الصفحات: mushaf-layout (zonetecde).
• محرّك التسميع: «تلاوة» tilawa.dev (رخصة MIT)، ونموذجه مدرَّب على بيانات Tarteel وQUD (CC-BY).
• التلاوات: EveryAyah.com.
• التفاسير: tafsir_api. الترجمات وبيانات الأحزاب: quran-api.
• خط الواجهة: «المركزي» Markazi Text (SIL OFL).`],
};
function docScreen(s) { const [t, b] = DOCS[s.d]; $app().innerHTML = topbar(t) + `<div class="scroll" style="padding:18px;line-height:1.7;white-space:pre-wrap">${esc(b)}</div>`; }

// ---------------------------------------------------------------- الإعدادات
function settingsScreen() {
  const nav = (i, t, p) => `<button class="item" data-act="spage" data-p="${p}">${ic(i)}<span class="grow">${t}</span>${ic("chevron_right", "chev")}</button>`;
  $app().innerHTML = topbar("الإعدادات") + `<div class="scroll">
  <div class="banner" style="background:linear-gradient(90deg,var(--green-soft),#b8f0cf);border:0"><div class="grow"><div class="big">تبديل التجارب</div>
    <div class="muted">اضغط مطولًا على الزر الأخضر للتبديل بين التلاوة والاستماع</div></div>${ic("swap_horiz", "green")}</div>
  <div class="section-t">التجربة</div><div class="list">${nav("mic", "التلاوة", "recitation")}${nav("play_arrow", "الاستماع", "listening")}</div>
  <div class="section-t">مظهر القرآن</div><div class="list">${nav("menu_book", "هيئة المصحف", "layout")}${nav("visibility_off", "الآيات المخفية", "hidden")}${nav("edit", "تحديد", "highlight")}</div>
  <div class="section-t">مظهر التطبيق</div><div class="list">${nav("brightness_6", "المظهر", "theme")}</div>
  <div class="section-t">الأصوات والتفاعل الحسي</div><div class="list">${nav("error", "الأخطاء", "mistakes")}${nav("mic", "بدء وإيقاف الجلسة", "session")}${nav("quiz", "وضع الاختبار", "test")}</div>
  <div class="section-t">التنزيلات</div><div class="list">${nav("translate", "ترجمة", "translations")}${nav("menu_book", "تفسير", "tafsir")}</div>
  <div class="section-t">الخصوصية</div><div class="list">${nav("lock", "استخدام البيانات", "data")}${nav("remove_circle", "حذف جميع البيانات", "delete")}</div>
  </div>`;
}
on("spage", (el) => go({ s: "spage", p: el.dataset.p }));
on("toggle", (el) => { const k = el.dataset.k; Store.set({ [k]: !Store.settings[k] }); el.querySelector(".switch").classList.toggle("on", !!Store.settings[k]); });
on("setv", (el) => { const v = el.dataset.v; Store.set({ [el.dataset.k]: isNaN(+v) || v === "" ? v : +v }); applyTheme(); show(); });

const trow = (t, k, note = "") => `<div class="item" data-act="toggle" data-k="${k}" style="cursor:pointer"><span class="grow">${t}</span>${sw(Store.settings[k])}</div>${note ? `<div class="note">${note}</div>` : ""}`;
const radioRow = (k, v, t, sub = "") => `<button class="item" data-act="setv" data-k="${k}" data-v="${v}"><span class="radio ${String(Store.settings[k]) === String(v) ? "on" : ""}"></span>
  <span class="grow">${t}${sub ? `<div class="muted">${sub}</div>` : ""}</span></button>`;
const stepper = (t, k, min, max) => `<div class="item"><span class="grow">${t}</span><span class="stepper"><button data-act="step" data-k="${k}" data-d="-1" data-min="${min}" data-max="${max}">−</button>
  <b>${D(Store.settings[k])}</b><button data-act="step" data-k="${k}" data-d="1" data-min="${min}" data-max="${max}">+</button></span></div>`;
on("step", (el) => { const k = el.dataset.k; Store.set({ [k]: Math.min(+el.dataset.max, Math.max(+el.dataset.min, Store.settings[k] + +el.dataset.d)) }); show(); });

async function settingsPage(s) {
  const st = Store.settings;
  const titles = { recitation: "التلاوة", listening: "الاستماع", layout: "هيئة المصحف", hidden: "الآيات المخفية", highlight: "تحديد", theme: "المظهر", mistakes: "الأخطاء",
    session: "بدء وإيقاف الجلسة", test: "وضع الاختبار", translations: "الترجمة", tafsir: "تفسير", data: "استخدام البيانات", delete: "حذف جميع البيانات" };
  let b = "";
  const banner = `<div class="banner"><div class="b">${ic("touch_app")}</div><div><b>التبديل بين الحالتين</b><div class="muted">هل تريد التبديل إلى التلاوة أو الاستماع؟ اضغط مع الاستمرار على الزر الأخضر في شاشة القرآن.</div></div></div>`;
  switch (s.p) {
    case "recitation": {
      const T = TilawaHost;
      b = banner + `<div class="section-t">محرّك التسميع «تلاوة»</div><div class="list">
        <div class="item"><span class="grow">النموذج</span>${[["auto", "تلقائي"], ["lite", "خفيف ٢٥ م.ب"], ["full", "كامل ٦٨ م.ب"]].map(([k, n]) =>
          `<button class="gpill ${st.tilawaTier === k ? "on" : ""}" data-act="setv" data-k="tilawaTier" data-v="${k}">${n}</button>`).join(" ")}</div>
        <div class="item"><span class="grow">${T.ready ? "جاهز — " + esc(T.tier || "") : T.loading ? "جارٍ التحميل…" : T.error ? `<span class="red">تعذّر التحميل</span><div class="muted">${esc(T.error)}</div>` : "لم يُحمَّل بعد"}</span>
        ${T.ready || T.loading ? "" : `<button class="gpill on" data-act="preload">تحميل الآن</button>`}</div></div>
        <div class="note">محرّك «تلاوة» من tilawa.dev (رخصة MIT) — إصدار تجريبي يعمل على جهازك ولا يرسل صوتك. يكشف الكلمة الخاطئة والمتروكة والزائدة والمقطع المتجاوز، ولا يكشف أخطاء الحركات والتجويد بعد.</div>
        <div class="section-t">اكتشاف الأخطاء</div><div class="list">${trow("كشف الأخطاء", "detectMistakes")}</div>
        <div class="section-t">جلسات</div><div class="list">${trow("جلسات قابلة للاستكمال", "resumable", "يستأنف التسميع من آخر كلمة توقفت عندها في المرة القادمة.")}
        ${trow("تحديد الآيات المسمّعة دون خطأ محفوظةً", "autoMemorize", "عند التسميع مع إخفاء الآيات، تُضاف كل آية تسمّعها بلا خطأ إلى محفوظك.")}${trow("إبقاء الشاشة مضاءة أثناء الجلسة", "keepAwake")}</div>`;
      break;
    }
    case "listening":
      b = banner + `<div class="section-t">القارئ</div><div class="list">${RECITERS.map((r) => radioRow("reciter", r.key, r.name)).join("")}</div>
        <div class="section-t">سرعة التلاوة</div><div class="pills">${[0.5, 0.75, 1, 1.25, 1.5, 1.75].map((v) => `<button class="pill ${st.speed === v ? "on" : ""}" data-act="setv" data-k="speed" data-v="${v}">x${D(v)}</button>`).join("")}</div>
        <div class="section-t">التكرار</div><div class="list">${stepper("تكرار كل آية", "repeatAyah", 1, 20)}${stepper("عدد الجولات (تكرار المقطع)", "rounds", 1, 20)}</div>
        <div class="note">تُستعمل الجولات في التلاوة والاستماع: يعاد المقطع المحدد بعدد الجولات.</div>`;
      break;
    case "layout": {
      const tl = (await translationsIndex(BASE)).find((t) => t.key === st.translation);
      b = `<div class="section-t">اختر وضع القراءة</div><div class="list">${radioRow("layout", 0, "مصحف", "صفحات مصحف المدينة كما في المطبوع (٦٠٤ صفحات)")}
        ${radioRow("layout", 1, "نص قرآني", "نص قرآني قابل لتغيير الحجم")}${radioRow("layout", 2, "ترجمة / معاني", tl ? `${tl.author} — ${tl.language}` : "اختر ترجمة من التنزيلات")}</div>
        <div class="section-t">حجم خط النص القرآني</div><div class="card"><input type="range" min="0.7" max="1.8" step="0.05" value="${st.fontScale}" id="fs"></div>`;
      break;
    }
    case "hidden":
      b = `<div class="section-t">تعديلات الآيات</div><div class="list">${trow("إخفاء الآيات", "hideAyat")}${trow("إخفاء علامات الآية", "hideAyahNumbers")}</div>
        <div class="note">قم بإخفاء الكلمات التي لم تتلوها بعد ليساعدك على الحفظ؛ تظهر كل كلمة عند تلاوتها صحيحة.</div>`;
      break;
    case "highlight":
      b = `<div class="section-t">أخطاء</div><div class="list">${trow("تظليل الأخطاء الماضية", "pastMistakes")}</div><div class="note">تظليل الأخطاء التي ترتكبها عادة.</div>`;
      break;
    case "theme":
      b = `<div class="list">${radioRow("theme", 0, "تلقائي")}${radioRow("theme", 1, "فاتح")}${radioRow("theme", 2, "داكن")}</div>`;
      break;
    case "mistakes":
      b = `<div class="section-t">صوت</div><div class="list">${trow("تشغيل صوت", "mistakeSound")}</div><div class="note">صوت يُشغَّل عند اكتشاف خطأ أثناء التلاوة.</div>
        <div class="section-t">اللمسي</div><div class="list">${trow("هز", "mistakeHaptic")}</div><div class="note">اهتزاز عند اكتشاف خطأ (في الأجهزة التي تدعمه).</div>`;
      break;
    case "session":
      b = `<div class="section-t">صوت</div><div class="list">${trow("تشغيل صوت", "sessionSound")}</div><div class="note">صوت عند بدء جلسة التلاوة أو إيقافها.</div>`;
      break;
    case "test":
      b = `<div class="section-t">صوت</div><div class="list">${trow("تشغيل صوت", "testSound")}</div><div class="note">صوت عند إكمال سؤال في وضع الاختبار.</div>`;
      break;
    case "translations": {
      const all = await translationsIndex(BASE);
      const langs = [...new Set(all.map((t) => t.language))];
      b = `<div class="note">اختر ترجمة لتظهر في وضع «ترجمة / معاني» ونافذة الآية.</div>
        <div class="list">${radioRow("translation", "", "بلا ترجمة")}</div>` + langs.map((l) => `<div class="section-t">${esc(l)}</div><div class="list">${all.filter((t) => t.language === l).map((t) => radioRow("translation", t.key, esc(t.author))).join("")}</div>`).join("");
      break;
    }
    case "tafsir":
      b = `<div class="note">التفسير الافتراضي في نافذة الآية.</div><div class="list">${TAFSIRS.map((t) => radioRow("tafsir", t.slug, t.name)).join("")}</div>`;
      break;
    case "data":
      b = `<div class="note">لا يرسل «تعاهُد» صوتك إلى أي خادم: يعمل محرّك التسميع داخل متصفحك. وتُحفظ جلساتك وإحصاءاتك في هذا المتصفح فقط.</div>`;
      break;
    case "delete":
      b = `<div style="text-align:center;padding:20px">${ic("delete", "red")}<p class="big">سيؤدي حذف بياناتك إلى مسح سجل الجلسات والأخطاء والأهداف والمحفوظ.</p>
        <div class="note">لا يمكن التراجع عن هذا الإجراء.</div><button class="gbtn" style="background:var(--red)" data-act="wipe">حذف الكل</button></div>`;
      break;
  }
  $app().innerHTML = topbar(titles[s.p]) + `<div class="scroll">${b}</div>`;
  const fs = document.getElementById("fs"); if (fs) fs.onchange = () => Store.set({ fontScale: +fs.value });
}
on("wipe", () => { if (confirm("ستُحذف الجلسات والأهداف والمحفوظ والأخطاء نهائيًا. متابعة؟")) { Store.clearAll(); home(0); } });
on("preload", () => { TilawaHost.load(Store.settings.tilawaTier).finally(() => show()); show(); });

// ---------------------------------------------------------------- ورد جديد
const gw = { type: "khatma", fromS: 1, toS: 114, perDay: 2, minutes: 15, days: 30, plan: false };
function goalScreen(s) {
  if (s.type && !s._init) { s._init = 1; gw.type = s.type; if (s.type === "memorize") { gw.fromS = 78; gw.perDay = 1; } }
  const from = gw.type === "review" ? 0 : Q.firstOfSurah(Math.min(gw.fromS, gw.toS));
  const to = gw.type === "review" ? AYAH_COUNT - 1 : Q.lastOfSurah(Math.max(gw.fromS, gw.toS));
  const pages = gw.type === "review" ? Math.max(1, Math.round((Store.memCount() * PAGE_COUNT) / AYAH_COUNT)) : Q.ayat[to].page - Q.ayat[from].page + 1;
  const sessions = gw.type === "time" || gw.type === "review" ? gw.days : Math.max(1, Math.ceil(pages / gw.perDay));
  const end = Date.now() + sessions * DAY;
  const types = [["khatma", "ختمة"], ["memorize", "حفظ"], ["review", "مراجعة"], ["time", "وقت يومي"]];
  const desc = { memorize: "حفظ مقدار ثابت كل يوم حتى تتم السور المختارة.", review: "مراجعة جزء من محفوظك كل يوم، يبدأ من أقدم ما راجعته.",
    time: "دقائق ثابتة يوميًا مع القرآن تلاوةً أو استماعًا.", khatma: "قراءة المصحف أو جزء منه في مدة محددة." }[gw.type];
  const sstep = (t, k) => `<div class="item"><span class="grow">${t}: <b>${Q.surah(gw[k]).plain}</b></span><span class="stepper"><button data-act="gws" data-k="${k}" data-d="-1">−</button>
    <b>${D(gw[k])}</b><button data-act="gws" data-k="${k}" data-d="1">+</button></span></div>`;
  let plan = "";
  if (gw.plan && gw.type !== "time") {
    const p0 = Q.ayat[from].page;
    for (let d = 0; d < Math.min(sessions, 30); d++) {
      const p1 = Math.min(PAGE_COUNT, p0 + Math.floor(d * gw.perDay)), p2 = Math.min(PAGE_COUNT, Math.max(p1, p0 + Math.floor((d + 1) * gw.perDay) - 1));
      plan += `<div class="row small" style="padding:3px 0"><span class="grow">${new Date(Date.now() + d * DAY).toLocaleDateString("ar-SA-u-nu-arab-ca-gregory", { weekday: "short", day: "numeric", month: "short" })}</span>
        <span>${gw.type === "review" ? "مراجعة من الأقدم" : `ص ${D(p1)}${p2 > p1 ? " - " + D(p2) : ""} • ${Q.label(Q.firstOfPage(p1))}`}</span></div>`;
    }
  }
  $app().innerHTML = topbar("ورد جديد") + `<div class="scroll">
  <div class="hdr"><h2>نوع الهدف</h2></div><div class="pills">${types.map(([k, n]) => `<button class="pill ${gw.type === k ? "on" : ""}" data-act="gwt" data-k="${k}">${n}</button>`).join("")}</div>
  <div class="note">${desc}</div>
  ${gw.type === "khatma" || gw.type === "memorize" ? `<div class="hdr"><h2>النطاق</h2></div><div class="list">${sstep("من سورة", "fromS")}${sstep("إلى سورة", "toS")}</div>
    <div class="pills">${[[1, 114, "المصحف كاملًا"], [78, 114, "جزء عمّ"], [67, 77, "جزء تبارك"], [2, 2, "البقرة"]].map(([a, z, n]) =>
      `<button class="gpill ${gw.fromS === a && gw.toS === z ? "on" : ""}" data-act="gwr" data-a="${a}" data-z="${z}">${n}</button>`).join("")}</div>` : ""}
  <div class="hdr"><h2>المقدار اليومي</h2></div>
  <div class="card">${gw.type === "time" ? `<b>${D(gw.minutes)} دقيقة يوميًا</b><input type="range" id="gmin" min="5" max="120" step="5" value="${gw.minutes}">`
    : `<b>${D(fmtNum(gw.perDay))} صفحة / يوم</b><input type="range" id="gper" min="0.5" max="20" step="0.5" value="${gw.perDay}">
      <div class="pills" style="padding:4px 0">${[0.5, 1, 2, 5, 10, 20].map((v) => `<button class="gpill ${gw.perDay === v ? "on" : ""}" data-act="gwp" data-v="${v}">${D(v)}</button>`).join("")}</div>`}
    ${gw.type === "time" || gw.type === "review" ? `<div class="row"><span class="grow">المدة بالأيام</span><span class="stepper"><button data-act="gwd" data-d="-1">−</button><b>${D(gw.days)}</b><button data-act="gwd" data-d="1">+</button></span></div>` : ""}</div>
  <div class="hdr"><h2>عاين الخطة</h2></div>
  <div class="card" style="text-align:center"><div class="big">${D(sessions)} جلسة</div>
    <div>${gw.type === "time" ? `${D(gw.minutes)} دقيقة / يوم` : `${D(fmtNum(gw.perDay))} صفحة / يوم`}</div>
    <div>حتى ${fmtDate(end, { day: "numeric", month: "long", year: "numeric" })}</div>
    <button class="gbtn" style="margin-top:8px" data-act="gwplan">${gw.plan ? "إخفاء الخطة" : "اعرض الخطة المخصصة"}</button><div style="text-align:start;margin-top:8px">${plan}</div></div>
  <div class="hdr"><h2>أكّد</h2></div>
  <div class="hold" id="hold"><svg viewBox="0 0 44 44"><circle id="holdc" cx="22" cy="22" r="20" fill="none" stroke="var(--green-deep)" stroke-width="2" stroke-dasharray="125.7" stroke-dashoffset="125.7"/></svg>
    <div class="in">${ic("fingerprint")}</div></div>
  <div style="text-align:center;font-weight:700;padding-bottom:20px">اضغط باستمرار على الإبهام للتعاهد</div></div>`;
  const r = document.getElementById("gper") || document.getElementById("gmin");
  r.oninput = () => { if (r.id === "gper") gw.perDay = Math.max(0.5, +r.value); else gw.minutes = +r.value; };
  r.onchange = () => show();
  const hold = document.getElementById("hold"), circ = document.getElementById("holdc");
  let t0 = 0, raf = 0;
  const tick = () => {
    const p = Math.min(1, (performance.now() - t0) / 1400);
    circ.setAttribute("stroke-dashoffset", 125.7 * (1 - p));
    if (p >= 1) {
      navigator.vibrate && navigator.vibrate(80);
      Store.goals.push({ id: Date.now(), type: gw.type, from, to, perDay: gw.type === "time" ? gw.minutes : gw.perDay, created: dayStart(Date.now()), end, archived: false });
      Store.save(); homeTab = 1; back(); return;
    }
    raf = requestAnimationFrame(tick);
  };
  hold.onpointerdown = (e) => { e.preventDefault(); t0 = performance.now(); raf = requestAnimationFrame(tick); };
  const cancel = () => { cancelAnimationFrame(raf); circ.setAttribute("stroke-dashoffset", 125.7); };
  hold.onpointerup = cancel; hold.onpointerleave = cancel; hold.oncontextmenu = (e) => e.preventDefault();
}
on("gwt", (el) => { gw.type = el.dataset.k; show(); });
on("gws", (el) => { const k = el.dataset.k; gw[k] = Math.min(114, Math.max(1, gw[k] + +el.dataset.d)); if (gw.toS < gw.fromS) gw[k === "fromS" ? "toS" : "fromS"] = gw[k]; show(); });
on("gwr", (el) => { gw.fromS = +el.dataset.a; gw.toS = +el.dataset.z; show(); });
on("gwp", (el) => { gw.perDay = +el.dataset.v; show(); });
on("gwd", (el) => { gw.days = Math.min(365, Math.max(1, gw.days + +el.dataset.d)); show(); });
on("gwplan", () => { gw.plan = !gw.plan; show(); });

// ---------------------------------------------------------------- التشغيل
const SCREENS = {
  home: homeScreen, index: indexScreen, reader: (s) => renderReader(s, $app()), sessions: sessionsScreen, badges: badgesScreen, review: reviewScreen,
  search: searchScreen, account: accountScreen, doc: docScreen, settings: settingsScreen, spage: settingsPage, goal: goalScreen,
};

export function applyTheme() {
  const t = Store.settings.theme;
  const dark = t === 2 || (t === 0 && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121110" : "#f6f7f6");
}
export const rerender = () => show(true);

(async function boot() {
  Store.load();
  applyTheme();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  $app().innerHTML = `<div style="flex:1;display:grid;place-items:center;background:#2fa56a;color:#fff;text-align:center">
    <div><div style="font-size:56px;font-weight:700">تعاهُد</div><div style="font-size:21px;opacity:.85">تعاهدوا القرآن</div><div class="spinner" style="margin:16px auto;border-top-color:#fff"></div></div></div>`;
  await Q.load(BASE);
  history.replaceState({ d: 1 }, "");
  show(true);
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
