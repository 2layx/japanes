"use strict";

/* =====================================================================
   Données (stockées uniquement sur le téléphone, dans localStorage)
   ===================================================================== */
const KEYS = { cards: "jpc.cards", stats: "jpc.stats", settings: "jpc.settings", prefs: "jpc.prefs", songs: "jpc.songs", daily: "jpc.daily" };
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const $ = (id) => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const NO_THEME = "Sans thème";

const STARTER = [
  ["おはようございます", "ohayō gozaimasu", "Bonjour (le matin)", "8 h, tu croises ton voisin."],
  ["こんにちは", "konnichiwa", "Bonjour (la journée)", "14 h, tu entres dans un magasin."],
  ["こんばんは", "konbanwa", "Bonsoir", "20 h, tu croises ta voisine."],
  ["ありがとうございます", "arigatō gozaimasu", "Merci beaucoup", "Un ami t'aide à porter tes sacs."],
  ["どういたしまして", "dō itashimashite", "De rien", "Quelqu'un te dit merci."],
  ["さようなら", "sayōnara", "Au revoir (formel)", "Tu quittes ton professeur."],
  ["じゃあね", "jā ne", "À plus (entre amis)", "Tu quittes un ami après les cours."],
  ["あいさつを練習したいです", "aisatsu o renshū shitai desu", "Je veux pratiquer les salutations.", ""],
];

let cards = load(KEYS.cards, null);
if (!Array.isArray(cards)) {
  cards = STARTER.map(([jp, romaji, fr, situation], i) => ({
    id: "start-" + i, jp, romaji, fr, situation, theme: "Salutations", created: Date.now() + i, srs: null,
  }));
  store(KEYS.cards, cards);
}
let stats = load(KEYS.stats, { streak: 0, best: 0, lastDay: null, days: [] });
let settings = load(KEYS.settings, { key: "", relay: "" });
// Relecture tolérante (espaces collés par erreur…) ; ce qui est stocké n'est pas modifié ici.
settings = { key: cleanKey(settings && settings.key), relay: cleanRelay(settings && settings.relay) };
let prefs = load(KEYS.prefs, { theme: "", mode: "classique" });
// Limite de cartes par jour (révision « Commencer »). Réglable dans Réglages.
const LIMIT_DEFAULTS = { dailyLimit: 20, newLimit: 5 };
const clampInt = (v, min, max, d) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
prefs.dailyLimit = clampInt(prefs.dailyLimit, 1, 500, LIMIT_DEFAULTS.dailyLimit);
prefs.newLimit = clampInt(prefs.newLimit, 0, 500, LIMIT_DEFAULTS.newLimit);

/* Cartes déjà faites aujourd'hui (pour respecter la limite, même en plusieurs séances). */
function daily() {
  let d = load(KEYS.daily, null);
  if (!d || d.day !== Srs.day()) d = { day: Srs.day(), done: [], newDone: 0 };
  return d;
}
function dailyLeft() {
  const d = daily();
  return { left: Math.max(0, prefs.dailyLimit - d.done.length), newLeft: Math.max(0, prefs.newLimit - d.newDone) };
}
function markDone(card, wasNew) {
  const d = daily();
  if (d.done.includes(card.id)) return;
  d.done.push(card.id);
  if (wasNew) d.newDone++;
  store(KEYS.daily, d);
}

let songs = load(KEYS.songs, []);
if (!Array.isArray(songs)) songs = [];

const saveCards = () => store(KEYS.cards, cards);
const saveSongs = () => store(KEYS.songs, songs);
const saveStats = () => store(KEYS.stats, stats);
const themeOf = (c) => (c.theme || "").trim() || NO_THEME;
const themes = () => [...new Set(cards.map(themeOf))].sort((a, b) => a.localeCompare(b, "fr"));

/* =====================================================================
   Petits outils d'interface
   ===================================================================== */
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c != null && c !== false) e.append(c);
  return e;
}

let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

function setStatus(node, msg, isError = false) {
  node.textContent = msg;
  node.classList.toggle("error", isError);
}

function speakButton(text) {
  return el("button", {
    type: "button", class: "speak", "aria-label": "Écouter", text: "🔊",
    onclick: (e) => { e.stopPropagation(); if (!Jp.speak(text)) toast("Synthèse vocale indisponible"); },
  });
}

function petals(count = 16) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = $("petals");
  for (let i = 0; i < count; i++) {
    const p = el("div", { class: "petal" });
    const size = 9 + Math.random() * 9;
    p.style.left = Math.random() * 100 + "vw";
    p.style.width = size + "px";
    p.style.height = size * 0.8 + "px";
    p.style.setProperty("--sway", (20 + Math.random() * 40) * (Math.random() < .5 ? -1 : 1) + "px");
    p.style.animationDuration = 2.8 + Math.random() * 2.2 + "s";
    p.style.animationDelay = Math.random() * 0.7 + "s";
    box.append(p);
    setTimeout(() => p.remove(), 6000);
  }
}

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const intervalLabel = (days) => (days <= 1 ? "demain" : days < 30 ? `dans ${days} j` : `dans ${Math.round(days / 30)} mois`);

