"use strict";
/* =====================================================================
   MUSIQUE : chansons, paroles ligne par ligne (prononciation + traduction),
   et création de cartes à partir d'un mot ou d'une ligne.
   Utilise les données et outils de app.js (songs, cards, el, toast, translate…).
   ===================================================================== */

let musicState = "home";      // "home" | "form" | "view"
let currentSongId = null;
let editingSongId = null;
const songById = (id) => songs.find((s) => s.id === id);
const cardCountFor = (title) => cards.filter((c) => (c.theme || "").trim() === title).length;

function showMusic(state) {
  musicState = state;
  $("music-home").hidden = state !== "home";
  $("song-form").hidden = state !== "form";
  $("song-view").hidden = state !== "view";
}

function renderMusic() {
  if (musicState === "view" && songById(currentSongId)) { renderSong(); return; }
  if (musicState === "form") return;
  showMusic("home");
  const list = [...songs].sort((a, b) => (b.created || 0) - (a.created || 0));
  $("song-list").replaceChildren(...(list.length ? list.map((s) => {
    const nLines = s.lines.filter((l) => l.es).length;
    const nCards = cardCountFor(s.title);
    return el("li", { onclick: () => openSong(s.id) },
      el("span", { class: "song-icon", lang: "es", text: "♪" }),
      el("span", { class: "song-text" },
        el("span", { class: "song-title", lang: "es", text: s.title }),
        el("span", { class: "small", text: [s.artist, plural(nLines, "ligne", "lignes"), plural(nCards, "carte", "cartes")].filter(Boolean).join(" · ") })),
      el("span", { class: "chev", text: "›" }));
  }) : [el("li", { class: "empty", text: "Aucune chanson pour l'instant. Ajoute ta première chanson et colle ses paroles." })]));
}

/* ---------------- Formulaire chanson ---------------- */
function openSongForm(id = null) {
  const s = id ? songById(id) : null;
  editingSongId = s ? s.id : null;
  $("song-form-title").textContent = s ? "Modifier la chanson" : "Nouvelle chanson";
  $("s-title").value = s?.title || "";
  $("s-artist").value = s?.artist || "";
  $("s-link").value = s?.link || "";
  $("s-lyrics").value = s ? s.lines.map((l) => l.es).join("\n") : "";
  $("song-delete-btn").hidden = !s;
  setStatus($("song-form-status"), "");
  showMusic("form");
  window.scrollTo(0, 0);
}

function parseLyrics(text, oldLines = []) {
  // Réutilise prononciation et traduction des lignes déjà connues (même texte).
  const pool = new Map();
  for (const l of oldLines) if (l.es) (pool.get(l.es) || pool.set(l.es, []).get(l.es)).push(l);
  const raw = text.replace(/\r/g, "").split("\n").map((l) => l.replace(/[\s　]+$/g, "").replace(/^[\s　]+/g, ""));
  const lines = [];
  for (const es of raw) {
    if (!es) { if (lines.length && lines[lines.length - 1].es) lines.push({ es: "" }); continue; }
    const old = pool.get(es)?.shift();
    lines.push(old ? { ...old } : { es, pron: "", fr: "", pronEdited: false, frEdited: false });
  }
  while (lines.length && !lines[lines.length - 1].es) lines.pop();
  return lines;
}

$("new-song-btn").addEventListener("click", () => openSongForm());
$("song-cancel-btn").addEventListener("click", () => {
  if (editingSongId) { currentSongId = editingSongId; showMusic("view"); renderSong(); }
  else { showMusic("home"); renderMusic(); }
});

