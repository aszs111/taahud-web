// أدوات الواجهة المشتركة.
export const BASE = new URL(".", location.href).href;

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const ic = (n, cls = "") => `<span class="ic ${cls}">${n}</span>`;

// ربط الأحداث بالسمات data-act
const ACTIONS = {};
export function on(name, fn) { ACTIONS[name] = fn; }
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const f = ACTIONS[el.dataset.act];
  if (f) { e.preventDefault(); f(el, e); }
});
// ---------------------------------------------------------------- النوافذ
export function modal(html, { center = false, onClose } = {}) {
  closeModal();
  const m = document.createElement("div");
  m.className = "modal" + (center ? " center" : "");
  m.innerHTML = `<div class="sheet"><button class="x" data-act="closeModal">${ic("close")}</button>${html}</div>`;
  m.addEventListener("click", (e) => { if (e.target === m) closeModal(); });
  m._onClose = onClose;
  document.body.appendChild(m);
  return m.querySelector(".sheet");
}
export function closeModal() {
  document.querySelectorAll(".modal").forEach((m) => { m._onClose && m._onClose(); m.remove(); });
}
on("closeModal", closeModal);

export function toast(t, ms = 2500) {
  const d = document.createElement("div");
  d.className = "toast"; d.textContent = t;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), ms);
}