/* =====================================================================
   Navigation
   ===================================================================== */
function showView(name) {
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  if (name === "review" && !session) renderHome();
  if (name === "cards") renderCards();
  if (name === "progress") renderProgress();
  if (name === "music") renderMusic();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));

function renderStreakBadge() {
  const n = Srs.currentStreak(stats);
  $("streak-num").textContent = n;
  $("streak-badge").classList.toggle("off", n === 0 || stats.lastDay !== Srs.day());
  $("streak-badge").title = stats.lastDay === Srs.day() ? "Révisé aujourd'hui" : "Pas encore révisé aujourd'hui";
}

/* =====================================================================
   RÉVISER : accueil
   ===================================================================== */
function sessionPool(mode, theme) {
  return cards.filter((c) =>
    c.jp &&
    (!theme || themeOf(c) === theme) &&
    (mode !== "situation" || (c.situation || "").trim()) &&
    (mode !== "inverse" || (c.fr || "").trim())
  );
}

function renderHome() {
  // Thèmes
  const sel = $("theme-select");
  const list = themes();
  if (prefs.theme && !list.includes(prefs.theme)) prefs.theme = "";
  sel.replaceChildren(el("option", { value: "", text: "Tous les thèmes" }), ...list.map((t) => el("option", { value: t, text: t })));
  sel.value = prefs.theme;
  // Mode
  document.querySelectorAll("#mode-select button").forEach((b) => {
    const on = b.dataset.mode === prefs.mode;
    b.classList.toggle("on", on);
    b.setAttribute("aria-checked", on);
  });
  // Cartes du jour
  const pool = sessionPool(prefs.mode, prefs.theme);
  const allDue = pool.filter((c) => Srs.isDue(c.srs));
  const due = Srs.pickDaily(allDue, dailyLeft());
  const waiting = allDue.length - due.length;
  const limitReached = waiting > 0 && dailyLeft().left === 0;
  $("due-count").textContent = due.length;
  $("due-label").textContent = due.length > 1 ? "cartes à réviser aujourd'hui" : "carte à réviser aujourd'hui";
  $("start-btn").disabled = due.length === 0;
  $("start-btn").textContent = due.length ? `Commencer (${due.length})`
    : limitReached ? "Limite du jour atteinte ✓" : "Tout est révisé pour aujourd'hui ✓";
  $("practice-btn").disabled = pool.length === 0;
  let note = "";
  if (!pool.length) {
    note = prefs.mode === "situation" ? "Aucune carte de ce thème n'a de situation. Ajoute-en une dans Cartes."
      : prefs.mode === "inverse" ? "Aucune carte de ce thème n'a de traduction." : "Aucune carte dans ce thème.";
  } else if (waiting > 0) {
    note = `${plural(waiting, "autre carte attend", "autres cartes attendent")} demain (limite : ${prefs.dailyLimit} par jour, dont ${prefs.newLimit} nouvelles).`;
  } else if (!due.length) {
    const next = pool.map((c) => c.srs?.due).filter(Boolean).sort()[0];
    if (next) {
      const [y, m, d] = next.split("-").map(Number);
      const label = next === Srs.addDays(Srs.day(), 1) ? "demain"
        : new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      note = `Prochaine révision : ${label}.`;
    }
  }
  $("home-note").textContent = note;
  renderStreakBadge();
}

$("theme-select").addEventListener("change", (e) => { prefs.theme = e.target.value; store(KEYS.prefs, prefs); renderHome(); });
document.querySelectorAll("#mode-select button").forEach((b) =>
  b.addEventListener("click", () => { prefs.mode = b.dataset.mode; store(KEYS.prefs, prefs); renderHome(); })
);

/* =====================================================================
   RÉVISER : séance
   ===================================================================== */
let session = null;
const current = () => cards.find((c) => c.id === session.queue[session.index]);

function startSession(practice) {
  const pool = sessionPool(prefs.mode, prefs.theme);
  let picked;
  if (practice) {
    picked = pool
      .map((c) => ({ c, w: (c.srs ? c.srs.ef : 2.5) + Math.random() * 0.8 }))
      .sort((a, b) => a.w - b.w)
      .slice(0, 15)
      .map((x) => x.c);
  } else {
    // Dans la limite du jour : cartes ratées, difficiles ou en retard d'abord, un peu de hasard, puis les nouvelles.
    picked = Srs.pickDaily(pool.filter((c) => Srs.isDue(c.srs)), dailyLeft());
  }
  if (!picked.length) return;
  session = {
    mode: prefs.mode, practice, queue: picked.map((c) => c.id), index: 0,
    rated: new Set(), repeats: {}, ok: 0, firstCount: picked.length, petalsDone: false,
  };
  $("home").hidden = true;
  $("done").hidden = true;
  $("session").hidden = false;
  showCard();
}

