"use strict";
/* Moteur japonais : kuromoji (découpe + lectures) et utilitaires de kuroshiro (kana → rōmaji).
   Tout tourne dans le téléphone ; le dictionnaire (~12 Mo) est téléchargé une fois puis mis en cache. */

const Jp = (() => {
  const DICT = "https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/";
  let analyzer = null, util = null, ready = null;

  function init() {
    if (!ready) {
      ready = (async () => {
        const K = window.Kuroshiro && (window.Kuroshiro.default || window.Kuroshiro);
        const A = window.KuromojiAnalyzer && (window.KuromojiAnalyzer.default || window.KuromojiAnalyzer);
        if (!K || !A) throw new Error("bibliothèques non chargées (connexion ?)");
        util = K.Util;
        const a = new A({ dictPath: DICT });
        await a.init();
        analyzer = a;
      })();
      ready.catch(() => { ready = null; }); // permet de réessayer plus tard
    }
    return ready;
  }

  async function tokens(text) {
    await init();
    return analyzer.parse(text.normalize("NFKC"));
  }

  const PUNCT = { "。": ". ", "、": ", ", "？": "? ", "?": "? ", "！": "! ", "!": "! ", "「": "\"", "」": "\"", "・": " " };
  const isSymbol = (s) => /^[\s\p{P}\p{S}]+$/u.test(s);
  const known = (v) => v && v !== "*";
  const kataToHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

  /** Japonais → rōmaji Hepburn (voyelles longues avec macron, particules wa/e/o). */
  async function toRomaji(text) {
    const toks = await tokens(text);
    let out = "", prevPos = "", sokuon = false;
    for (const t of toks) {
      const s = t.surface_form;
      if (isSymbol(s)) { out = out.replace(/\s+$/, "") + (PUNCT[s] ?? s); prevPos = "記号"; sokuon = false; continue; }
      let kana = known(t.pronunciation) ? t.pronunciation : known(t.reading) ? t.reading : s;
      if (s === "を") kana = "オ";
      // Un っ en fin de mot (降っ|て) double la consonne du mot suivant : futte, pas futsute.
      const endsWithSokuon = /[ッっ]$/.test(kana) && kana.length > 1;
      if (endsWithSokuon) kana = kana.slice(0, -1);
      let r = util.kanaToRomaji(kana, "hepburn");
      if (sokuon && /^[bcdfghjkmprstwz]/.test(r)) r = (r.startsWith("ch") ? "t" : r[0]) + r;
      sokuon = endsWithSokuon;
      const afterConjugation = ["動詞", "形容詞", "助動詞"].includes(prevPos);
      const glue =
        out === "" || /\s$/.test(out) || /"$/.test(out) ||
        (t.pos === "助動詞" && afterConjugation) ||
        t.pos_detail_1 === "接尾" ||
        (t.pos_detail_1 === "非自立" && t.pos !== "動詞") ||
        (t.pos === "助詞" && t.pos_detail_1 === "接続助詞");
      out += (glue ? "" : " ") + r;
      prevPos = t.pos;
    }
    return out.replace(/\s+/g, " ").trim();
  }

  /** Découpe une ligne en mots : { surface, base (forme du dictionnaire), word (false = ponctuation/espace) }. */
  async function words(text) {
    const toks = await tokens(text);
    return toks.map((t) => ({
      surface: t.surface_form,
      base: known(t.basic_form) ? t.basic_form : t.surface_form,
      pos: t.pos,
      word: !isSymbol(t.surface_form),
    }));
  }

  /** Lecture hiragana et prononciation, sans ponctuation ni espaces (pour comparer). */
  async function toReading(text) {
    const toks = await tokens(text);
    const clean = (s) => kataToHira(s).replace(/[\s\p{P}\p{S}]/gu, "");
    return {
      reading: clean(toks.map((t) => (known(t.reading) ? t.reading : t.surface_form)).join("")),
      pron: clean(toks.map((t) => (known(t.pronunciation) ? t.pronunciation : t.surface_form)).join("")),
    };
  }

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

  /** Compare une réponse (dictée) à la bonne réponse. → { result: "ok"|"close"|"wrong", score, heard, expected } */
  async function compare(answer, expected) {
    const [a, b] = await Promise.all([toReading(answer), toReading(expected)]);
    const exact = (a.reading && a.reading === b.reading) || (a.pron && a.pron === b.pron);
    const score = Math.max(similarity(a.reading, b.reading), similarity(a.pron, b.pron));
    return {
      result: exact ? "ok" : score >= 0.8 ? "close" : "wrong",
      score,
      heard: a.reading,
      expected: b.reading,
    };
  }

  /* ---------- Synthèse vocale (voix japonaise de l'iPhone) ---------- */
  let jaVoice = null;
  function pickVoice() {
    const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    const ja = voices.filter((v) => /^ja/i.test(v.lang));
    jaVoice = ja.find((v) => /kyoko|o-ren|otoya|hattori/i.test(v.name)) || ja[0] || null;
  }
  if (window.speechSynthesis) {
    pickVoice();
    speechSynthesis.addEventListener?.("voiceschanged", pickVoice);
  }
  function speak(text) {
    if (!window.speechSynthesis) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    if (jaVoice) u.voice = jaVoice;
    u.rate = 0.85;
    speechSynthesis.speak(u);
    return true;
  }

  return { init, toRomaji, toReading, words, compare, similarity, speak };
})();
