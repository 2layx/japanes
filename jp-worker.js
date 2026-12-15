"use strict";
/* Travail lourd du japonais, en arrière-plan (Web Worker) pour ne jamais figer la page :
   téléchargement + décompression du dictionnaire kuromoji, découpe des phrases, rōmaji. */

const CDN = "https://cdn.jsdelivr.net/npm/";
const DICT = CDN + "kuromoji@0.1.2/dict/";
let tokenizer = null, util = null, building = null;

function build() {
  if (!building) {
    building = new Promise((resolve, reject) => {
      try {
        importScripts(CDN + "kuromoji@0.1.2/build/kuromoji.js", CDN + "kuroshiro@1.2.0/dist/kuroshiro.min.js");
      } catch (e) {
        reject(new Error("bibliothèques non téléchargées"));
        return;
      }
      const K = self.Kuroshiro && (self.Kuroshiro.default || self.Kuroshiro);
      if (!K || !K.Util || !self.kuromoji) { reject(new Error("bibliothèques incomplètes")); return; }
      util = K.Util;
      self.kuromoji.builder({ dicPath: DICT }).build((err, t) => {
        if (err) reject(new Error("dictionnaire non téléchargé"));
        else { tokenizer = t; resolve(); }
      });
    });
    building.catch(() => { building = null; }); // on pourra réessayer
  }
  return building;
}

const PUNCT = { "。": ". ", "、": ", ", "？": "? ", "?": "? ", "！": "! ", "!": "! ", "「": "\"", "」": "\"", "・": " " };
const isSymbol = (s) => /^[\s\p{P}\p{S}]+$/u.test(s);
const known = (v) => v && v !== "*";
const kataToHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const tokens = (text) => tokenizer.tokenize(text.normalize("NFKC"));

function toRomaji(text) {
  let out = "", prevPos = "", sokuon = false;
  for (const t of tokens(text)) {
    const s = t.surface_form;
    if (isSymbol(s)) { out = out.replace(/\s+$/, "") + (PUNCT[s] ?? s); prevPos = "記号"; sokuon = false; continue; }
    // La prononciation donne les voyelles longues (トーキョー → tōkyō) et は/へ particules → wa/e.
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

function toReading(text) {
  const toks = tokens(text);
  const clean = (s) => kataToHira(s).replace(/[\s\p{P}\p{S}]/gu, "");
  return {
    reading: clean(toks.map((t) => (known(t.reading) ? t.reading : t.surface_form)).join("")),
    pron: clean(toks.map((t) => (known(t.pronunciation) ? t.pronunciation : t.surface_form)).join("")),
  };
}

function words(text) {
  return tokens(text).map((t) => ({
    surface: t.surface_form,
    base: known(t.basic_form) ? t.basic_form : t.surface_form,
    pos: t.pos,
    word: !isSymbol(t.surface_form),
  }));
}

const JOBS = { romaji: toRomaji, reading: toReading, words };

self.onmessage = async (e) => {
  const { id, type, text } = e.data;
  try {
    await build();
    const result = type === "init" ? true : JOBS[type](text);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: err.message || String(err) });
  }
};