$("song-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("s-title").value.trim();
  if (!title) return;
  let link = $("s-link").value.trim();
  if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
  const old = editingSongId ? songById(editingSongId) : null;
  const lines = parseLyrics($("s-lyrics").value, old?.lines || []);
  if (!lines.length) { setStatus($("song-form-status"), "Colle au moins une ligne de paroles.", true); return; }

  let song;
  if (old) {
    // Si le titre change, les cartes de cette chanson suivent (le thème = le titre).
    if (old.title !== title && !songs.some((s) => s !== old && s.title === old.title)) {
      cards.forEach((c) => { if ((c.theme || "").trim() === old.title) c.theme = title; });
      saveCards();
    }
    Object.assign(old, { title, artist: $("s-artist").value.trim(), link, lines });
    song = old;
  } else {
    song = { id: uid(), title, artist: $("s-artist").value.trim(), link, lines, created: Date.now() };
    songs.push(song);
  }
  saveSongs();
  toast(old ? "Chanson modifiée" : "Chanson ajoutée");
  openSong(song.id);
});

$("song-delete-btn").addEventListener("click", () => {
  const s = songById(editingSongId);
  if (!s || !confirm(`Supprimer la chanson « ${s.title} » ? Les cartes déjà créées sont gardées.`)) return;
  songs = songs.filter((x) => x !== s);
  saveSongs();
  editingSongId = currentSongId = null;
  showMusic("home");
  renderMusic();
  toast("Chanson supprimée");
});

/* ---------------- Vue d'une chanson ---------------- */
function openSong(id) {
  currentSongId = id;
  showMusic("view");
  renderSong();
  window.scrollTo(0, 0);
  completeSong(songById(id));
}
$("song-back").addEventListener("click", () => { currentSongId = null; showMusic("home"); renderMusic(); });
$("sv-edit").addEventListener("click", () => openSongForm(currentSongId));
$("sv-translate").addEventListener("click", () => translateSong(songById(currentSongId), true));

function linkLabel(url) {
  if (/youtu\.?be/i.test(url)) return "▶ Écouter sur YouTube";
  if (/spotify/i.test(url)) return "▶ Écouter sur Spotify";
  return "▶ Écouter";
}

function renderSong() {
  const s = songById(currentSongId);
  if (!s) { showMusic("home"); renderMusic(); return; }
  $("sv-title").textContent = s.title;
  $("sv-artist").textContent = s.artist || "";
  const a = $("sv-link");
  a.hidden = !/^https?:\/\//i.test(s.link || "");
  if (!a.hidden) { a.href = s.link; a.textContent = linkLabel(s.link); }
  $("sv-translate").hidden = !(deeplReady() && s.lines.some((l) => l.es && !l.fr));
  $("lyrics").replaceChildren(...s.lines.map((line, i) => lineItem(s, line, i)));
}

const cardEss = () => new Set(cards.map((c) => c.es.trim()));

function lineItem(song, line, i) {
  if (!line.es) return el("li", { class: "stanza", "aria-hidden": "true" });
  const es = el("div", { class: "line-es", lang: "es", text: line.es });
  fillWords(es, line, song);
  const li = el("li", { "data-i": i },
    el("div", { class: "line-main" },
      es,
      el("button", { type: "button", class: "line-btn", "aria-label": "Créer une carte avec cette ligne", text: "＋",
        onclick: () => openSheet({ song, forms: [{ label: "Ligne entière", es: line.es }], pron: line.pron, fr: line.fr }) })),
    el("div", { class: "line-pron", text: line.pron || "…" }),
    el("div", { class: "line-fr" + (line.fr ? "" : " missing"), text: line.fr || "Traduction à compléter" }),
    el("button", { type: "button", class: "link line-edit", text: "✎ corriger", onclick: () => editLine(li, song, i) }));
  if (cardEss().has(line.es.trim())) li.classList.add("is-card");
  return li;
}

async function fillWords(node, line, song) {
  let ws;
  try { ws = await Es.words(line.es); } catch { return; } // sans dictionnaire : la ligne reste en texte simple
  const known = cardEss();
  node.replaceChildren(...ws.map((w) => {
    if (!w.word) return document.createTextNode(w.surface);
    return el("span", {
      class: "w" + (known.has(w.base) || known.has(w.surface) ? " has-card" : ""),
      text: w.surface,
      onclick: () => {
        const forms = [{ label: "Le mot", es: w.base }];
        if (w.surface !== w.base) forms.push({ label: "Comme dans la chanson", es: w.surface });
        openSheet({ song, forms, context: line });
      },
    });
  }));
}

