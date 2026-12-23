import { CLASSES, JOBS, WEAPONS, ELEMENTS, MASTERY_DOMAINS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { observeCodex } from "./codex.js";
import { notify } from "./feedback.js";
import { save } from "./state.js";
import { growthXp, historicalLevel } from "./formulas.js";
import { MASTERY_TECHNIQUES, MASTERY_TECHNIQUE_XP, classLineage, learnAttack, level, masteryText } from "./progression.js";

export function log(text) {
  save.run.log.unshift(`${save.run.age} ans : ${text}`);
}

export function unlockChecks() {
  if (!save.run) return;
  observeCodex();
  const before = [...save.legacy.unlockedClasses, ...save.legacy.unlockedJobs];
  Object.entries(CLASSES).forEach(([id, c]) => {
    if (!save.legacy.unlockedClasses.includes(id) && c.unlock({ run: save.run, legacy: save.legacy })) {
      save.legacy.unlockedClasses.push(id);
      log(`Connaissance acquise : classe ${c.name} débloquée.`);
      notify(`${c.name} débloqué !`, "success");
    }
  });
  Object.entries(JOBS).forEach(([id, j]) => {
    if (!save.legacy.unlockedJobs.includes(id) && j.unlock({ run: save.run, legacy: save.legacy })) {
      save.legacy.unlockedJobs.push(id);
      log(`Métier débloqué : ${j.name}.`);
      notify(`${j.name} débloqué !`, "success");
    }
  });
  return before.length !== save.legacy.unlockedClasses.length + save.legacy.unlockedJobs.length;
}

export function gainStat(key, amount = 0.1) {
  save.run.stats[key] += amount;
}

export function gainClassXp(base, domainId = null) {
  if (!save.run || save.run.classId === "none" || base <= 0) return 0;
  const current = save.run.classId;
  let currentGain = 0;
  const domains = domainId ? [domainId] : classLineage(current);
  domains.forEach(id => {
    if (!CLASSES[id]) return;
    const gained = growthXp(base, id);
    const beforeXp = save.run.classXPById[id] || 0;
    save.run.classXPById[id] = beforeXp + gained;
    if (id === current) {
      save.run.classXP = save.run.classXPById[id];
      currentGain = gained;
    }
    if (level(save.run.classXPById[id]) > level(beforeXp)) {
      log(`Niveau de classe atteint : ${CLASSES[id].name} · ${masteryText({ xp: save.run.classXPById[id] })}.`);
    }
  });
  return currentGain;
}

export function gainJobXp(base) {
  if (!save.run || save.run.jobId === "none" || base <= 0) return 0;
  const gained = growthXp(base, save.run.jobId);
  const beforeXp = save.run.jobXP || 0;
  save.run.jobXP = beforeXp + gained;
  if (level(save.run.jobXP) > level(beforeXp)) {
    log(`Niveau de métier atteint : ${JOBS[save.run.jobId].name} · ${masteryText({ xp: save.run.jobXP })}.`);
  }
  return gained;
}

export function gainMastery(kind, id, amount = 1) {
  const d = save.run[kind][id];
  const beforeLevel = level(d.xp);
  const histLevel = historicalLevel(id);
  const masteryBonus = +(Math.max(beforeLevel, histLevel) * 0.5).toFixed(2);
  const totalAmount = +(amount + masteryBonus).toFixed(2);
  d.xp = +(d.xp + totalAmount).toFixed(2);

  const technique = MASTERY_TECHNIQUES[id];
  if (technique && d.xp >= MASTERY_TECHNIQUE_XP && !save.run.learned.includes(technique)) {
    learnAttack(save.run, technique);
    log(`Technique débloquée : ${attackById(technique)?.name}.`);
  }

  const label =
    kind === "weaponMastery"
      ? WEAPONS[id]
      : kind === "elementMastery"
        ? ELEMENTS[id]
        : MASTERY_DOMAINS[id]?.label || id;

  if (level(d.xp) > beforeLevel) {
    log(`Niveau de compétence atteint : ${label} · ${masteryText(d)}.`);
  }
  return totalAmount;
}
