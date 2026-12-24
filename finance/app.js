"use strict";
const KEY = "fin.data";
const $ = (s, el = document) => el.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- Icônes ---------- */
const P = {
  food: "M5 3v7a3 3 0 0 0 6 0V3M8 3v18M17 3c-2 2-3 5-3 8h4v10V3z",
  out: "M4 8a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 6v12",
  wear: "M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z",
  bag: "M5 8h14l1 13H4zM9 11V7a3 3 0 0 1 6 0v4",
  bus: "M5 4h14v13H5zM5 11h14M8 17v3M16 17v3M8.5 14h.01M15.5 14h.01",
  sub: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  need: "M4 12l5 5L20 6", star: "M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.900l-5.600 3.100 1.300-6.200L3 9.500l6.300-.700z",
  grow: "M4 18l6-6 4 4 6-8M20 13V8h-5", tag: "M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01",
  pocket: "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4zM4 7V5h12v2M16 13.500h.01",
  gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-5 0-5-4-2.500-4S12 7 12 7s0-4 2.500-4S17 7 12 7",
  move: "M4 8h14l-3-3M20 16H6l3 3", del: "M9 5H21v14H9l-6-7zM12 9.500l5 5M17 9.500l-5 5", gear: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", list: "M4 6h16M4 12h16M4 18h10", bar: "M5 20v-7M12 20V5M19 20v-11", ingot: "M7 7h10l4 10H3zM7 7l2 4h8M9 11l-6 6",
  plus: "M12 5v14M5 12h14", left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7", x: "M6 6l12 12M18 6L6 18",
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.tag}"/></svg>`;

/* ---------- Données ---------- */
const CATS = [
  { id: "food", name: "Nourriture", env: "plaisir" }, { id: "out", name: "Sorties", env: "plaisir" },
  { id: "wear", name: "Habits", env: "plaisir" }, { id: "bag", name: "Petits achats", env: "plaisir" },
  { id: "bus", name: "Transport", env: "utile" }, { id: "sub", name: "Abonnements", env: "utile" },
  { id: "need", name: "Autre utile", env: "utile" }, { id: "star", name: "Gros achat", env: "gros" },
  { id: "grow", name: "Investir", env: "entreprise" },
];
const SOURCES = [
  { id: "pocket", name: "Argent de poche" }, { id: "gift", name: "Cadeau" },
  { id: "out", name: "Pour une sortie", env: "plaisir" }, { id: "tag", name: "Autre rentrée" },
];
const seed = () => ({
  app: "finance", version: 1, active: "local",
  wallets: [
    { id: "local", name: "Abidjan", cur: "XOF", pct: { utile: 50, plaisir: 30, gros: 10, entreprise: 10, secours: 0 } },
    { id: "away", name: "À l'étranger", cur: "EUR", pct: { utile: 65, plaisir: 15, gros: 5, entreprise: 10, secours: 5 } },
  ],
  tx: [], goals: [], subs: [], cats: [], kept: {},
});
let db;
try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { db = seed(); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { toast("Impossible d'enregistrer : la mémoire du téléphone est pleine."); }
}
const wallet = () => db.wallets.find((w) => w.id === db.active) || db.wallets[0];
const mine = (list) => list.filter((x) => x.w === db.active);
const txs = () => mine(db.tx);
const cats = () => [...CATS, ...db.cats];
const cat = (id) => cats().find((c) => c.id === id) || { id, name: "Autre", env: "plaisir" };
const f = (n, o) => Money.format(n, wallet().cur, o);
const today = () => Money.day();
const monthName = (m, o = { month: "long", year: "numeric" }) => new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString("fr-FR", o);
const dayName = (d) => {
  if (d === today()) return "Aujourd'hui";
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d === Money.day(y)) return "Hier";
  return new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
};
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function add(t) {
  const x = { id: uid(), w: db.active, date: today(), at: Date.now(), ...t };
  db.tx.push(x); save(); return x;
}
function remove(id) {
  const i = db.tx.findIndex((t) => t.id === id); if (i < 0) return;
  const [t] = db.tx.splice(i, 1); save(); draw();
  toast("Opération supprimée.", () => { db.tx.push(t); save(); draw(); });
}

/* ---------- Message en bas, avec « Annuler » ---------- */
let toastTimer;
function toast(text, undo) {
  const el = $("#toast");
  el.innerHTML = `<span>${esc(text)}</span>` + (undo ? "<button type=\"button\">Annuler</button>" : "");
  if (undo) $("button", el).onclick = () => { el.classList.remove("on"); undo(); };
  // Une fenêtre ouverte passe au-dessus de tout : le message doit être dedans pour se voir.
  ($("#sheet").open ? $("#sheet") : document.body).append(el);
  el.classList.add("on"); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("on"), undo ? 6000 : 3500);
}