function editLine(li, song, i) {
  const line = song.lines[i];
  const ro = el("input", { type: "text", value: line.pron || "", "aria-label": "Prononciation" });
  const fr = el("input", { type: "text", value: line.fr || "", placeholder: "Traduction", "aria-label": "Traduction" });
  const save = () => {
    const r = ro.value.trim(), f = fr.value.trim();
    if (r !== line.pron) { line.pron = r; line.pronEdited = true; }
    if (f !== line.fr) { line.fr = f; line.frEdited = true; }
    saveSongs();
    li.replaceWith(lineItem(song, line, i));
  };
  const box = el("div", { class: "line-editor" },
    el("label", {}, "Prononciation", ro), el("label", {}, "Traduction", fr),
    el("div", { class: "buttons" },
      el("button", { type: "button", class: "primary", text: "OK", onclick: save }),
      el("button", { type: "button", text: "Annuler", onclick: () => li.replaceWith(lineItem(song, line, i)) })));
  li.querySelector(".line-pron").replaceWith(box);
  li.querySelector(".line-fr").remove();
  li.querySelector(".line-edit").remove();
  fr.focus();
}

/** Calcule la prononciation manquante, puis traduit les lignes sans traduction (si DeepL est réglé). */
async function completeSong(song) {
  if (!song) return;
  const missing = song.lines.filter((l) => l.es && !l.pron && !l.pronEdited);
  if (missing.length) {
    setStatus($("sv-status"), "Calcul de la prononciation…");
    try {
      for (const l of missing) l.pron = await Es.toPron(l.es);
      saveSongs();
      setStatus($("sv-status"), "");
    } catch (e) {
      setStatus($("sv-status"), "Prononciation automatique indisponible (" + e.message + "). Tu peux le corriger ligne par ligne.", true);
    }
    if (currentSongId === song.id && musicState === "view") renderSong();
  }
  await translateSong(song, false);
}

async function translateSong(song, manual) {
  if (!song) return;
  const todo = song.lines.filter((l) => l.es && !l.fr);
  if (!todo.length) { if (manual) setStatus($("sv-status"), "Toutes les lignes sont traduites."); return; }
  if (!deeplReady()) {
    if (manual) setStatus($("sv-status"), `Traduction automatique impossible : ${deeplProblem()}. Utilise ✎ pour traduire à la main.`, true);
    return;
  }
  setStatus($("sv-status"), `Traduction de ${plural(todo.length, "ligne", "lignes")}…`);
  try {
    const out = await translateMany(todo.map((l) => l.es));
    todo.forEach((l, i) => { if (!l.fr && out[i]) l.fr = out[i]; });
    saveSongs();
    setStatus($("sv-status"), "");
  } catch (e) {
    setStatus($("sv-status"), "Traduction impossible (" + e.message + "). Utilise ✎ pour la taper.", true);
  }
  if (currentSongId === song.id && musicState === "view") renderSong();
}

/* ---------------- Feuille « créer une carte » ---------------- */
const shEs = $("sh-es"), shPron = $("sh-pron"), shFr = $("sh-fr"), shTheme = $("sh-theme"), shStatus = $("sheet-status");
let sheetCtx = null, shPronEdited = false, shFrEdited = false, shReq = 0, shTimer;

function openSheet({ song, forms, pron = "", fr = "", context = null }) {
  sheetCtx = { song, forms, context };
  shPronEdited = !!pron;
  shFrEdited = !!fr;
  shReq++;
  $("sheet-title").textContent = forms.length === 1 && forms[0].label === "Ligne entière" ? "Carte : la ligne" : "Carte : le mot";
  shTheme.value = song.title;
  shPron.value = pron;
  shFr.value = fr;
  setStatus(shStatus, context ? `Dans : ${context.es}` : "");
  renderSheetForms(forms[0].es);
  setSheetEs(forms[0].es, !pron, !fr);
  $("sheet-backdrop").hidden = false;
  $("sheet").hidden = false;
  requestAnimationFrame(() => { $("sheet").classList.add("open"); $("sheet-backdrop").classList.add("open"); });
}

