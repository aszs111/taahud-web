// حالة التسميع كلمة بكلمة، يحرّكها محرّك «تلاوة».
import { Q, Store, AYAH_COUNT } from "./data.js";

export const HIDDEN = 0, OK = 1, MISSED = 2, WRONG = 3, HINT = 4;
export const key = (id, w) => id * 1000 + w;

export class Engine {
  constructor() {
    this.states = new Map();
    this.onChange = () => {};
    this.onMistake = () => {};
    this.onAyahDone = () => {};
    this.onFinished = () => {};
    this.detectMistakes = true;
  }

  start(from, to, rounds = 1, startWord = 0) {
    this.states.clear(); this.completed = new Set(); this.penalized = new Set();
    this.from = from; this.to = Math.max(from, to); this.rounds = Math.max(1, rounds); this.round = 1;
    this.ayahId = from; this.word = Math.min(startWord, Q.ayat[from].words.length - 1);
    for (let w = 0; w < this.word; w++) this.states.set(key(from, w), OK);
    this.mistakes = 0; this.streak = 0; this.wordsRecited = 0; this.finished = false;
    this.onChange();
  }

  state(id, w) { return this.states.get(key(id, w)) ?? HIDDEN; }

  set(id, w, st) { this.states.set(key(id, w), st); }

  advance() {
    const n = Q.ayat[this.ayahId].words.length;
    if (this.word + 1 < n) { this.word++; return; }
    this.completed.add(this.ayahId);
    this.onAyahDone(this.ayahId);
    if (this.ayahId < this.to) { this.ayahId++; this.word = 0; }
    else if (this.round < this.rounds) { this.round++; this.states.clear(); this.penalized.clear(); this.ayahId = this.from; this.word = 0; }
    else { this.finished = true; this.onFinished(); }
  }

  /** آخر كلمة تلاها القارئ. */
  position(id, w) {
    if (this.finished) return;
    if (id > this.to) this.to = Math.min(AYAH_COUNT - 1, id);
    const target = key(id, w), now = key(this.ayahId, this.word);
    if (target < now) {
      if (id < this.from) return;
      this.ayahId = id; this.word = w;
      const n = Q.ayat[id].words.length;
      if (this.word + 1 < n) this.word++; else if (this.ayahId < this.to) { this.ayahId++; this.word = 0; }
      this.onChange(); return;
    }
    let guard = 0;
    while (!this.finished && key(this.ayahId, this.word) <= target && guard++ < 4000) {
      const st = this.state(this.ayahId, this.word);
      if (st === HIDDEN) { this.set(this.ayahId, this.word, OK); this.streak++; }
      this.wordsRecited++;
      this.advance();
    }
    this.onChange();
  }

  /** خطأ من المحرّك: suspected | confirmed | resolved | uncertain */
  mistake(state, cls, id, w) {
    const k = key(id, w);
    const st = this.states.get(k);
    if (state === "suspected") {
      if (this.detectMistakes && cls !== "added_word" && st !== MISSED) this.states.set(k, WRONG);
    } else if (state === "confirmed") {
      if (!this.detectMistakes) { if (st === WRONG) this.states.set(k, OK); this.onChange(); return; }
      if (cls === "added_word") {
        if (st === undefined || st === HIDDEN || st === OK) this.states.set(k, HINT);
        this.mistakes++; Store.addMistake(id, w); this.onMistake();
      } else {
        this.states.set(k, MISSED);
        if (!this.penalized.has(k)) { this.penalized.add(k); this.mistakes++; Store.addMistake(id, w); this.onMistake(); }
      }
      this.streak = 0;
    } else if (st === WRONG) this.states.set(k, OK);
    this.onChange();
  }

  /** كشف الكلمة الحالية تلميحًا (يُحسب خطأً). */
  hint() {
    if (this.finished) return;
    const k = key(this.ayahId, this.word);
    this.states.set(k, HINT);
    if (!this.penalized.has(k)) { this.penalized.add(k); this.mistakes++; Store.addMistake(this.ayahId, this.word); this.onMistake(); }
    this.streak = 0; this.advance(); this.onChange();
  }

  jumpTo(id) {
    if (id < 0 || id >= AYAH_COUNT) return;
    if (id < this.from) this.from = id;
    if (id > this.to) this.to = id;
    this.ayahId = id; this.word = 0; this.finished = false;
    for (let w = 0; w < Q.ayat[id].words.length; w++) this.states.delete(key(id, w));
    this.onChange();
  }
}

/** رقم كلمة «تلاوة» (من ١) ← رقم كلمتنا (من ٠). */
export function ourWord(s, a, w) {
  const split = s === 15 && a === 7 ? 1 : s === 27 && a === 20 ? 4 : s === 36 && a === 22 ? 1 : 0;
  let i = w - 1;
  if (split && w > split) i--;
  return Math.max(0, Math.min(Q.find(s, a).words.length - 1, i));
}
