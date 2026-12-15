"use strict";
/* Travail lourd du japonais, en arrière-plan (Web Worker) pour ne jamais figer la page :
   téléchargement + décompression du dictionnaire kuromoji, découpe des phrases, rōmaji.

   Le dictionnaire et les bibliothèques sont dans le dossier de l'appli (vendor/), servis par
   GitHub Pages : plus de CDN. Les chemins sont relatifs à ce fichier.
   (Avec une adresse https:// complète, kuromoji la transforme en « https:/… », que le navigateur
   comprend comme un chemin sur le site lui-même : 404, puis plantage illisible.) */

const KUROMOJI_JS = "vendor/kuromoji/kuromoji.js";
const KUROSHIRO_JS = "vendor/kuroshiro/kuroshiro.min.js";
const DICT = "vendor/kuromoji/dict/";
const DICT_FILES = 12;
let tokenizer = null, util = null, building = null, failBuild = null, loadedFiles = 0;

/* ---------- Téléchargement des fichiers du dictionnaire ----------
   kuromoji utilise XMLHttpRequest puis décompresse lui-même le .gz. On le remplace par une
   version basée sur fetch() qui :
   - donne une raison claire en cas d'échec (fichier, code HTTP, page web reçue…) ;
   - accepte un fichier déjà décompressé par le serveur (Content-Encoding: gzip) : dans ce cas il
     serait décompressé deux fois, alors on le réemballe dans un .gz « non compressé » pour kuromoji. */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** Emballe des octets dans un fichier gzip valide sans compression (blocs « stored »). */
function storedGzip(data) {
  const blocks = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(10 + data.length + blocks * 5 + 8);
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);
  let o = 10;
  for (let b = 0; b < blocks; b++) {
    const start = b * 65535, len = Math.min(65535, data.length - start);
    out[o++] = b === blocks - 1 ? 1 : 0;
    out[o++] = len & 0xff; out[o++] = len >>> 8;
    out[o++] = ~len & 0xff; out[o++] = (~len >>> 8) & 0xff;
    out.set(data.subarray(start, start + len), o);
    o += len;
  }
  const view = new DataView(out.buffer);
  view.setUint32(o, crc32(data), true);
  view.setUint32(o + 4, data.length >>> 0, true);
  return out;
}

class DictRequest {
  open(method, url) { this.url = url; }
  send() {
    const name = String(this.url).split("/").pop();
    fetch(this.url)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`${name} : erreur HTTP ${res.status}` +
            (res.status === 404 ? " (fichier absent du site : dossier vendor mis en ligne ?)" : ""));
        }
        let bytes = new Uint8Array(await res.arrayBuffer());
        if (!(bytes[0] === 0x1f && bytes[1] === 0x8b)) {
          const head = new TextDecoder().decode(bytes.subarray(0, 80)).trim().toLowerCase();
          if (head.startsWith("<")) throw new Error(`${name} : une page web a été reçue au lieu du dictionnaire`);
          if (bytes.length === 0) throw new Error(`${name} : fichier vide`);
          bytes = storedGzip(bytes); // déjà décompressé par le serveur
        }
        this.status = 200;
        this.statusText = "OK";
        this.response = bytes.buffer;
        loadedFiles++;
        self.postMessage({ progress: { loaded: loadedFiles, total: DICT_FILES } });
        try {
          this.onload.call(this);
        } catch (e) {
          throw new Error(`${name} : fichier illisible (${e.message})`);
        }
      })
      .catch((e) => {
        const msg = e instanceof TypeError ? `${name} : téléchargement impossible (connexion ?)` : e.message;
        if (failBuild) failBuild(msg);
      });
  }
}

function build() {
  if (!building) {
    loadedFiles = 0;
    building = new Promise((resolve, reject) => {
      failBuild = (msg) => reject(new Error(msg));
      try {
        importScripts(KUROMOJI_JS, KUROSHIRO_JS);
      } catch (e) {
        reject(new Error("bibliothèques introuvables (dossier vendor mis en ligne ?)"));
        return;
      }
      const K = self.Kuroshiro && (self.Kuroshiro.default || self.Kuroshiro);
      if (!K || !K.Util || !self.kuromoji) { reject(new Error("bibliothèques incomplètes")); return; }
      util = K.Util;
      self.XMLHttpRequest = DictRequest; // utilisé par kuromoji pour lire le dictionnaire
      self.kuromoji.builder({ dicPath: DICT }).build((err, t) => {
        if (err) reject(new Error("dictionnaire : " + (err.message || err)));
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
