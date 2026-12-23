import { BASE_WIN_XP, BASE_DIFFICULTY_BONUS_XP } from "./game-data.js";
import { companionById, elementalById, zoneById } from "./catalog.js";
import { fmtGold, fmtNumber } from "./format.js";
import { notify, warn } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, setCombat, persist, runState, grantRunItem } from "./state.js";
import { elementalStats, scaledAllyCost } from "./progression.js";
import { gainClassXp, log, unlockChecks } from "./gains.js";
import { discoverZone, spendGold } from "./economy.js";
import { advanceYear, die } from "./lifecycle.js";
import { recordKills } from "./codex.js";
import { recordVictory } from "./quests.js";
import { sendCoopState, sendCoopFinish } from "./coop.js";
import { renderGame } from "./render.js";
import { buildCompanionAlly, buildElementalAlly, buildPlayerAlly, createCombat, enemiesForZone } from "./combat-units.js";
import { buildTurnQueue } from "./combat-queue.js";
import { registerFinishCombat } from "./combat-attacks.js";
import { advanceTurnQueue, clearStepTimer, stepDelayFor } from "./combat-engine.js";

export * from "./combat-statuses.js";
export * from "./combat-units.js";
export * from "./combat-damage.js";
export * from "./combat-queue.js";
export * from "./combat-ai.js";
export * from "./combat-attacks.js";
export * from "./combat-engine.js";
export * from "./combat-coop.js";

/** Conserve les identifiants encore disponibles et renvoie les fiches du catalogue correspondantes. */
function resolveSelection(run, selectedKey, unlockedKey, lookup) {
  const unlocked = run[unlockedKey] || [];
  run[selectedKey] = (run[selectedKey] || []).filter(id => unlocked.includes(id));
  return run[selectedKey].map(lookup).filter(Boolean);
}

/** Invoque les élémentaires sélectionnés tant que le mana le permet. */
function summonElementals(run, elementals) {
  const summoned = [];
  const missing = [];
  let manaSpent = 0;
  for (const elemental of elementals) {
    const cost = elementalStats(elemental, run).combatManaCost;
    if ((run.mana || 0) >= cost) {
      run.mana = Math.max(0, (run.mana || 0) - cost);
      manaSpent += cost;
      summoned.push(elemental);
    } else {
      missing.push(`${elemental.name} (${fmtNumber(cost)} mana)`);
    }
  }
  return { summoned, missing, manaSpent };
}

export function startCombat(zoneId) {
  if (combat) return;
  const zone = zoneById(zoneId);
  if (!zone) return;
  const r = runState();

  const mercenaries = resolveSelection(r, "selectedCompanions", "unlockedCompanions", companionById);
  const elementals = resolveSelection(r, "selectedElementals", "unlockedElementals", elementalById);
  const wages = mercenaries.reduce((sum, c) => sum + scaledAllyCost(c.combatCost || 0, r), 0);
  if ((r.gold || 0) < wages) {
    return warn(`Or insuffisant pour payer la solde de vos mercenaires (${fmtGold(wages)} requis, ${fmtGold(r.gold || 0)} disponibles).`);
  }

  discoverZone(zone, r);
  spendGold(wages);
  const { summoned, missing, manaSpent } = summonElementals(r, elementals);

  const enemies = enemiesForZone(zone);
  const allies = [
    buildPlayerAlly(r),
    ...mercenaries.map((entry, idx) => buildCompanionAlly(entry.id, idx + 1, r)),
    ...summoned.map((entry, idx) => buildElementalAlly(entry, mercenaries.length + idx + 1, r))
  ];

  const combatLog = [`Entrée dans ${zone.name}. Rencontre contre ${enemies.map(e => e.name).join(", ")}.`];
  if (wages > 0) {
    combatLog.unshift(`Solde des mercenaires versée : -${fmtGold(wages)}.`);
    log(`Solde des mercenaires versée pour ${zone.name} : -${fmtGold(wages)}.`);
  }
  if (manaSpent > 0) {
    combatLog.unshift(`Invocation des élémentaires : -${fmtNumber(manaSpent)} mana.`);
    log(`Invocation des élémentaires pour ${zone.name} : -${fmtNumber(manaSpent)} mana.`);
  }
  if (missing.length) {
    combatLog.unshift(`Mana insuffisant : ${missing.join(", ")} n'a/n'ont pas pu être invoqué(s).`);
  }

  const c = createCombat({ zone, allies, enemies, log: combatLog, stepDelayMs: stepDelayFor(allies) });
  buildTurnQueue(c);
  setCombat(c);
  advanceTurnQueue(false);
}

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
    const activeNonPlayerAllies = (c.allies || []).filter(u => !u.isPlayer && (u.isCompanion || u.isElemental)).length;
    r.maxAlliesInWonCombat = Math.max(r.maxAlliesInWonCombat || 0, activeNonPlayerAllies);
    unlockChecks();
  }

  if (!win) {
    c.log.unshift(`Défaite dans ${z.name} contre ${enemyNames}.`);
    log(`Défaite dans ${z.name} contre ${enemyNames}.`);
    if (c.isCoop) {
      sendCoopState(c);
      sendCoopFinish({ win: false, encounterName: z.name, items: [], classXp: 0 });
    }
    return die("Vos blessures de combat sont mortelles.");
  }

  recordKills(c.enemies);
  recordVictory(c.enemies);
  r.clearedZones ||= [];
  if (!c.isCoop && !r.clearedZones.includes(z.id)) {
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
  if (c.isCoop) {
    sendCoopState(c);
    sendCoopFinish({ win: true, encounterName: z.name, items: reward ? [reward] : [], classXp: baseClassXp });
  }
  advanceYear();
  if (!save.run) return;
  setCombat(null);
  notify(`Victoire dans ${z.name} ! ${[...gained, ...(classXp ? [`+${classXp} XP de classe`] : [])].join(" · ")}`, "success");
  persist();
  renderGame();
}

registerFinishCombat(finishCombat);
