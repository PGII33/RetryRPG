import { BASE_WIN_XP, BASE_DIFFICULTY_BONUS_XP } from "./game-data.js";
import { notify } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, setCombat, persist, grantRunItem } from "./state.js";
import { gainClassXp, log, unlockChecks } from "./gains.js";
import { advanceYear, die } from "./lifecycle.js";
import { recordKills } from "./codex.js";
import { recordVictory } from "./quests.js";
import { renderGame } from "./render.js";
import { registerFinishCombat } from "./combat-attacks.js";
import { finishBossFight } from "./combat-coop.js";
import { isGuestControlled } from "./combat-units.js";
import { clearStepTimer } from "./combat-engine.js";

export * from "./combat-statuses.js";
export * from "./combat-units.js";
export * from "./combat-damage.js";
export * from "./combat-queue.js";
export * from "./combat-ai.js";
export * from "./combat-attacks.js";
export * from "./combat-engine.js";
export * from "./combat-party.js";
export * from "./combat-start.js";
export * from "./combat-coop.js";
export * from "./combat-duel.js";

export function finishCombat(win) {
  if (!combat || combat.finished) return;
  clearStepTimer();
  const c = combat;
  const r = save.run;
  const z = c.zone;
  const enemyNames = (c.enemies || []).map(e => e.name).join(", ");
  c.finished = true;
  c.waitingForAllyIndex = null;
  c.isStepping = false;
  (c.enemies || []).forEach(e => {
    e.statuses = [];
  });
  if (r) r.statuses = [];
  if (win && r) {
    const activeNonPlayerAllies = (c.allies || []).filter(u => !isGuestControlled(u) && (u.isCompanion || u.isElemental)).length;
    r.maxAlliesInWonCombat = Math.max(r.maxAlliesInWonCombat || 0, activeNonPlayerAllies);
    unlockChecks();
  }

  if (c.isCoop) return finishBossFight(c, win);

  if (!win) {
    c.log.unshift(`Défaite dans ${z.name} contre ${enemyNames}.`);
    log(`Défaite dans ${z.name} contre ${enemyNames}.`);
    return die("Vos blessures de combat sont mortelles.");
  }

  recordKills(c.enemies);
  recordVictory(c.enemies);
  r.clearedZones ||= [];
  if (!r.clearedZones.includes(z.id)) {
    r.clearedZones.push(z.id);
  }
  const rewardPool = z.reward || ["old-gem"];
  const reward = rewardPool[Math.floor(Math.random() * rewardPool.length)];
  const gained = [];
  if (reward) {
    grantRunItem(reward);
    gained.push(`${itemName(reward)} x1`);
  }
  const baseClassXp = +(BASE_WIN_XP + z.difficulty * BASE_DIFFICULTY_BONUS_XP).toFixed(2);
  const classXp = gainClassXp(baseClassXp);
  c.log.unshift(`Victoire dans ${z.name} contre ${enemyNames}.`);
  c.log.unshift(`Récompenses réellement obtenues : ${gained.join(", ")}${classXp ? ` · +${classXp} XP de classe` : ""}.`);
  log(`Combat remporté dans ${z.name} contre ${enemyNames} : ${gained.join(", ")}${classXp ? ` ; +${classXp} XP de classe` : ""}.`);
  advanceYear();
  if (!save.run) return;
  setCombat(null);
  notify(`Victoire dans ${z.name} ! ${[...gained, ...(classXp ? [`+${classXp} XP de classe`] : [])].join(" · ")}`, "success");
  persist();
  renderGame();
}

registerFinishCombat(finishCombat);
