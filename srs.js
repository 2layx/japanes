"use strict";
/* Répétition espacée (algorithme SM-2 simplifié) et série de jours. Fonctions pures, faciles à tester. */

const Srs = (() => {
  const pad = (n) => String(n).padStart(2, "0");
  /** Date locale au format AAAA-MM-JJ. */
  const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (dateStr, n) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    return day(new Date(y, m - 1, d + n));
  };
  const daysBetween = (a, b) => {
    const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  };

  /** Notes : Raté = 1, Difficile = 3, Facile = 5 (échelle SM-2 de 0 à 5). */
  const GRADES = { rate: 1, difficile: 3, facile: 5 };

  const fresh = (today = day()) => ({ ef: 2.5, reps: 0, interval: 0, due: today, lapses: 0, last: null, seen: 0 });

  /** Renvoie le nouvel état de la carte après une note. */
  function review(state, grade, today = day()) {
    const q = GRADES[grade];
    const s = { ...fresh(today), ...state };
    let { ef, reps, interval, lapses } = s;
    if (q < 3) {
      reps = 0;
      interval = 1;          // revient dès demain (et encore une fois dans la séance en cours)
      lapses += 1;
    } else {
      reps += 1;
      if (reps === 1) interval = q === 5 ? 2 : 1;
      else if (reps === 2) interval = q === 5 ? 6 : 3;
      else interval = Math.max(interval + 1, Math.round(interval * (q === 5 ? ef : Math.max(1.2, ef - 0.8))));
    }
    ef = Math.max(1.3, ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    ef = Math.round(ef * 100) / 100;
    return { ef, reps, interval, lapses, due: addDays(today, interval), last: grade, seen: s.seen + 1 };
  }

  const isDue = (state, today = day()) => !state || state.due <= today;

  /** Classement pour le tableau de progrès. */
  function level(state) {
    if (!state || !state.seen) return "nouvelle";
    if (state.last === "rate" || state.lapses >= 3 || state.ef < 1.7) return "probleme";
    if (state.interval >= 21) return "maitrisee";
    return "en-cours";
  }

  /** Met à jour la série de jours consécutifs. */
  function touchStreak(stats, today = day()) {
    const s = { streak: 0, best: 0, lastDay: null, days: [], ...stats };
    if (s.lastDay === today) return s;
    s.streak = s.lastDay && daysBetween(s.lastDay, today) === 1 ? s.streak + 1 : 1;
    s.best = Math.max(s.best, s.streak);
    s.lastDay = today;
    s.days = [...s.days.filter((d) => daysBetween(d, today) < 60), today];
    return s;
  }

  /** Série affichée : retombe à 0 si on a sauté un jour. */
  function currentStreak(stats, today = day()) {
    if (!stats || !stats.lastDay) return 0;
    return daysBetween(stats.lastDay, today) <= 1 ? stats.streak : 0;
  }

  /** Priorité d'une carte due : plus elle est en retard, souvent ratée ou difficile, plus elle passe tôt.
      Une part de hasard évite de revoir les cartes toujours dans le même ordre. */
  function priority(state, today = day(), rand = Math.random) {
    if (!state || !state.seen) return rand() * 3;                      // nouvelle carte
    const late = Math.max(0, daysBetween(state.due, today));
    return Math.min(late, 7) + state.lapses * 1.5 + Math.max(0, 2.5 - state.ef) * 4 +
      (state.last === "rate" ? 3 : 0) + rand() * 3;
  }

  /** Choisit les cartes de la séance du jour, dans la limite restante.
      Les nouvelles cartes ont leur propre plafond ; les révisions remplissent le reste, les plus fragiles d'abord. */
  function pickDaily(due, { left, newLeft }, today = day(), rand = Math.random) {
    const score = (c) => ({ c, p: priority(c.srs, today, rand) });
    const byPrio = (a, b) => b.p - a.p;
    const seen = due.filter((c) => c.srs && c.srs.seen).map(score).sort(byPrio);
    const fresh = due.filter((c) => !c.srs || !c.srs.seen).map(score).sort(byPrio);
    // Les nouvelles cartes gardent leur place (ce que tu viens d'apprendre), le reste va aux révisions.
    const news = fresh.slice(0, Math.max(0, Math.min(newLeft, left)));
    const reviews = seen.slice(0, Math.max(0, left - news.length));
    // Ordre final mélangé : les cartes difficiles ont tendance à venir tôt, sans ordre fixe.
    return [...reviews, ...news].map((x) => ({ c: x.c, k: x.p + rand() * 4 })).sort((a, b) => b.k - a.k).map((x) => x.c);
  }

  return { day, addDays, daysBetween, fresh, review, isDue, level, touchStreak, currentStreak, priority, pickDaily, GRADES };
})();