$("start-btn").addEventListener("click", () => startSession(false));
$("practice-btn").addEventListener("click", () => startSession(true));
$("quit-btn").addEventListener("click", () => endSession(true));

function resetFlip() {
  const f = $("flip");
  f.classList.add("no-anim");
  f.classList.remove("flipped");
  void f.offsetWidth; // applique tout de suite, sans animation
  f.classList.remove("no-anim");
}

function showCard() {
  const c = current();
  const mode = session.mode;
  resetFlip();
  session.revealed = false;
  session.petalsDone = false;

  const done = session.index, total = session.queue.length;
  $("progress-fill").style.width = (done / total) * 100 + "%";
  $("progress-text").textContent = `${done + 1} / ${total}`;

  // Recto
  const front = $("front");
  const tag = el("span", { class: "tag", text: themeOf(c) });
  if (mode === "classique") {
    front.replaceChildren(tag, el("p", { class: "kind", text: "Que veut dire…" }),
      el("p", { class: "jp-big", lang: "ja", text: c.jp }), speakButton(c.jp),
      el("p", { class: "note", text: "Touche la carte pour la retourner" }));
  } else if (mode === "inverse") {
    front.replaceChildren(tag, el("p", { class: "kind", text: "Dis en japonais" }),
      el("p", { class: "fr-big", text: c.fr }),
      el("p", { class: "hint", id: "hint", hidden: "", text: c.romaji }));
  } else {
    front.replaceChildren(tag, el("p", { class: "kind", text: "Situation" }),
      el("p", { class: "situation", text: c.situation }),
      el("p", { class: "note", text: "Que dis-tu en japonais ?" }),
      el("p", { class: "hint", id: "hint", hidden: "", text: c.romaji }));
  }
  $("back").replaceChildren(); // rempli seulement au retournement

  const answering = mode !== "classique";
  $("answer-zone").hidden = !answering;
  $("flip-btn").hidden = answering;
  $("hint-btn").hidden = !c.romaji;
  $("answer").value = "";
  $("verdict").hidden = true;
  $("grade-zone").hidden = true;
  document.querySelectorAll(".grade").forEach((g) => g.classList.remove("suggested"));
}

function fillBack(c) {
  const parts = [el("span", { class: "tag", text: themeOf(c) })];
  if (session.mode === "classique") {
    parts.push(el("p", { class: "jp-mid", lang: "ja", text: c.jp }), el("p", { class: "romaji", text: c.romaji }),
      el("p", { class: "fr", text: c.fr || "(pas de traduction)" }), speakButton(c.jp));
  } else {
    parts.push(el("p", { class: "jp-big", lang: "ja", text: c.jp }), el("p", { class: "romaji", text: c.romaji }),
      speakButton(c.jp));
    if (session.mode === "situation" && c.fr) parts.push(el("p", { class: "note", text: c.fr }));
  }
  $("back").replaceChildren(...parts);
}

function reveal() {
  if (session.revealed) return;
  const c = current();
  session.revealed = true;
  fillBack(c);
  $("flip").classList.add("flipped");
  $("answer-zone").hidden = true;
  $("flip-btn").hidden = true;
  $("grade-zone").hidden = false;
  // Aperçu des prochains intervalles
  if (!session.practice && !session.rated.has(c.id)) {
    $("int-difficile").textContent = intervalLabel(Srs.review(c.srs, "difficile").interval);
    $("int-facile").textContent = intervalLabel(Srs.review(c.srs, "facile").interval);
  } else {
    $("int-difficile").textContent = $("int-facile").textContent = "entraînement";
  }
}

$("flip").addEventListener("click", () => { if (session && session.mode === "classique") reveal(); });
$("flip-btn").addEventListener("click", reveal);
$("reveal-btn").addEventListener("click", reveal);
$("hint-btn").addEventListener("click", () => { const h = $("hint"); if (h) h.hidden = false; });