/* ---------- Écrans ---------- */
let view = "home", month = today().slice(0, 7);
const views = { home: drawHome, list: drawList, save: drawSave, month: drawMonth, set: drawSet };
function draw() {
  $("#wallet").textContent = wallet().name;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-current", b.dataset.view === view ? "page" : "false"));
  $("#main").innerHTML = views[view]();
}
function go(v) { view = v; $("#toast").classList.remove("on"); if (v === "month") month = today().slice(0, 7); draw(); scrollTo(0, 0); }

const stack = (b) => {
  const pos = Money.ENV.filter((e) => b[e.id] > 0);
  return pos.length ? `<div class="stack" aria-hidden="true">${pos.map((e) => `<i class="c-${e.id}" style="flex-grow:${b[e.id]}"></i>`).join("")}</div>` : `<div class="stack empty" aria-hidden="true"><i></i></div>`;
};

function drawHome() {
  const all = txs(), b = Money.balances(all), m = today().slice(0, 7), prev = Money.shift(m, -1);
  const before = Money.balances(all, Money.lastDay(prev));
  const free = b.utile + b.plaisir, saved = b.gros + b.entreprise + b.secours;
  const left = Number(Money.lastDay(m).slice(8)) - Number(today().slice(8)) + 1;
  const perDay = Money.CUR[wallet().cur].dec ? Math.floor(free / left / 100) * 100 : Math.floor(free / left / 50) * 50;
  const rest = Math.min(before.utile, b.utile);
  const now = { in: {}, out: {} };
  for (const t of all) if (t.date.slice(0, 7) === m) for (const [id, n] of Object.entries(Money.effect(t))) { const s = n > 0 ? "in" : "out"; now[s][id] = (now[s][id] || 0) + Math.abs(n); }

  let h = `<section class="hero"><p>Tu peux dépenser</p><p class="big${free < 0 ? " neg" : ""}">${f(free)}</p>${stack(b)}
    <p class="under">${all.length ? (perDay > 0 && left > 1 ? `Environ ${f(perDay)} par jour jusqu'à la fin du mois. ` : "") + `Épargne : ${f(saved)}` : "Entre ton argent du mois, l'appli le répartit toute seule."}</p>
    ${all.length ? "" : `<button class="btn wide" data-do="in">Entrer mon argent</button>`}</section>`;
  if (rest > 0 && !db.kept[db.active + prev]) h += `<section class="note"><p><b>Il te reste ${f(rest)} d'Utile de ${monthName(prev, { month: "long" })}.</b> Tu le mets dans ton Secours ?</p>
    <div class="row"><button class="btn" data-do="sweep">Mettre au Secours</button><button class="btn quiet" data-do="keep">Le garder</button></div></section>`;
  h += `<section class="envs">` + Money.ENV.map((e) => {
    const had = before[e.id] + (now.in[e.id] || 0), out = now.out[e.id] || 0, r = had > 0 ? Math.max(0, Math.min(1, b[e.id] / had)) : 0;
    const line = b[e.id] < 0 ? `Dépassé de ${f(-b[e.id])}` : e.saving ? e.what : had > 0 ? `${f(out)} dépensés sur ${f(had)}` : e.what;
    return `<div class="env c-${e.id}${b[e.id] < 0 ? " over" : ""}"><div class="top"><h2>${e.name}</h2><b>${f(b[e.id])}</b></div>
      ${e.saving ? "" : `<div class="bar"><i style="width:${(r * 100).toFixed(1)}%"></i></div>`}<p>${line}</p></div>`;
  }).join("") + `</section><div class="row"><button class="btn quiet" data-do="move">Déplacer entre enveloppes</button></div>`;

  const subs = mine(db.subs), pay = subs.filter((s) => s.who === "me");
  h += `<section><div class="head"><h2 class="h">Abonnements</h2><button class="link" data-do="sub">Ajouter</button></div>`;
  h += subs.length ? `<p class="dim">${f(pay.reduce((s, x) => s + x.amount, 0))} par mois à ta charge</p><ul class="lines">` + subs.map((s) => {
    const paid = all.find((t) => t.sub === s.id && t.date.slice(0, 7) === m);
    return `<li><button class="line" data-do="sub" data-id="${s.id}"><span><b>${esc(s.name)}</b><small>${s.who === "me" ? `Payé par toi, vers le ${s.day}` : "Payé par tes parents"}</small></span><span class="amt">${f(s.amount)}</span></button>
      ${s.who === "me" ? `<button class="tick${paid ? " on" : ""}" data-do="paid" data-id="${s.id}" aria-pressed="${!!paid}" aria-label="${esc(s.name)} payé ce mois-ci">${icon("need")}</button>` : ""}</li>`;
  }).join("") + `</ul>` : `<p class="dim">Ajoute tes abonnements pour savoir combien ils te coûtent vraiment chaque mois.</p>`;
  return h + `</section>`;
}

function lineOf(t) {
  let title, sub, amt, ic, cls = "";
  if (t.type === "move") { title = `${Money.envName(t.from)} vers ${Money.envName(t.to)}`; sub = t.note || "Déplacement"; amt = f(t.amount); ic = "move"; }
  else if (t.type === "in") {
    const s = SOURCES.find((x) => x.id === t.src) || { name: "Rentrée", id: "tag" };
    title = t.start ? "Épargne de départ" : t.project ? `Retour de ${t.project}` : t.note || s.name; ic = t.start ? "ingot" : t.project ? "grow" : s.id; cls = " plus";
    sub = t.split ? "Réparti dans tes enveloppes" : Money.envName(t.env); amt = f(t.amount, { sign: true });
  } else { const c = cat(t.cat); title = t.project || t.note || c.name; sub = (t.project || t.note ? c.name + ", " : "") + Money.envName(t.env); amt = f(-t.amount); ic = P[c.id] ? c.id : "tag"; }
  return `<li><button class="line" data-do="edit" data-id="${t.id}"><i class="ic">${icon(ic)}</i><span><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="amt${cls}">${amt}</span></button></li>`;
}
function drawList() {
  const all = [...txs()].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  if (!all.length) return `<h1>Opérations</h1><p class="empty-t">Rien pour l'instant. Touche le bouton + pour ajouter une dépense ou une rentrée.</p>`;
  let h = "<h1>Opérations</h1>", d = "";
  for (const t of all) { if (t.date !== d) { if (d) h += "</ul>"; d = t.date; h += `<h2 class="date">${dayName(d)}</h2><ul class="lines">`; } h += lineOf(t); }
  return h + "</ul>";
}