function renderSheetForms(selected) {
  const forms = sheetCtx.forms;
  $("sheet-forms").hidden = forms.length < 2;
  $("sheet-forms").replaceChildren(...forms.map((f) => el("button", {
    type: "button", class: f.es === selected ? "on" : "", text: `${f.label} : ${f.es}`,
    onclick: () => { renderSheetForms(f.es); setSheetEs(f.es, true, true); },
  })));
}

function setSheetEs(es, redoPron, redoFr) {
  shEs.value = es;
  if (redoPron) { shPronEdited = false; sheetPron(); }
  if (redoFr) { shFrEdited = false; shFr.value = ""; sheetTranslate(false); }
  const exists = cards.find((c) => c.es.trim() === es.trim());
  if (exists) setStatus(shStatus, `Déjà dans tes cartes (thème « ${themeOf(exists)} »).`, true);
  else if (shStatus.classList.contains("error")) setStatus(shStatus, sheetCtx.context ? `Dans : ${sheetCtx.context.es}` : "");
}

async function sheetPron() {
  const text = shEs.value.trim();
  if (!text) return;
  try {
    const r = await Es.toPron(text);
    if (shEs.value.trim() === text && !shPronEdited) shPron.value = r;
  } catch { /* on laisse le champ à remplir à la main */ }
}

async function sheetTranslate(manual) {
  const text = shEs.value.trim();
  if (!text) return;
  if (!deeplReady()) {
    shFr.placeholder = "à taper toi-même (DeepL pas réglé)";
    if (manual) toast(`Traduction automatique impossible : ${deeplProblem()}.`);
    return;
  }
  const id = ++shReq;
  shFr.placeholder = "traduction…";
  try {
    const fr = await translate(text);
    if (id === shReq && !shFrEdited) shFr.value = fr;
  } catch (e) {
    if (id === shReq) toast("Traduction impossible : " + e.message);
  } finally {
    if (id === shReq) shFr.placeholder = "remplie automatiquement, ou à la main";
  }
}

function closeSheet() {
  $("sheet").classList.remove("open");
  $("sheet-backdrop").classList.remove("open");
  shReq++;
  setTimeout(() => { $("sheet").hidden = true; $("sheet-backdrop").hidden = true; }, 250);
}

shEs.addEventListener("input", () => {
  clearTimeout(shTimer);
  shTimer = setTimeout(() => setSheetEs(shEs.value, !shPronEdited, false), 400);
});
shPron.addEventListener("input", () => { shPronEdited = shPron.value.trim() !== ""; });
shFr.addEventListener("input", () => { shFrEdited = shFr.value.trim() !== ""; });
$("sh-redo-pron").addEventListener("click", () => { shPronEdited = false; sheetPron(); });
$("sh-redo-fr").addEventListener("click", () => { shFrEdited = false; sheetTranslate(true); });
$("sh-speak").addEventListener("click", () => { if (shEs.value.trim()) Es.speak(shEs.value.trim()); });
$("sh-cancel").addEventListener("click", closeSheet);
$("sheet-backdrop").addEventListener("click", closeSheet);

$("sheet").addEventListener("submit", async (e) => {
  e.preventDefault();
  const es = shEs.value.trim();
  if (!es) return;
  const exists = cards.find((c) => c.es.trim() === es);
  if (exists) { setStatus(shStatus, `Déjà dans tes cartes (thème « ${themeOf(exists)} »).`, true); return; }
  if (!shPron.value.trim()) await sheetPron();
  const theme = shTheme.value.trim() || sheetCtx.song.title;
  cards.push({ id: uid(), es, pron: shPron.value.trim(), fr: shFr.value.trim(), theme, situation: "", created: Date.now(), srs: null });
  saveCards();
  closeSheet();
  toast(`Carte ajoutée au thème « ${theme} »`);
  petals(8);
  if (musicState === "view") renderSong();
});
