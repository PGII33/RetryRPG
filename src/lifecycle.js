import { GAME_CONFIG, CLASSES, JOBS, STATS, RANDOM_NAMES, MASTERY_DOMAINS, MASTERY_LEVELS } from "./game-data.js";
import { fmtNumber, statName } from "./format.js";
import { confirmDialog, notify, warn } from "./feedback.js";
import { save, combat, persist, newRun, setSaveRun, setCombat, setLastDeathSummary, equippedBonuses } from "./state.js";
import { isShopRenewalAge } from "./stock.js";
import { totals, deadlyAge, historicalLevel, recordLegacyMasteries } from "./formulas.js";
import { applyHeritageStartingMasteries, classLineage, ensureClassAttack, grantStartingEquipment, masteryText } from "./progression.js";
import { gainClassXp, gainStat, log, unlockChecks } from "./gains.js";
import { refreshCompanionShop, refreshShop } from "./economy.js";
import { renderCreate, renderDeath, renderGame } from "./render.js";

export function contractDisease() {
  if (save.run.diseases.length) return;
  const names = [
    ["Rhume", "Légère", 1],
    ["Fièvre des marais", "Modérée", 2],
    ["Peste grise", "Grave", 3]
  ];
  const d = names[Math.floor(Math.random() * names.length)];
  save.run.diseases.push({ name: d[0], severity: d[1], progression: d[2] });
  log(`Maladie contractée : ${d[0]} (${d[1]}).`);
  notify(`Vous avez contracté une maladie : ${d[0]} (${d[1]}) !`);
}

export function deathCauseCategory(reason = "") {
  const lower = String(reason).toLowerCase();
  if (lower.includes("volontairement") || lower.includes("suicide")) return "Suicide";
  if (lower.includes("combat") || lower.includes("coop")) return "Combat";
  if (lower.includes("maladie")) return "Maladie";
  if (lower.includes("vieillissement") || lower.includes("vieillesse")) return "Vieillesse";
  return "Autre";
}

export function progressDisease() {
  save.run.diseases.forEach(d => {
    if (Math.random() < 0.35) {
      d.progression++;
      if (d.progression >= 4 && d.severity !== "Critique") {
        d.severity = d.severity === "Légère" ? "Modérée" : d.severity === "Modérée" ? "Grave" : "Critique";
        d.progression = 0;
        log(`${d.name} s'aggrave : gravité ${d.severity}.`);
        notify(`Votre maladie s'aggrave : ${d.name} (${d.severity}) !`);
      }
      if (d.severity === "Critique" && Math.random() < 0.28) {
        die(`La maladie ${d.name} devient mortelle.`);
      }
    }
  });
}

export function checkAgingMortality() {
  const r = save.run;
  if (!r) return false;
  const riskAge = deadlyAge();
  if (r.age >= riskAge && Math.random() < 0.08 + (r.age - riskAge) * 0.1) {
    die("Le vieillissement vous emporte.");
    return true;
  }
  return false;
}

/** Fait passer un an ; `diseaseRisk: false` pour une année de soins réussis, sans aggravation ni contagion. */
export function advanceYear({ diseaseRisk = true } = {}) {
  const r = save.run;
  r.age++;
  r.actions++;
  save.legacy.totalActions++;
  const s = totals();
  r.hp = Math.min(r.maxHp, r.hp + s.lifeRegen);
  r.mana = Math.min(s.maxMana, r.mana + s.manaRegen);
  if (isShopRenewalAge(r.age)) refreshShop();
  if (r.age % GAME_CONFIG.COMPANION_SHOP_REFRESH_YEARS === 0) refreshCompanionShop();
  if (diseaseRisk) progressDisease();
  if (!save.run) return;
  if (diseaseRisk && Math.random() < Math.max(0.03, 0.14 - s.constitution * 0.006)) contractDisease();
  checkAgingMortality();
  if (!save.run) return;
  r.maxStats = { ...r.maxStats };
  Object.keys(r.stats).forEach(k => (r.maxStats[k] = Math.max(r.maxStats[k], r.stats[k])));
  unlockChecks();
  persist();
}

/** Conclut une action, ou `times` exécutions identiques d'une action instantanée. */
export function completeAction(text, gains = {}, shouldAdvance = true, times = 1) {
  if (shouldAdvance) advanceYear();
  if (!save.run) return;
  const beforeStats = { ...save.run.stats };
  let classGain = 0;
  for (let i = 0; i < times; i++) {
    Object.entries(gains).forEach(([k, v]) => gainStat(k, v));
    classGain += classLineage(save.run.classId)
      .map(id => (CLASSES[id].stat && gains[CLASSES[id].stat] ? gainClassXp(gains[CLASSES[id].stat], id) : 0))
      .reduce((total, value) => total + value, 0);
  }
  const details = Object.entries(gains)
    .filter(([key]) => STATS.some(([id]) => id === key) && save.run.stats[key] !== beforeStats[key])
    .map(([key]) => `+${(save.run.stats[key] - beforeStats[key]).toFixed(2)} ${statName(key)}`);
  if (classGain) details.push(`+${fmtNumber(classGain)} XP de classe`);
  unlockChecks();
  log(`${text}${details.length ? ` · ${details.join(" · ")}` : ""}`);
  persist();
  renderGame();
}