function drawSave() {
  const all = txs(), b = Money.balances(all), pace = Money.pace(all, "gros");
  const bought = (g) => g.tx && db.tx.some((t) => t.id === g.tx);
  const goals = mine(db.goals), open = Money.fillGoals(goals.filter((g) => !bought(g)), b.gros), done = goals.filter(bought);
  let need = 0;
  let h = `<h1>Épargne</h1>${all.some((t) => t.start) ? "" : `<section class="note"><p><b>Tu avais déjà de l'argent de côté ?</b> Ajoute-le directement dans tes épargnes, sans le répartir.</p><div class="row"><button class="btn" data-do="start">Ajouter mon épargne</button></div></section>`}<section><div class="head"><h2 class="h">Gros achats</h2><b class="gold">${f(b.gros)}</b></div>`;
  h += open.length ? open.map((g) => {
    need += g.target - g.have; const full = g.have >= g.target, n = pace > 0 ? Math.ceil(need / pace) : 0;
    return `<div class="goal"><div class="top"><button class="link name" data-do="goal" data-id="${g.id}">${esc(g.name)}</button><span>${f(g.have)} sur ${f(g.target)}</span></div>
      <div class="bar thick"><i style="width:${(g.have / g.target * 100).toFixed(1)}%"></i></div>
      ${full ? `<button class="btn" data-do="buy" data-id="${g.id}">Je l'ai acheté</button>` : `<p class="dim">Il manque ${f(g.target - g.have)}${n ? `, encore ${n} mois à ton rythme (${f(pace)} par mois)` : ""}.</p>`}</div>`;
  }).join("") : `<p class="dim">Donne un nom et un prix à ce que tu veux t'offrir. La barre se remplit à chaque rentrée d'argent.</p>`;
  h += `<button class="btn quiet" data-do="goal">Ajouter un objectif</button>${done.length ? `<p class="dim">Déjà achetés : ${done.map((g) => esc(g.name)).join(", ")}</p>` : ""}</section>`;

  const pr = Money.projects(all);
  h += `<section><div class="head"><h2 class="h">Entreprise</h2><b class="gold">${f(b.entreprise)}</b></div>
    <p class="dim">Ta règle : cet argent ne sort que s'il doit revenir en plus grand.</p>
    ${pr.map((p) => { const d = p.back - p.out; return `<div class="proj"><div class="top"><b>${esc(p.name)}</b><span class="${d > 0 ? "plus" : ""}">${d > 0 ? `${f(d, { sign: true })} gagnés` : d === 0 ? "Remboursé, pas encore de gain" : `Encore ${f(-d)} à récupérer`}</span></div>
      <p class="dim">${f(p.out)} investis, ${f(p.back)} revenus</p></div>`; }).join("")}
    <div class="row"><button class="btn quiet" data-do="invest">Investir</button>${pr.length ? `<button class="btn quiet" data-do="back">Argent revenu</button>` : ""}</div></section>`;
  const u = Money.month(all, Money.shift(today().slice(0, 7), -1));
  h += `<section><div class="head"><h2 class="h">Secours</h2><b class="gold">${f(b.secours)}</b></div>
    <p class="dim">${u.spent > 0 && b.secours > 0 ? `De quoi tenir ${(b.secours / u.spent).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} mois au rythme du mois dernier.` : "Il se remplit avec le reste de ton enveloppe Utile à la fin du mois. Tu peux aussi lui donner un pourcentage dans les réglages."}</p>
    ${b.secours > 0 ? `<button class="btn quiet" data-do="move" data-from="secours">M'en servir</button>` : ""}</section>`;
  return h;
}

