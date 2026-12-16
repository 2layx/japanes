"use strict";
/* Moteur japonais côté page. Le travail lourd (dictionnaire kuromoji, rōmaji) se fait dans
   jp-worker.js, en arrière-plan : la page reste toujours fluide, même pendant le chargement.
   Si le chargement échoue, l'appli fonctionne sans phonétique (rōmaji et vérification à la main). */

const Jp = (() => {
  const TIMEOUT_MS = 120000; // au-delà, on abandonne (connexion trop lente) ; « Réessayer » relance
  let worker = null, ready = null, state = "idle", lastError = "", progress = null;
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();

  function setState(s, err = "") {
    state = s;
    lastError = err;
    if (s !== "loading") progress = null;
    listeners.forEach((fn) => { try { fn(state, lastError, progress); } catch {} });
  }

  function failAll(message) {
    for (const { reject } of pending.values()) reject(new Error(message));
    pending.clear();
  }

  function post(type, text) {
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      worker.postMessage({ id, type, text });
    });
  }

  function init() {
    if (ready) return ready;
    setState("loading");
    ready = new Promise((resolve, reject) => {
      try {
        worker = new Worker("jp-worker.js?v=6");
      } catch (e) {
        reject(new Error("calcul en arrière-plan impossible ici (" + (e.message || e.name) + ")"));
        return;
      }
      worker.onmessage = (e) => {
        if (e.data.progress) { progress = e.data.progress; setState("loading"); return; }
        const job = pending.get(e.data.id);
        if (!job) return;
        pending.delete(e.data.id);
        if (e.data.error) job.reject(new Error(e.data.error));
        else job.resolve(e.data.result);
      };
      worker.onerror = (e) => {
        e.preventDefault?.();
        // Raison réelle : message d'erreur, ou fichier jp-worker.js introuvable.
        const why = e.message
          ? `${e.message.replace(/^Uncaught (Error: )?/, "")}${e.lineno ? ` (ligne ${e.lineno})` : ""}`
          : "jp-worker.js introuvable ou illisible";
        failAll(why);
        reject(new Error(why));
      };
      const timer = setTimeout(() => reject(new Error("chargement trop long")), TIMEOUT_MS);
      post("init").then(
        () => { clearTimeout(timer); resolve(); },
        (e) => { clearTimeout(timer); reject(e); }
      );
    });
    ready.then(
      () => setState("ready"),
      (e) => {
        setState("error", e.message);
        failAll(e.message);
        if (worker) { worker.terminate(); worker = null; }
      }
    );
    return ready;
  }

  function retry() {
    if (state === "loading" || state === "ready") return ready;
    ready = null;
    return init();
  }

  async function call(type, text) {
    if (state === "error") throw new Error("phonétique indisponible");
    await init();
    return post(type, text);
  }

  const toRomaji = (text) => call("romaji", text);
  const toReading = (text) => call("reading", text);
  /** Découpe une ligne en mots : { surface, base (forme du dictionnaire), word (false = ponctuation/espace) }. */
  const words = (text) => call("words", text);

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
    return { result: exact ? "ok" : score >= 0.8 ? "close" : "wrong", score, heard: a.reading, expected: b.reading };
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

  return {
    init, retry, toRomaji, toReading, words, compare, similarity, speak,
    get state() { return state; },
    get error() { return lastError; },
    onState(fn) { listeners.add(fn); fn(state, lastError, progress); },
  };
})();
