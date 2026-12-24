"use strict";
/* Calculs de l'appli, sans rien d'affiché. Tous les montants sont des nombres entiers :
   des francs pour le FCFA, des centimes pour les autres devises. Aucun arrondi ne se perd. */
const Money = (() => {
  const CUR = {
    XOF: { name: "Franc CFA", sign: "F", dec: 0 },
    EUR: { name: "Euro", sign: "€", dec: 2 },
    USD: { name: "Dollar américain", sign: "$", dec: 2 },
    CAD: { name: "Dollar canadien", sign: "$ CA", dec: 2 },
  };
  const ENV = [
    { id: "utile", name: "Utile", what: "Abonnements, transport, le nécessaire", saving: false },
    { id: "plaisir", name: "Plaisir", what: "Nourriture, habits, sorties", saving: false },
    { id: "gros", name: "Gros achats", what: "Ce que tu prévois de t'offrir", saving: true },
    { id: "entreprise", name: "Entreprise", what: "Seulement pour faire fructifier", saving: true },
    { id: "secours", name: "Secours", what: "Les imprévus", saving: true },
  ];
  const envName = (id) => (ENV.find((e) => e.id === id) || { name: "?" }).name;

  function format(n, cur, { sign = false } = {}) {
    const c = CUR[cur] || CUR.XOF, v = Math.abs(n) / 10 ** c.dec;
    const whole = c.dec === 0 || Math.abs(n) % 100 === 0;
    const s = v.toLocaleString("fr-FR", { minimumFractionDigits: whole ? 0 : c.dec, maximumFractionDigits: c.dec }).replace(/[\u202f\u00a0]/g, "\u00a0");
    return (n < 0 ? "−" : sign && n > 0 ? "+" : "") + s + "\u00a0" + c.sign;
  }
  /** « 12,5 » → 1250 centimes ; « 2 500 » → 2500 francs. */
  function parse(text, cur) {
    const dec = (CUR[cur] || CUR.XOF).dec;
    const [a, b = ""] = String(text).replace(/[^\d,.]/g, "").replace(".", ",").split(",");
    return Number(a || 0) * 10 ** dec + (dec ? Number((b + "00").slice(0, dec)) : 0);
  }
  /** Répartit un montant selon les pourcentages ; la somme des parts vaut toujours le montant. */
  function split(amount, pct) {
    const ids = ENV.map((e) => e.id).filter((id) => pct[id] > 0);
    const total = ids.reduce((s, id) => s + pct[id], 0);
    if (!total) return {};
    const parts = ids.map((id) => ({ id, exact: (amount * pct[id]) / total }));
    parts.forEach((p) => { p.n = Math.floor(p.exact); });
    let rest = amount - parts.reduce((s, p) => s + p.n, 0);
    [...parts].sort((x, y) => (y.exact - y.n) - (x.exact - x.n)).forEach((p) => { if (rest > 0) { p.n++; rest--; } });
    return Object.fromEntries(parts.map((p) => [p.id, p.n]));
  }
  /** Ce qu'une opération change dans chaque enveloppe. */
  function effect(t) {
    if (t.type === "in") return t.split || { [t.env]: t.amount };
    if (t.type === "move") return { [t.from]: -t.amount, [t.to]: t.amount };
    return { [t.env]: -t.amount };
  }
  /** Solde de chaque enveloppe, jusqu'à une date comprise si elle est donnée. */
  function balances(txs, until) {
    const b = Object.fromEntries(ENV.map((e) => [e.id, 0]));
    for (const t of txs) {
      if (until && t.date > until) continue;
      for (const [id, n] of Object.entries(effect(t))) b[id] += n;
    }
    return b;
  }
  const pad = (n) => String(n).padStart(2, "0");
  const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const shift = (month, k) => { const [y, m] = month.split("-").map(Number); return day(new Date(y, m - 1 + k, 1)).slice(0, 7); };
  const lastDay = (month) => { const [y, m] = month.split("-").map(Number); return day(new Date(y, m, 0)); };

  /** Le bilan d'un mois. Les investissements de l'enveloppe Entreprise sont comptés à part des dépenses. */
  function month(txs, m) {
    const r = { income: 0, spent: 0, saved: 0, invested: 0, returned: 0, byCat: {}, count: 0 };
    for (const t of txs) {
      if (t.date.slice(0, 7) !== m || t.start) continue; // l'épargne d'avant l'appli n'est pas une rentrée du mois
      r.count++;
      if (t.type === "in") {
        if (t.project) { r.returned += t.amount; continue; }
        r.income += t.amount;
      } else if (t.type === "out") {
        if (t.env === "entreprise") { r.invested += t.amount; continue; }
        r.spent += t.amount;
        r.byCat[t.cat] = (r.byCat[t.cat] || 0) + t.amount;
      }
      if (t.type !== "out") for (const [id, n] of Object.entries(effect(t))) if (ENV.find((e) => e.id === id).saving) r.saved += n;
    }
    return r;
  }
  /** L'épargne « Gros achats » remplit les objectifs dans l'ordre : le premier, puis le suivant. */
  function fillGoals(goals, balance) {
    let left = Math.max(0, balance);
    return goals.map((g) => { const have = Math.min(left, g.target); left -= have; return { ...g, have }; });
  }
  /** Ce qui entre en moyenne chaque mois dans une enveloppe, sur les 3 derniers mois où il y a eu une rentrée. */
  function pace(txs, env) {
    const by = {};
    for (const t of txs) if (t.type === "in" && t.split && t.split[env]) by[t.date.slice(0, 7)] = (by[t.date.slice(0, 7)] || 0) + t.split[env];
    const last = Object.keys(by).sort().slice(-3);
    return last.length ? Math.round(last.reduce((s, k) => s + by[k], 0) / last.length) : 0;
  }
  /** Les projets de l'enveloppe Entreprise : ce qui est sorti, ce qui est revenu. */
  function projects(txs) {
    const by = new Map();
    for (const t of txs) {
      if (!t.project) continue;
      const k = t.project.trim().toLowerCase();
      if (!by.has(k)) by.set(k, { name: t.project.trim(), out: 0, back: 0 });
      by.get(k)[t.type === "in" ? "back" : "out"] += t.amount;
    }
    return [...by.values()];
  }
  return { CUR, ENV, envName, format, parse, split, effect, balances, month, fillGoals, pace, projects, day, shift, lastDay };
})();
if (typeof module !== "undefined") module.exports = Money;