function drawMonth() {
  const r = Money.month(txs(), month), p = Money.month(txs(), Money.shift(month, -1)), cur = today().slice(0, 7);
  let h = `<div class="nav"><button data-do="prev" aria-label="Mois précédent">${icon("left")}</button><h1>${monthName(month)}</h1><button data-do="next" aria-label="Mois suivant"${month >= cur ? " disabled" : ""}>${icon("right")}</button></div>`;
  if (!r.count) return h + `<p class="empty-t">Aucune opération ce mois-là.</p>`;
  const list = Object.entries(r.byCat).sort((a, b) => b[1] - a[1]), max = list.length ? list[0][1] : 1;
  h += `<dl class="sum"><div><dt>Entré</dt><dd>${f(r.income)}</dd></div><div><dt>Dépensé</dt><dd>${f(r.spent)}</dd></div><div><dt>Épargné</dt><dd class="gold">${f(r.saved)}</dd></div></dl>`;
  if (list.length) {
    const d = r.spent - p.spent;
    h += `<p class="say">${cat(list[0][0]).name}, c'est ce qui te coûte le plus : ${Math.round(list[0][1] / r.spent * 100)} % de tes dépenses.${p.spent && month !== cur ? ` En tout, ${d === 0 ? "autant" : f(Math.abs(d)) + (d < 0 ? " de moins" : " de plus")} qu'en ${monthName(Money.shift(month, -1), { month: "long" })}.` : ""}</p>
      <h2 class="h">Où part ton argent</h2><ul class="cats">${list.map(([id, n]) => `<li class="c-${cat(id).env}"><span>${esc(cat(id).name)}</span><b>${f(n)}</b><div class="bar"><i style="width:${(n / max * 100).toFixed(1)}%"></i></div></li>`).join("")}</ul>`;
  }
  if (r.invested || r.returned) h += `<p class="dim">Entreprise : ${f(r.invested)} investis, ${f(r.returned)} revenus. Compté à part de tes dépenses.</p>`;
  return h;
}

let draftPct = null;
function drawSet() {
  const w = wallet(), pct = draftPct || w.pct, total = Money.ENV.reduce((s, e) => s + pct[e.id], 0), changed = draftPct && Money.ENV.some((e) => draftPct[e.id] !== w.pct[e.id]);
  return `<h1>Réglages</h1>
  <section><h2 class="h">Où tu vis</h2><p class="dim">Chaque lieu a sa devise, ses pourcentages et son propre argent. Changer de lieu ne convertit rien et n'efface rien.</p>
    <div class="pick">${db.wallets.map((x) => `<button data-do="wallet" data-id="${x.id}" aria-pressed="${x.id === db.active}"><b>${esc(x.name)}</b><small>${Money.CUR[x.cur].name}</small></button>`).join("")}</div>
    <label>Nom du lieu<input id="w-name" maxlength="24" value="${esc(w.name)}"></label>
    <label>Devise<select id="w-cur"${txs().length || mine(db.goals).length || mine(db.subs).length ? " disabled" : ""}>${Object.entries(Money.CUR).map(([k, c]) => `<option value="${k}"${k === w.cur ? " selected" : ""}>${c.name} (${c.sign})</option>`).join("")}</select></label>
    ${txs().length || mine(db.goals).length || mine(db.subs).length ? `<p class="dim">La devise est bloquée, car tu as déjà des montants ici. Pour une autre devise, change de lieu.</p>` : ""}</section>
  <section><h2 class="h">Répartition de ton argent</h2><p class="dim">S'applique à tes prochaines rentrées. Ce qui est déjà réparti ne bouge pas.</p>
    <ul class="pcts">${Money.ENV.map((e) => `<li class="c-${e.id}"><span>${e.name}</span><button data-do="pct" data-id="${e.id}" data-n="-5" aria-label="${e.name} : 5 de moins">−</button><b>${pct[e.id]} %</b><button data-do="pct" data-id="${e.id}" data-n="5" aria-label="${e.name} : 5 de plus">+</button></li>`).join("")}</ul>
    <p class="total${total === 100 ? "" : " bad"}">Total ${total} %${total === 100 ? "" : total < 100 ? ` : il manque ${100 - total} %` : ` : ${total - 100} % en trop`}</p>
    ${changed ? `<div class="row"><button class="btn" data-do="savepct"${total === 100 ? "" : " disabled"}>Enregistrer</button><button class="btn quiet" data-do="undopct">Annuler</button></div>` : ""}</section>
  <section><h2 class="h">Tes catégories</h2>${db.cats.length ? `<ul class="lines">${db.cats.map((c) => `<li><span class="line"><span><b>${esc(c.name)}</b><small>${Money.envName(c.env)}</small></span></span><button class="tick" data-do="delcat" data-id="${c.id}" aria-label="Supprimer ${esc(c.name)}">${icon("x")}</button></li>`).join("")}</ul>` : `<p class="dim">Il y a déjà ${CATS.length} catégories. Tu peux ajouter les tiennes.</p>`}
    <button class="btn quiet" data-do="cat">Ajouter une catégorie</button></section>
  <section><h2 class="h">Sauvegarde</h2><p class="dim">Tes chiffres restent sur ce téléphone, ils ne sont envoyés nulle part. Fais une copie une fois par mois.</p>
    <div class="row"><button class="btn" data-do="export">Faire une copie</button><button class="btn quiet" data-do="import">Reprendre une copie</button></div><input type="file" id="file" accept=".json,application/json" hidden></section>`;
}

/* ---------- Fenêtre du bas ---------- */
const sheet = () => $("#sheet");
function open(html) { $("#sheet-in").innerHTML = html; if (!sheet().open) sheet().showModal(); $("#sheet-in").scrollTop = 0; }
function close() { document.body.append($("#toast")); sheet().close(); pad = null; }
const headOf = (t) => `<div class="s-head"><h2>${t}</h2><button type="button" class="x" data-do="close" aria-label="Fermer">${icon("x")}</button></div>`;

/* Saisie rapide : le montant, puis la catégorie, et c'est enregistré. */
let pad = null;
function openPad(kind = "out") { pad = { kind, text: "" }; drawPad(); }
function drawPad() {
  const cur = wallet().cur, n = Money.parse(pad.text, cur), out = pad.kind === "out", dec = Money.CUR[cur].dec;
  const s = n && !out ? Money.split(n, wallet().pct) : null;
  const shown = pad.text ? (pad.text.split(",")[0] || "0").replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + (pad.text.includes(",") ? "," + pad.text.split(",")[1] : "") : "0";
  open(`<div class="s-head"><div class="seg"><button data-do="kind" data-k="out" aria-pressed="${out}">Dépense</button><button data-do="kind" data-k="in" aria-pressed="${!out}">Rentrée</button></div><button type="button" class="x" data-do="close" aria-label="Fermer">${icon("x")}</button></div>
    <p class="entry${n ? "" : " zero"}" aria-live="polite">${shown}\u00a0${Money.CUR[cur].sign}</p>
    <p class="hint">${out ? "Touche une catégorie pour enregistrer" : s ? Money.ENV.filter((e) => s[e.id]).map((e) => `${e.name} ${f(s[e.id])}`).join(" · ") : "Touche d'où vient l'argent pour enregistrer"}</p>
    <div class="chips">${(out ? cats() : SOURCES).map((c) => `<button data-do="pick" data-id="${c.id}"${n ? "" : " disabled"} class="${out ? "c-" + c.env : ""}">${icon(P[c.id] ? c.id : "tag")}<span>${esc(c.name)}</span></button>`).join("")}</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, dec ? "," : "000", 0, "del"].map((k) => `<button data-do="key" data-k="${k}"${k === "del" ? ' aria-label="Effacer"' : ""}>${k === "del" ? icon("del") : k}</button>`).join("")}</div>`);
}
function key(k) {
  let t = pad.text;
  if (k === "del") t = t.slice(0, -1);
  else if (k === ",") { if (!t.includes(",")) t = (t || "0") + ","; }
  else if (t.includes(",") && t.split(",")[1].length >= 2) return;
  else if (t.replace(",", "").length + k.length > 10) return;
  else t = (t === "0" ? "" : t) + k;
  if (/^0+$/.test(t)) t = "0";
  pad.text = t; drawPad();
}
function pick(id) {
  const n = Money.parse(pad.text, wallet().cur); if (!n) return;
  if (pad.kind === "in") {
    const s = SOURCES.find((x) => x.id === id);
    const t = add({ type: "in", src: id, amount: n, ...(s.env ? { env: s.env } : { pct: { ...wallet().pct }, split: Money.split(n, wallet().pct) }) });
    close(); draw(); return toast(s.env ? `${f(n)} ajoutés dans ${Money.envName(s.env)}.` : `${f(n)} répartis dans tes enveloppes.`, () => { drop(t.id); });
  }
  const c = cat(id);
  if (c.env === "entreprise") return openInvest("out", n);
  spend({ cat: id, env: c.env, amount: n });
}
const drop = (id) => { db.tx = db.tx.filter((t) => t.id !== id); save(); draw(); };
function spend(t) {
  const x = add({ type: "out", ...t }); close(); draw();
  const b = Money.balances(txs())[t.env];
  toast(b < 0 ? `Enregistré. ${Money.envName(t.env)} est dépassé de ${f(-b)}.` : `${f(t.amount)} en ${cat(t.cat).name}. Reste ${f(b)}.`, () => drop(x.id));
  return x;
}

/* Formulaires */
const field = (label, id, attrs = "", value = "") => `<label>${label}<input id="${id}" ${attrs} value="${esc(value)}"></label>`;
const amountField = (value, label = `Montant (${Money.CUR[wallet().cur].sign})`) => field(label, "f-amount", 'inputmode="decimal" autocomplete="off" required', value ? Money.format(value, wallet().cur).replace(/[^\d,]/g, "") : "");
const choose = (label, id, items, sel) => `<label>${label}<select id="${id}">${items.map(([v, n]) => `<option value="${v}"${v === sel ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
let submit = null;
function form(title, body, ok, onOk, extra = "") {
  submit = onOk;
  open(headOf(title) + `<form id="form" novalidate>${body}<p class="err" id="err" role="alert"></p><button class="btn wide">${ok}</button>${extra}</form>`);
}
const val = (id) => $("#" + id).value.trim();
const amount = () => Money.parse(val("f-amount"), wallet().cur);
const fail = (t) => { $("#err").textContent = t; return false; };

function openInvest(type, n = 0) {
  const names = Money.projects(txs()).map((p) => p.name), out = type === "out";
  form(out ? "Investir" : "Argent revenu", (out ? `<p class="dim">Cet argent doit te rapporter plus que ce que tu sors. Sinon, prends-le ailleurs.</p>` : `<p class="dim">Tout retourne dans ton enveloppe Entreprise.</p>`) + amountField(n)
    + (out ? field("Pour quel projet ?", "f-project", 'maxlength="40" list="projs" autocomplete="off"', "") + `<datalist id="projs">${names.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>` : choose("De quel projet ?", "f-project", names.map((x) => [x, x]), names[names.length - 1])),
    out ? "Investir" : "Ajouter", () => {
      const a = amount(), p = val("f-project"); if (!a) return fail("Entre un montant."); if (!p) return fail("Donne un nom au projet, pour suivre ce qu'il rapporte.");
      if (!out) { const t = add({ type: "in", env: "entreprise", project: p, amount: a }); close(); draw(); return toast(`${f(a)} revenus de ${p}.`, () => drop(t.id)); }
      const b = Money.balances(txs()).entreprise; if (a > b) return fail(`Tu as ${f(b)} dans Entreprise, pas plus.`);
      spend({ cat: "grow", env: "entreprise", project: p, amount: a });
    });
}
function openStart() {
  const ids = Money.ENV.filter((e) => e.saving), sign = Money.CUR[wallet().cur].sign;
  form("Mon épargne de départ", `<p class="dim">Ce que tu avais avant d'utiliser l'appli. Laisse vide ce qui ne te concerne pas.</p>` + ids.map((e) => field(`${e.name} (${sign})`, "s-" + e.id, 'inputmode="decimal" autocomplete="off"')).join(""), "Ajouter", () => {
    const list = ids.map((e) => [e.id, Money.parse(val("s-" + e.id), wallet().cur)]).filter(([, n]) => n > 0);
    if (!list.length) return fail("Entre au moins un montant.");
    const done = list.map(([env, amount]) => add({ type: "in", env, amount, start: true }).id);
    close(); draw(); toast(`${f(list.reduce((s, [, n]) => s + n, 0))} ajoutés à ton épargne.`, () => { db.tx = db.tx.filter((t) => !done.includes(t.id)); save(); draw(); });
  });
}
function openMove(from = "utile") {
  const b = Money.balances(txs()), src = Money.ENV.filter((e) => e.id !== "entreprise");
  form("Déplacer de l'argent", amountField(0) + choose("Depuis", "f-from", src.map((e) => [e.id, `${e.name} (${f(b[e.id])})`]), from) + choose("Vers", "f-to", Money.ENV.map((e) => [e.id, e.name]), from === "plaisir" ? "utile" : "plaisir")
    + `<p class="dim">Entreprise n'est pas dans la liste de départ : ta règle est de ne la sortir que pour investir.</p>`, "Déplacer", () => {
    const a = amount(), x = val("f-from"), y = val("f-to"); if (!a) return fail("Entre un montant."); if (x === y) return fail("Choisis deux enveloppes différentes.");
    if (a > b[x]) return fail(`Il y a ${f(b[x])} dans ${Money.envName(x)}, pas plus.`);
    const t = add({ type: "move", from: x, to: y, amount: a }); close(); draw(); toast(`${f(a)} déplacés vers ${Money.envName(y)}.`, () => drop(t.id));
  });
}
function openGoal(id) {
  const g = db.goals.find((x) => x.id === id);
  form(g ? "Modifier l'objectif" : "Nouvel objectif", field("Ce que tu veux t'offrir", "f-name", 'maxlength="40" autocomplete="off"', g?.name) + amountField(g?.target, `Prix (${Money.CUR[wallet().cur].sign})`), g ? "Enregistrer" : "Ajouter", () => {
    const n = val("f-name"), a = amount(); if (!n) return fail("Donne un nom à ton objectif."); if (!a) return fail("Entre son prix.");
    if (g) Object.assign(g, { name: n, target: a }); else db.goals.push({ id: uid(), w: db.active, name: n, target: a });
    save(); close(); draw();
  }, g ? `<button type="button" class="btn quiet wide" data-do="delgoal" data-id="${g.id}">Supprimer l'objectif</button>` : "");
}
function openSub(id) {
  const s = db.subs.find((x) => x.id === id);
  form(s ? "Modifier l'abonnement" : "Nouvel abonnement", field("Nom", "f-name", 'maxlength="30" autocomplete="off" placeholder="Spotify, Duolingo, Claude…"', s?.name) + amountField(s?.amount, `Prix par mois (${Money.CUR[wallet().cur].sign})`)
    + choose("Qui paie d'habitude ?", "f-who", [["me", "Moi"], ["parents", "Mes parents"]], s?.who || "me") + field("Jour du mois", "f-day", 'inputmode="numeric" autocomplete="off"', s?.day || 1), s ? "Enregistrer" : "Ajouter", () => {
    const n = val("f-name"), a = amount(), d = Number(val("f-day")); if (!n) return fail("Donne un nom à l'abonnement."); if (!a) return fail("Entre son prix."); if (!(d >= 1 && d <= 31)) return fail("Le jour va de 1 à 31.");
    const v = { name: n, amount: a, who: val("f-who"), day: d };
    if (s) Object.assign(s, v); else db.subs.push({ id: uid(), w: db.active, ...v });
    save(); close(); draw();
  }, s ? `<button type="button" class="btn quiet wide" data-do="delsub" data-id="${s.id}">Supprimer l'abonnement</button>` : "");
}
function openCat() {
  form("Nouvelle catégorie", field("Nom", "f-name", 'maxlength="20" autocomplete="off"') + choose("Payée avec l'enveloppe", "f-env", Money.ENV.filter((e) => e.id !== "entreprise").map((e) => [e.id, e.name]), "plaisir"), "Ajouter", () => {
    const n = val("f-name"); if (!n) return fail("Donne un nom à la catégorie.");
    db.cats.push({ id: "x" + uid(), name: n, env: val("f-env") }); save(); close(); draw();
  });
}
function openEdit(id) {
  const t = db.tx.find((x) => x.id === id); if (!t) return;
  const isOut = t.type === "out" && !t.project;
  form("Modifier", amountField(t.amount) + (isOut ? choose("Catégorie", "f-cat", cats().filter((c) => c.env !== "entreprise").map((c) => [c.id, c.name]), t.cat) : "") + field("Date", "f-date", `type="date" max="${today()}"`, t.date) + (t.project ? "" : field("Note", "f-note", 'maxlength="60" autocomplete="off" placeholder="Facultatif"', t.note)), "Enregistrer", () => {
    const a = amount(), d = val("f-date"); if (!a) return fail("Entre un montant."); if (!/^\d{4}-\d\d-\d\d$/.test(d)) return fail("Choisis une date.");
    t.amount = a; t.date = d; if (!t.project) t.note = val("f-note");
    if (t.split) t.split = Money.split(a, t.pct || wallet().pct);
    if (isOut) { t.cat = val("f-cat"); t.env = cat(t.cat).env; }
    save(); close(); draw();
  }, `<button type="button" class="btn quiet wide" data-do="del" data-id="${t.id}">Supprimer</button>`);
}