$("check-btn").addEventListener("click", async () => {
  const answer = $("answer").value.trim();
  if (!answer) { $("answer").focus(); toast("Dis ou écris ta réponse d'abord"); return; }
  const c = current();
  const btn = $("check-btn");
  btn.disabled = true; btn.textContent = "…";
  const v = $("verdict");
  let suggestion = "rate";
  try {
    const r = await Jp.compare(answer, c.jp);
    if (r.result === "ok") {
      v.className = "verdict ok"; v.textContent = "正解 · Correct !"; suggestion = "facile";
      petals(); session.petalsDone = true;
    } else if (r.result === "close") {
      v.className = "verdict close"; v.textContent = `Presque (${Math.round(r.score * 100)} %)`; suggestion = "difficile";
    } else {
      v.className = "verdict wrong"; v.textContent = "Pas tout à fait";
    }
    v.append(el("small", { text: `Compris : ${r.heard || "—"} · attendu : ${r.expected}` }));
  } catch (e) {
    v.className = "verdict close";
    v.textContent = "Vérification automatique indisponible : compare toi-même.";
    v.append(el("small", { text: "Ta réponse : " + answer }));
    suggestion = null;
  } finally {
    btn.disabled = false; btn.textContent = "Vérifier";
  }
  v.hidden = false;
  reveal();
  if (suggestion) document.querySelector(`.grade[data-grade="${suggestion}"]`).classList.add("suggested");
});

document.querySelectorAll(".grade").forEach((b) => b.addEventListener("click", () => grade(b.dataset.grade)));

function grade(g) {
  const c = current();
  const firstTime = !session.rated.has(c.id);
  if (firstTime) {
    session.rated.add(c.id);
    if (g !== "rate") session.ok++;
    if (!session.practice) {
      markDone(c, !c.srs || !c.srs.seen);
      c.srs = Srs.review(c.srs, g);
      saveCards();
    }
  }
  stats = Srs.touchStreak(stats);
  saveStats();
  renderStreakBadge();

  if (g !== "rate" && !session.petalsDone) petals(g === "facile" ? 16 : 8);
  if (g === "rate") {
    // Une carte ratée revient un peu plus loin dans la séance (2 fois au maximum).
    const n = session.repeats[c.id] || 0;
    if (n < 2) {
      session.repeats[c.id] = n + 1;
      const at = Math.min(session.queue.length, session.index + 4);
      session.queue.splice(at, 0, c.id);
    }
  }
  session.index++;
  if (session.index < session.queue.length) showCard();
  else endSession(false);
}

function endSession(quit) {
  if (!session) return;
  const s = session;
  session = null;
  $("session").hidden = true;
  if (quit || s.rated.size === 0) {
    $("home").hidden = false;
    renderHome();
    return;
  }
  $("done").hidden = false;
  $("done-text").textContent =
    `${s.ok} / ${s.rated.size} cartes sues du premier coup. ` +
    `Série : ${plural(Srs.currentStreak(stats), "jour", "jours")} d'affilée.` +
    (s.practice ? " (Entraînement libre : le planning n'a pas changé.)" : "");
  if (s.ok === s.rated.size) petals(24);
}
$("done-btn").addEventListener("click", () => { $("done").hidden = true; $("home").hidden = false; renderHome(); });

/* =====================================================================
   CARTES : liste
   ===================================================================== */
let listTheme = "";

function renderCards() {
  const list = themes();
  if (listTheme && !list.includes(listTheme)) listTheme = "";
  const chip = (value, label) => el("button", {
    type: "button", class: listTheme === value ? "on" : "", text: label,
    onclick: () => { listTheme = value; renderCards(); },
  });
  $("theme-chips").replaceChildren(chip("", `Toutes (${cards.length})`),
    ...list.map((t) => chip(t, `${t} (${cards.filter((c) => themeOf(c) === t).length})`)));
  $("theme-list").replaceChildren(...list.filter((t) => t !== NO_THEME).map((t) => el("option", { value: t })));

  const q = $("search").value.trim().toLowerCase();
  const shown = cards
    .filter((c) => !listTheme || themeOf(c) === listTheme)
    .filter((c) => !q || [c.jp, c.romaji, c.fr, c.situation, c.theme].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) => (b.created || 0) - (a.created || 0));
  $("card-list").replaceChildren(...(shown.length ? shown.map(cardRow) : [el("li", { class: "empty", text: "Aucune carte." })]));
}

const LEVEL_NAMES = { nouvelle: "Nouvelle", "en-cours": "En cours", maitrisee: "Maîtrisée", probleme: "À revoir" };
function cardRow(c) {
  const lvl = Srs.level(c.srs);
  return el("li", { onclick: () => openForm(c.id) },
    el("span", { class: "jp", lang: "ja", text: c.jp }),
    el("span", { class: "meta" },
      el("span", {}, el("span", { class: "dot lvl-" + lvl }), " " + LEVEL_NAMES[lvl]),
      el("span", { text: themeOf(c) })),
    el("span", { class: "romaji", text: c.romaji }),
    el("span", { class: "fr", text: c.fr || "— pas de traduction" }));
}
$("search").addEventListener("input", renderCards);

