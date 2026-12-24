"use strict";
/* Outils pour l'espagnol : prononciation écrite « à la française » (calculée par règles, sans dictionnaire
   ni connexion), comparaison des réponses dictées, et voix espagnole de l'iPhone. */

const Es = (() => {
  const LETTERS = /[\p{L}\p{M}]+/gu;
  const isVowel = (c) => "aeiouáéíóúü".includes(c);
  const WEAK = "iuü";
  const PLAIN = { á: "a", é: "e", í: "i", ó: "o", ú: "u", ü: "u" };
  const SOUND = { a: "a", e: "é", i: "i", o: "o", u: "ou" };
  const JOIN = new Set(["pr", "br", "tr", "dr", "kr", "gr", "fr", "pl", "bl", "kl", "gl", "fl"]);

  /** Découpe un mot en sons : { c: "k" } pour une consonne, { v: "e", accent, weak } pour une voyelle. */
  function units(word) {
    const w = word.normalize("NFC").toLowerCase(), out = [];
    for (let i = 0; i < w.length; i++) {
      const c = w[i], n = w[i + 1] || "", front = "eiéí".includes(n) && n !== "";
      const two = c + n;
      if (two === "ch") { out.push({ c: "tch" }); i++; }
      else if (two === "ll") { out.push({ c: "y" }); i++; }
      else if (two === "rr") { out.push({ c: "rr" }); i++; }
      else if (two === "qu") { out.push({ c: "k" }); i++; }
      else if (c === "g" && n === "u" && "eiéí".includes(w[i + 2] || "-")) { out.push({ c: "g" }); i++; }
      else if (c === "h") continue;
      else if (c === "y") {
        if (w.length === 1 || i === w.length - 1) out.push({ v: "i", weak: true, y: true });
        else out.push({ c: "y" });
      }
      else if (isVowel(c)) out.push({ v: PLAIN[c] || c, accent: "áéíóú".includes(c), weak: WEAK.includes(c) });
      else if (c === "c") out.push({ c: front ? "th" : "k" });
      else if (c === "z") out.push({ c: "th" });
      else if (c === "j" || (c === "g" && front)) out.push({ c: "kh" });
      else if (c === "ñ") out.push({ c: "gn" });
      else if (c === "v") out.push({ c: "b" });
      else if (c === "r") out.push({ c: i === 0 || "nls".includes(w[i - 1]) ? "rr" : "r" });
      else if (c === "x") out.push(i === 0 ? { c: "s" } : { c: "k" }, ...(i === 0 ? [] : [{ c: "s" }]));
      else out.push({ c });
    }
    return out;
  }

  /** Regroupe les sons en syllabes. */
  function syllables(us) {
    const groups = []; // alternance de groupes de consonnes et de noyaux
    for (const u of us) {
      const last = groups[groups.length - 1];
      if (u.c) { if (last && last.type === "c") last.items.push(u); else groups.push({ type: "c", items: [u] }); continue; }
      const prev = last && last.type === "v" ? last.items[last.items.length - 1] : null;
      const same = prev && prev.v === u.v;
      // Diphtongue : au moins une voyelle faible sans accent (ie, ue, ai…). Sinon, deux syllabes (le-er, dí-a).
      const glued = prev && !same && ((prev.weak && !prev.accent) || (u.weak && !u.accent)) &&
        !(prev.weak && !prev.accent && last.items.length > 1 && !u.weak && !last.items[0].weak);
      if (glued) last.items.push(u); else groups.push({ type: "v", items: [u] });
    }
    const syl = [];
    let onset = [];
    groups.forEach((g, i) => {
      if (g.type === "v") { syl.push({ onset, nucleus: g.items, coda: [] }); onset = []; return; }
      if (!syl.length) { onset = g.items; return; }
      const cur = syl[syl.length - 1];
      if (i === groups.length - 1) { cur.coda = g.items; return; }
      const it = g.items, pair = it.length > 1 && JOIN.has(it[it.length - 2].c + it[it.length - 1].c);
      const keep = it.length - (pair ? 2 : 1);
      cur.coda = it.slice(0, keep);
      onset = it.slice(keep);
    });
    return syl;
  }

  function sayNucleus(items) {
    if (items.length === 1) return SOUND[items[0].v];
    // Le centre de la syllabe : la voyelle accentuée, sinon la voyelle forte, sinon la dernière.
    let k = items.findIndex((x) => x.accent);
    if (k < 0) k = items.findIndex((x) => !x.weak);
    if (k < 0) k = items.length - 1;
    return items.map((x, i) => (i === k ? SOUND[x.v] : x.v === "i" ? (i < k ? "y" : "ï") : SOUND[x.v])).join("");
  }

  function pronWord(word) {
    const us = units(word), syl = syllables(us);
    if (!syl.length) return word;
    let stress = syl.findIndex((s) => s.nucleus.some((v) => v.accent));
    if (stress < 0) {
      const lastUnit = us[us.length - 1], lastLetter = word.slice(-1).toLowerCase();
      const open = (lastUnit.v && !lastUnit.y) || lastLetter === "n" || lastLetter === "s";
      stress = open ? Math.max(0, syl.length - 2) : syl.length - 1;
    }
    const text = syl.map((s, i) => {
      const nuc = sayNucleus(s.nucleus);
      let on = s.onset.map((x) => x.c).join("");
      if (on.endsWith("g") && /^[éiyï]/.test(nuc)) on += "u";     // « gué », « gui » se lisent bien en français
      if (/^(y|gn|tch)$/.test(on) && nuc.startsWith("y")) on = on === "y" ? "" : on;
      const coda = s.coda.map((x) => (x.c === "s" ? "ss" : x.c)).join("");
      const t = on + nuc + coda;
      return i === stress && syl.length > 1 ? t.toUpperCase() : t;
    });
    return text.join("-");
  }

  /** « ¿Dónde está? » → « DON-dé éss-TA » */
  const pron = (text) => ((text || "").normalize("NFC").match(LETTERS) || []).map(pronWord).join(" ");
  const toPron = async (text) => pron(text);

  /** Découpe une ligne en mots : { surface, base, word (false = ponctuation ou espace) }. */
  async function words(text) {
    const out = [];
    let at = 0;
    for (const m of text.matchAll(LETTERS)) {
      if (m.index > at) out.push({ surface: text.slice(at, m.index), base: "", word: false });
      out.push({ surface: m[0], base: m[0].toLowerCase(), word: true });
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push({ surface: text.slice(at), base: "", word: false });
    return out;
  }

  /* ---------- Comparaison ---------- */
  const UNITS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece",
    "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés",
    "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
  const TENS = { 3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa" };
  /** La dictée écrit souvent les nombres en chiffres : « 18 » → « dieciocho ». */
  const number = (n) => (n < 30 ? UNITS[n] : n === 100 ? "cien" : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? " y " + UNITS[n % 10] : "") : String(n));
  const clean = (t) => (t || "").normalize("NFC").toLowerCase().replace(/\d+/g, (d) => number(Number(d)))
    .replace(/[^\p{L}\p{M}\d]+/gu, " ").trim();
  const noAccents = (t) => t.replace(/ñ/g, "\u0001").normalize("NFD").replace(/\p{M}+/gu, "").replace(/\u0001/g, "ñ");
  const same = (a, b) => noAccents(clean(a)) === noAccents(clean(b));

  function similarity(a, b) {
    if (!a.length && !b.length) return 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return 1 - prev[b.length] / Math.max(a.length, b.length);
  }

  /** Compare une réponse à la bonne réponse (plusieurs réponses possibles : « amigo / amiga »).
      → { result: "ok"|"close"|"wrong", accents: true si seuls les accents diffèrent, score, heard, expected } */
  async function compare(answer, expected) {
    const a = clean(answer);
    let best = null;
    for (const option of expected.split("/").map((x) => x.trim()).filter(Boolean)) {
      const b = clean(option), exact = a === b, loose = noAccents(a) === noAccents(b);
      const score = loose ? 1 : similarity(noAccents(a), noAccents(b));
      const r = { result: loose ? "ok" : score >= 0.8 ? "close" : "wrong", accents: loose && !exact, score, heard: answer.trim(), expected: option };
      if (!best || r.score > best.score || (r.score === best.score && best.accents && !r.accents)) best = r;
    }
    return best;
  }

  /* ---------- Synthèse vocale (voix d'Espagne si l'iPhone en a une) ---------- */
  let voice = null;
  function pickVoice() {
    const all = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^es/i.test(v.lang));
    const spain = all.filter((v) => /^es[-_]ES/i.test(v.lang));
    voice = spain.find((v) => /m[oó]nica|jorge|marisol/i.test(v.name)) || spain[0] || all[0] || null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    pickVoice();
    speechSynthesis.addEventListener?.("voiceschanged", pickVoice);
  }
  function speak(text) {
    if (!window.speechSynthesis) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\s*\/\s*/g, ", "));
    u.lang = "es-ES";
    if (voice) u.voice = voice;
    u.rate = 0.88;
    speechSynthesis.speak(u);
    return true;
  }

  return { pron, toPron, words, compare, same, similarity, speak };
})();
if (typeof module !== "undefined") module.exports = Es;