/* ---------- Sauvegarde ---------- */
async function exportData() {
  const name = `Finance ${today()}.json`, blob = new Blob([JSON.stringify({ ...db, exported: new Date().toISOString() }, null, 1)], { type: "application/json" });
  const file = new File([blob], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const okTx = (t) => t && typeof t.id === "string" && Number.isInteger(t.amount) && t.amount > 0 && /^\d{4}-\d\d-\d\d$/.test(t.date) && ["in", "out", "move"].includes(t.type) &&
  Object.keys(Money.effect(t)).every((k) => Money.ENV.some((e) => e.id === k)) && Object.values(Money.effect(t)).every(Number.isInteger);
async function importData(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { return toast("Ce fichier n'est pas une copie lisible."); }
  if (d?.app !== "finance" || !Array.isArray(d.tx) || !Array.isArray(d.wallets) || !d.wallets.length || !d.tx.every(okTx) || !d.wallets.every((w) => Money.CUR[w.cur] && Money.ENV.every((e) => Number.isFinite(w.pct?.[e.id])))) return toast("Ce fichier ne vient pas de cette appli, ou il est abîmé. Rien n'a changé.");
  const old = db; db = { ...seed(), ...d }; delete db.exported; draftPct = null; save(); draw();
  toast(`Copie reprise : ${plural(d.tx.length, "opération", "opérations")}.`, () => { db = old; save(); draw(); });
}

/* ---------- Actions ---------- */
const act = {
  close, in: () => openPad("in"), out: () => openPad("out"), kind: (d) => { pad.kind = d.k; drawPad(); }, key: (d) => key(d.k), pick: (d) => pick(d.id),
  move: (d) => openMove(d.from), start: openStart, invest: () => openInvest("out"), back: () => openInvest("in"), goal: (d) => openGoal(d.id), sub: (d) => openSub(d.id), cat: openCat, edit: (d) => openEdit(d.id),
  del: (d) => { close(); remove(d.id); },
  sweep: () => {
    const p = Money.shift(today().slice(0, 7), -1), end = Money.lastDay(p), n = Math.min(Money.balances(txs(), end).utile, Money.balances(txs()).utile); if (n <= 0) return;
    const t = add({ type: "move", from: "utile", to: "secours", amount: n, date: end, note: "Reste du mois" }); draw(); toast(`${f(n)} mis dans ton Secours.`, () => drop(t.id));
  },
  keep: () => { db.kept[db.active + Money.shift(today().slice(0, 7), -1)] = true; save(); draw(); },
  paid: (d) => {
    const s = db.subs.find((x) => x.id === d.id), m = today().slice(0, 7), t = txs().find((x) => x.sub === s.id && x.date.slice(0, 7) === m);
    if (t) return remove(t.id);
    spend({ cat: "sub", env: "utile", amount: s.amount, note: s.name, sub: s.id });
  },
  buy: (d) => { const g = db.goals.find((x) => x.id === d.id); const t = spend({ cat: "star", env: "gros", amount: g.target, note: g.name }); g.tx = t.id; save(); draw(); },
  delgoal: (d) => { const g = db.goals.find((x) => x.id === d.id); db.goals = db.goals.filter((x) => x !== g); save(); close(); draw(); toast("Objectif supprimé. L'argent reste dans Gros achats.", () => { db.goals.push(g); save(); draw(); }); },
  delsub: (d) => { const s = db.subs.find((x) => x.id === d.id); db.subs = db.subs.filter((x) => x !== s); save(); close(); draw(); toast("Abonnement supprimé.", () => { db.subs.push(s); save(); draw(); }); },
  delcat: (d) => { const c = db.cats.find((x) => x.id === d.id); if (db.tx.some((t) => t.cat === c.id)) return toast("Cette catégorie sert déjà dans tes opérations."); db.cats = db.cats.filter((x) => x !== c); save(); draw(); },
  prev: () => { month = Money.shift(month, -1); draw(); }, next: () => { month = Money.shift(month, 1); draw(); },
  wallet: (d) => { db.active = d.id; draftPct = null; save(); draw(); },
  pct: (d) => { draftPct = { ...(draftPct || wallet().pct) }; draftPct[d.id] = Math.max(0, Math.min(100, draftPct[d.id] + Number(d.n))); draw(); },
  savepct: () => { wallet().pct = draftPct; draftPct = null; save(); draw(); toast("Nouvelle répartition enregistrée."); }, undopct: () => { draftPct = null; draw(); },
  export: exportData, import: () => $("#file").click(),
};
document.addEventListener("click", (e) => {
  const v = e.target.closest("[data-view]"); if (v) { draftPct = null; return go(v.dataset.view); }
  const b = e.target.closest("[data-do]"); if (b && !b.disabled) act[b.dataset.do]?.(b.dataset);
  else if (e.target === sheet()) close();
});
document.addEventListener("submit", (e) => { e.preventDefault(); submit?.(); });
document.addEventListener("change", (e) => {
  if (e.target.id === "w-name") { wallet().name = e.target.value.trim() || wallet().name; save(); draw(); }
  if (e.target.id === "w-cur") { wallet().cur = e.target.value; save(); draw(); }
  if (e.target.id === "file" && e.target.files[0]) importData(e.target.files[0]);
});
document.addEventListener("keydown", (e) => { if (!pad || !sheet().open) return; if (/^\d$/.test(e.key)) key(e.key); else if (e.key === "Backspace") key("del"); else if (/[,.]/.test(e.key) && Money.CUR[wallet().cur].dec) key(","); });
// Deux tapes rapides comptent comme deux tapes, jamais comme un zoom.
document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });
// L'appli peut rester ouverte plusieurs jours : on remet la date à jour au retour.
let seen = today();
document.addEventListener("visibilitychange", () => { if (!document.hidden && seen !== today()) { seen = today(); draw(); } });
navigator.storage?.persist?.();
draw();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