/* =====================================================================
   CARTES : formulaire (rōmaji + traduction automatiques)
   ===================================================================== */
const fJp = $("f-jp"), fRomaji = $("f-romaji"), fFr = $("f-fr"), fTheme = $("f-theme"), fSituation = $("f-situation");
const formStatus = $("form-status");
let editingId = null, romajiEdited = false, frEdited = false, romajiTimer, frTimer, frRequest = 0;

function openForm(id = null) {
  const c = id ? cards.find((x) => x.id === id) : null;
  editingId = c ? c.id : null;
  romajiEdited = frEdited = !!c;
  frRequest++;
  fJp.value = c?.jp || "";
  fRomaji.value = c?.romaji || "";
  fFr.value = c?.fr || "";
  fTheme.value = c ? c.theme || "" : listTheme && listTheme !== NO_THEME ? listTheme : "";
  fSituation.value = c?.situation || "";
  $("form-title").textContent = c ? "Modifier la carte" : "Nouvelle carte";
  $("save-btn").textContent = c ? "Enregistrer" : "Ajouter";
  $("delete-btn").hidden = !c;
  setStatus(formStatus, c ? "" : deeplReady() ? "" : "Astuce : sans DeepL réglé, tape la traduction toi-même.");
  $("card-form").hidden = false;
  $("new-card-btn").hidden = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (!c) setTimeout(() => fJp.focus(), 50);
}
function closeForm() {
  $("card-form").hidden = true;
  $("new-card-btn").hidden = false;
  editingId = null;
  frRequest++;
}
$("new-card-btn").addEventListener("click", () => openForm());
$("cancel-btn").addEventListener("click", closeForm);

async function fillRomaji() {
  const text = fJp.value.trim();
  if (!text) return;
  try {
    const r = await Jp.toRomaji(text);
    if (fJp.value.trim() === text && !romajiEdited) fRomaji.value = r;
  } catch (e) {
    setStatus(formStatus, "Rōmaji automatique indisponible (" + e.message + "). Tu peux le taper.", true);
  }
}