export function die(reason) {
  const r = save.run;
  log(reason);
  const causeCategory = deathCauseCategory(reason);
  save.legacy.deaths++;
  recordLegacyMasteries(r);
  save.legacy.bestAge = Math.max(save.legacy.bestAge, r.age);
  Object.entries(r.maxStats).forEach(([k, v]) => (save.legacy.history[k] = Math.max(save.legacy.history[k] || 0, v)));
  const classLevel = r.classId === "none" ? 0 : historicalLevel(r.classId);
  if (r.classId !== "none" && CLASSES[r.classId].stat) {
    save.legacy.classStatBonuses[r.classId] = Math.max(
      save.legacy.classStatBonuses[r.classId] || 0,
      Math.min(0.9, 0.25 + classLevel * 0.1)
    );
  }
  const talents = [{ name: `Connaissances de ${JOBS[r.jobId].name}`, stat: JOBS[r.jobId].stat }].filter(t => t.stat);
  talents.forEach(t => {
    if (!save.legacy.talents.some(x => x.name === t.name)) {
      save.legacy.talents.push({ ...t, amount: 0.25, source: r.name });
    }
  });

  const eqBonuses = equippedBonuses();
  const tot = totals();
  const summaryEntry = {
    name: r.name,
    stats: { ...r.stats },
    totalStats: Object.fromEntries(STATS.map(([id]) => [id, tot[id] ?? r.stats?.[id] ?? 0])),
    equippedBonuses: Object.fromEntries(STATS.map(([id]) => [id, eqBonuses[id] || 0])),
    classId: r.classId,
    jobId: r.jobId,
    age: r.age,
    classLevel: masteryText({ xp: r.classXP }),
    jobLevel: masteryText({ xp: r.jobXP }),
    achievements: [...r.learned],
    discoveries: r.itemsFound,
    discoveredZonesCount: (r.discoveredZones || []).length,
    clearedZonesCount: (r.clearedZones || []).length,
    gold: r.gold || 0,
    goldSpent: r.goldSpent || 0,
    actions: r.actions || 0,
    causeCategory,
    reason,
    log: [...r.log]
  };

  save.legacy.characters.unshift(summaryEntry);
  setLastDeathSummary(summaryEntry);
  setSaveRun(null);
  setCombat(null);
  persist();
  renderDeath();
}

export async function abandonLife() {
  if (combat) return warn("Impossible d'abandonner pendant un combat.");
  if (!save.run) return;
  const confirmed = await confirmDialog({
    title: "Terminer cette vie ?",
    message: `${save.run.name} mourra à ${save.run.age} ans. Ses maîtrises seront transmises à la génération suivante, mais son or et son inventaire seront perdus.`,
    confirmLabel: "Terminer cette vie",
    cancelLabel: "Continuer à vivre",
    danger: true
  });
  if (!confirmed || !save.run || combat) return;
  save.legacy.abandoned++;
  die("Personnage tué volontairement pour commencer une nouvelle vie.");
}

export function startLife({ name = "", classId = "none", jobId = "none" } = {}) {
  const r = newRun();
  r.classId = classId;
  r.jobId = jobId;
  const enteredName = String(name).trim();
  r.name = enteredName || RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
  r.maxStats = { ...r.stats };
  save.legacy.talents
    .filter(t => !t.classId || t.classId === r.classId)
    .forEach(t => {
      r.stats[t.stat] += t.amount;
    });
  r.talents = [...save.legacy.talents];
  const classStatBonus = save.legacy.classStatBonuses[r.classId];
  if (classStatBonus && CLASSES[r.classId].stat) r.stats[CLASSES[r.classId].stat] += classStatBonus;
  Object.values(save.legacy.masteryBonuses || {}).forEach(domain => {
    Object.entries(domain.values || {}).forEach(([key, value]) => {
      if (STATS.some(([id]) => id === key)) r.stats[key] += value;
    });
  });
  const cls = CLASSES[r.classId];
  const job = JOBS[r.jobId];
  if (cls.stat) r.stats[cls.stat]++;
  if (job.stat) r.stats[job.stat]++;
  r.maxStats = { ...r.stats };
  r.classHistory = r.classId && r.classId !== "none" ? classLineage(r.classId) : [];
  ensureClassAttack(r);
  const startedMasteries = applyHeritageStartingMasteries(r, save.legacy);
  const starterItem = grantStartingEquipment(r);
  const bonusMaxHp = historicalLevel("manaHeart") * (MASTERY_DOMAINS.manaHeart?.passive?.maxHp || 5);
  r.maxHp = 100 + bonusMaxHp;
  r.hp = r.maxHp;
  setSaveRun(r);
  r.mana = totals().maxMana;
  log("Naissance. Les héritages accélèrent l'apprentissage de cette génération.");
  if (startedMasteries.length) {
    const summary = startedMasteries
      .map(m => `${m.label} (${MASTERY_LEVELS[m.level]})`)
      .join(", ");
    log(`Maîtrises héritées dès la naissance : ${summary}.`);
  }
  if (starterItem) {
    log(`Équipement de départ obtenu : ${starterItem.name}.`);
  }
  unlockChecks();
  setLastDeathSummary(null);
  persist();
  renderCreate();
}