/* ---------- Réglages DeepL : nettoyage et diagnostic ---------- */
/** Nettoie une clé collée (espaces, retours à la ligne, caractères invisibles, préfixe « DeepL-Auth-Key »). */
function cleanKey(v) {
  return (v || "").replace(/[\s​-‍﻿]+/g, "").replace(/^DeepL-Auth-Key/i, "");
}
/** Nettoie l'adresse du relais : ajoute https:// si besoin, retire « /translate » et les / de fin. */
function cleanRelay(v) {
  let r = (v || "").trim().replace(/[​-‍﻿]/g, "");
  if (!r) return "";
  if (!/^https?:\/\//i.test(r)) r = "https://" + r;
  return r.replace(/\/translate\/?$/i, "").replace(/\/+$/, "");
}
/** Ce qui empêche la traduction, en clair ; "" si tout est prêt. */
function deeplProblem(s = settings) {
  if (!s.key) return "clé DeepL manquante (Réglages)";
  if (!s.relay) return "adresse du relais manquante : DeepL ne peut pas être appelé sans le relais Cloudflare (Réglages)";
  try { new URL(s.relay); } catch { return "adresse du relais invalide (Réglages)"; }
  return "";
}
const deeplReady = () => !deeplProblem();

async function translate(text) {
  const problem = deeplProblem();
  if (problem) throw new Error(problem);
  if (!navigator.onLine) throw new Error("hors connexion");
  const res = await fetch(settings.relay + "/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-DeepL-Key": settings.key },
    body: JSON.stringify({ text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `erreur ${res.status}`);
  return data.translation;
}

/** Traduit plusieurs lignes en une seule demande (paroles de chansons). */
async function translateMany(texts) {
  const problem = deeplProblem();
  if (problem) throw new Error(problem);
  if (!navigator.onLine) throw new Error("hors connexion");
  const out = [];
  for (let i = 0; i < texts.length; i += 40) {
    const res = await fetch(settings.relay + "/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-DeepL-Key": settings.key },
      body: JSON.stringify({ texts: texts.slice(i, i + 40) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `erreur ${res.status}`);
    if (!Array.isArray(data.translations)) throw new Error("relais à mettre à jour (voir le guide)");
    out.push(...data.translations);
  }
  return out;
}

async function fillTranslation(manual) {
  const text = fJp.value.trim();
  if (!text) return;
  if (!deeplReady()) {
    if (manual) setStatus(formStatus, `Traduction automatique impossible : ${deeplProblem()}. Tu peux la taper.`, true);
    return;
  }
  const id = ++frRequest;
  setStatus(formStatus, "Traduction…");
  try {
    const fr = await translate(text);
    if (id !== frRequest || frEdited) return;
    fFr.value = fr;
    setStatus(formStatus, "");
  } catch (e) {
    if (id === frRequest) setStatus(formStatus, "Traduction impossible (" + e.message + "). Tu peux la taper.", true);
  }
}

fJp.addEventListener("input", () => {
  clearTimeout(romajiTimer); clearTimeout(frTimer);
  if (!romajiEdited) romajiTimer = setTimeout(fillRomaji, 400);
  if (!frEdited) frTimer = setTimeout(() => fillTranslation(false), 1200);
});
fRomaji.addEventListener("input", () => { romajiEdited = fRomaji.value.trim() !== ""; });
fFr.addEventListener("input", () => { frEdited = fFr.value.trim() !== ""; });
$("redo-romaji").addEventListener("click", () => { romajiEdited = false; fillRomaji(); });
$("redo-fr").addEventListener("click", () => { frEdited = false; fillTranslation(true); });
$("f-speak").addEventListener("click", () => { if (fJp.value.trim()) Jp.speak(fJp.value.trim()); });

$("card-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const jp = fJp.value.trim();
  if (!jp) return;
  clearTimeout(romajiTimer);
  if (!fRomaji.value.trim()) { romajiEdited = false; await fillRomaji(); }
  const data = {
    jp, romaji: fRomaji.value.trim(), fr: fFr.value.trim(),
    theme: fTheme.value.trim(), situation: fSituation.value.trim(),
  };
  if (editingId) {
    const c = cards.find((x) => x.id === editingId);
    if (c.jp !== data.jp) c.srs = null; // nouveau contenu : on repart de zéro
    Object.assign(c, data);
    toast("Carte modifiée");
    closeForm();
  } else {
    cards.push({ id: uid(), ...data, created: Date.now(), srs: null });
    toast("Carte ajoutée");
    openForm(); // prêt pour la suivante
    fTheme.value = data.theme;
  }
  saveCards();
  renderCards();
});

$("delete-btn").addEventListener("click", () => {
  if (!editingId) return;
  const c = cards.find((x) => x.id === editingId);
  if (!confirm(`Supprimer la carte « ${c.jp} » ?`)) return;
  cards = cards.filter((x) => x.id !== editingId);
  saveCards();
  closeForm();
  renderCards();
  toast("Carte supprimée");
});

/* =====================================================================
   PROGRÈS
   ===================================================================== */
const LEVEL_COLORS = { maitrisee: "var(--red)", "en-cours": "var(--sakura)", probleme: "var(--ink)", nouvelle: "var(--line)" };
const LEVEL_ORDER = ["maitrisee", "en-cours", "probleme", "nouvelle"];
const LEVEL_PLURAL = { maitrisee: "Maîtrisées", "en-cours": "En cours", probleme: "Posent problème", nouvelle: "Nouvelles" };

function renderProgress() {
  $("p-streak").textContent = Srs.currentStreak(stats);
  $("p-best").textContent = stats.best || 0;
  $("p-total").textContent = cards.length;

  // Calendrier des 28 derniers jours (semaines du lundi au dimanche)
  const today = Srs.day();
  const days = new Set(stats.days || []);
  const now = new Date();
  const offset = (now.getDay() + 6) % 7; // 0 = lundi
  const start = Srs.addDays(today, -(21 + offset));
  const cal = ["L", "M", "M", "J", "V", "S", "D"].map((d) => el("span", { text: d, style: "background:none;border:0" }));
  for (let i = 0; i < 28; i++) {
    const d = Srs.addDays(start, i);
    if (d > today) { cal.push(el("span", { style: "opacity:.35" })); continue; }
    cal.push(el("span", { class: (days.has(d) ? "on " : "") + (d === today ? "today" : ""), text: Number(d.slice(8)) }));
  }
  $("calendar").replaceChildren(...cal);

  // Répartition
  const counts = Object.fromEntries(LEVEL_ORDER.map((l) => [l, 0]));
  cards.forEach((c) => counts[Srs.level(c.srs)]++);
  const total = cards.length || 1;
  $("dist").replaceChildren(...LEVEL_ORDER.map((l) => el("div", { style: `width:${(counts[l] / total) * 100}%;background:${LEVEL_COLORS[l]}` })));
  $("legend").replaceChildren(...LEVEL_ORDER.map((l) =>
    el("li", {}, el("span", { class: "dot lvl-" + l }), LEVEL_PLURAL[l], el("b", { text: counts[l] }))));

  // Par thème
  $("themes-table").replaceChildren(...themes().map((t) => {
    const inTheme = cards.filter((c) => themeOf(c) === t);
    const mastered = inTheme.filter((c) => Srs.level(c.srs) === "maitrisee").length;
    const due = inTheme.filter((c) => Srs.isDue(c.srs)).length;
    return el("tr", {},
      el("td", {}, t, el("div", { class: "mini-bar" }, el("div", { style: `width:${(mastered / inTheme.length) * 100}%` }))),
      el("td", { text: `${mastered}/${inTheme.length} maîtrisées · ${due} à réviser` }));
  }));

  // Cartes difficiles
  const problems = cards.filter((c) => Srs.level(c.srs) === "probleme")
    .sort((a, b) => (b.srs.lapses - a.srs.lapses) || (a.srs.ef - b.srs.ef));
  $("problem-list").replaceChildren(...(problems.length
    ? problems.map((c) => el("li", { onclick: () => { showView("cards"); openForm(c.id); } },
        el("span", { class: "jp", lang: "ja", text: c.jp }),
        el("span", { class: "meta", text: plural(c.srs.lapses, "oubli", "oublis") }),
        el("span", { class: "fr", text: c.fr })))
    : [el("li", { class: "empty", text: "Aucune pour l'instant. 頑張って！" })]));
}

/* =====================================================================
   RÉGLAGES
   ===================================================================== */
const sKey = $("s-key"), sRelay = $("s-relay"), settingsStatus = $("settings-status");
sKey.value = settings.key;
sRelay.value = settings.relay;
$("s-show").addEventListener("change", (e) => { sKey.type = e.target.checked ? "text" : "password"; });

function readSettings() {
  settings = { key: cleanKey(sKey.value), relay: cleanRelay(sRelay.value) };
  store(KEYS.settings, settings);
  // On réaffiche les valeurs nettoyées, pour que tu voies exactement ce qui est enregistré.
  sKey.value = settings.key;
  sRelay.value = settings.relay;
}
function settingsSummary() {
  const problem = deeplProblem();
  if (!problem) return ["Enregistré sur ce téléphone. Touche « Tester » pour vérifier.", false];
  if (!settings.key && !settings.relay) return ["Enregistré (vide) : l'appli marche sans traduction automatique.", false];
  return [`Enregistré, mais la traduction ne marchera pas encore : ${problem}.`, true];
}
$("limit-daily").value = prefs.dailyLimit;
$("limit-new").value = prefs.newLimit;
$("limits-form").addEventListener("submit", (e) => {
  e.preventDefault();
  prefs.dailyLimit = clampInt($("limit-daily").value, 1, 500, LIMIT_DEFAULTS.dailyLimit);
  prefs.newLimit = clampInt($("limit-new").value, 0, 500, LIMIT_DEFAULTS.newLimit);
  $("limit-daily").value = prefs.dailyLimit;
  $("limit-new").value = prefs.newLimit;
  store(KEYS.prefs, prefs);
  setStatus($("limits-status"), `Enregistré : ${prefs.dailyLimit} cartes par jour au maximum, dont ${prefs.newLimit} nouvelles.`);
});

$("settings-form").addEventListener("submit", (e) => {
  e.preventDefault();
  readSettings();
  setStatus(settingsStatus, ...settingsSummary());
});
$("test-relay").addEventListener("click", async () => {
  readSettings();
  const problem = deeplProblem();
  if (problem) { setStatus(settingsStatus, "Test impossible : " + problem + ".", true); return; }
  setStatus(settingsStatus, "Test en cours…");
  try {
    const fr = await translate("おはようございます");
    setStatus(settingsStatus, `Ça marche : おはようございます → « ${fr} »`);
  } catch (e) {
    const msg = e instanceof TypeError
      ? "relais injoignable. Vérifie l'adresse du relais et ta connexion (ouvre l'adresse dans Safari : elle doit afficher « Relais DeepL opérationnel »)."
      : e.message;
    setStatus(settingsStatus, "Échec : " + msg, true);
  }
});

$("export-btn").addEventListener("click", async () => {
  const data = { app: "cartes-japonais", version: 3, exported: new Date().toISOString(), cards, stats, songs };
  const name = `cartes-japonais-${Srs.day()}.json`;
  const file = new File([JSON.stringify(data, null, 2)], name, { type: "application/json" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Mes cartes de japonais" });
      setStatus($("backup-status"), "Choisis « Enregistrer dans Fichiers » pour garder la sauvegarde.");
      return;
    }
  } catch (e) {
    if (e.name === "AbortError") return;
  }
  const a = el("a", { href: URL.createObjectURL(file), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  setStatus($("backup-status"), `Fichier « ${name} » créé.`);
});

$("import-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const incoming = Array.isArray(data) ? data : data.cards;
    if (!Array.isArray(incoming)) throw new Error("ce n'est pas une sauvegarde de l'appli");
    const valid = incoming.filter((c) => c && typeof c.jp === "string" && c.jp.trim());
    const incomingSongs = Array.isArray(data.songs)
      ? data.songs.filter((s) => s && typeof s.title === "string" && Array.isArray(s.lines)) : [];
    const songText = incomingSongs.length ? ` et ${incomingSongs.length} chanson(s)` : "";
    if (!confirm(`Importer ${valid.length} carte(s)${songText} ? Ce qui existe déjà (même identifiant) sera remplacé par la version du fichier.`)) return;
    let songsAdded = 0;
    for (const s of incomingSongs) {
      const song = {
        id: s.id || uid(), title: s.title, artist: s.artist || "", link: s.link || "", created: s.created || Date.now(),
        lines: s.lines.filter((l) => l && typeof l.jp === "string")
          .map((l) => ({ jp: l.jp, romaji: l.romaji || "", fr: l.fr || "", romajiEdited: !!l.romajiEdited, frEdited: !!l.frEdited })),
      };
      const i = songs.findIndex((x) => x.id === song.id);
      if (i >= 0) songs[i] = song; else { songs.push(song); songsAdded++; }
    }
    if (incomingSongs.length) saveSongs();
    let added = 0, replaced = 0;
    for (const c of valid) {
      const card = {
        id: c.id || uid(), jp: c.jp.trim(), romaji: c.romaji || "", fr: c.fr || "",
        theme: c.theme || "", situation: c.situation || "", created: c.created || Date.now(),
        srs: c.srs && typeof c.srs === "object" ? c.srs : null,
      };
      const i = cards.findIndex((x) => x.id === card.id);
      if (i >= 0) { cards[i] = card; replaced++; } else { cards.push(card); added++; }
    }
    if (data.stats && typeof data.stats === "object") {
      stats = {
        ...stats,
        best: Math.max(stats.best || 0, data.stats.best || 0),
        days: [...new Set([...(stats.days || []), ...(data.stats.days || [])])].sort(),
        ...(!stats.lastDay || (data.stats.lastDay && data.stats.lastDay > stats.lastDay)
          ? { lastDay: data.stats.lastDay, streak: data.stats.streak } : {}),
      };
      saveStats();
    }
    saveCards();
    renderStreakBadge();
    setStatus($("backup-status"), `Cartes : ${added} ajoutée(s), ${replaced} remplacée(s).` +
      (incomingSongs.length ? ` Chansons : ${songsAdded} ajoutée(s), ${incomingSongs.length - songsAdded} remplacée(s).` : ""));
  } catch (err) {
    setStatus($("backup-status"), "Import impossible : " + err.message, true);
  }
});

function updateVoiceStatus() {
  const ja = window.speechSynthesis ? speechSynthesis.getVoices().filter((v) => /^ja/i.test(v.lang)) : [];
  $("voice-status").textContent = !window.speechSynthesis ? "non disponible sur cet appareil"
    : ja.length ? `voix japonaise trouvée (${ja[0].name})` : "aucune voix japonaise détectée pour l'instant";
}
$("voice-test").addEventListener("click", () => { Jp.speak("こんにちは。日本語を勉強しましょう。"); updateVoiceStatus(); });
if (window.speechSynthesis) speechSynthesis.addEventListener?.("voiceschanged", updateVoiceStatus);

/* =====================================================================
   Démarrage
   ===================================================================== */
renderHome();
updateVoiceStatus();
// Phonétique : chargée en arrière-plan, l'interface est déjà utilisable.
let phonHideTimer;
Jp.onState((state, error, progress) => {
  const pill = $("phon-status");
  clearTimeout(phonHideTimer);
  pill.className = "phon " + state;
  pill.hidden = state === "idle";
  pill.title = "";
  if (state === "loading") {
    const step = progress ? ` ${progress.loaded}/${progress.total}` : "";
    pill.textContent = "Chargement de la phonétique…" + step;
    $("engine-status").textContent = "chargement en arrière-plan…" + step;
  } else if (state === "ready") {
    pill.textContent = "Phonétique prête";
    $("engine-status").textContent = "prêt ✓";
    phonHideTimer = setTimeout(() => { pill.hidden = true; }, 2500);
  } else if (state === "error") {
    // La vraie raison, directement sous le titre (toucher pour réessayer).
    pill.textContent = `Phonétique : ${error} · toucher pour réessayer`;
    pill.title = error;
    $("engine-status").textContent = `indisponible (${error}). L'appli marche quand même : rōmaji et vérification à faire à la main.`;
  }
});
$("phon-status").addEventListener("click", () => { if (Jp.state === "error") Jp.retry(); });
// On attend que la page soit affichée avant de lancer le chargement.
setTimeout(() => Jp.init().catch(() => {}), 300);
// Si l'appli reste ouverte après minuit, on rafraîchit les cartes du jour.
document.addEventListener("visibilitychange", () => { if (!document.hidden && !session) renderHome(); });

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
