import { COMPANIONS, ELEMENTALS, ZONES, BASE_WIN_XP, BASE_DIFFICULTY_BONUS_XP } from "./game-data.js";
import { notify, fmtGold, fmtNumber, item, itemName } from "./game-helpers.js";
import { save, combat, setCombat, persist, runState, addItem } from "./state.js";
import { totals } from "./formulas.js";
import { elementalStats, scaledAllyCost } from "./progression.js";
import { gainClassXp, advanceYear, die, log, addShopItem, completeAction, spendGold, unlockChecks } from "./actions.js";
import { sendCoopState, sendCoopFinish } from "./coop.js";
import { renderGame } from "./ui.js";
import { attachCombatGetters, enemiesForZone, buildPlayerAlly, buildCompanionAlly, buildElementalAlly } from "./combat-units.js";
import { buildTurnQueue, advanceTurnQueue, clearStepTimer, registerFinishCombat } from "./combat-engine.js";

export * from "./combat-statuses.js";
export * from "./combat-units.js";
export * from "./combat-damage.js";
export * from "./combat-engine.js";
export * from "./combat-coop.js";

export function startCombat(zoneId, force = false) {
  if (combat) return;
  const z = ZONES.find(x => x.id === zoneId);
  if (!z) return;
  const r = runState();
  const s = totals();

  const unlocked = r.unlockedCompanions || [];
  const validSelectedIds = (r.selectedCompanions || [])
    .filter(cid => unlocked.includes(cid));
  r.selectedCompanions = validSelectedIds;
  const selectedConfigs = validSelectedIds
    .map(cid => COMPANIONS.find(c => c.id === cid))
    .filter(Boolean);
  const totalMercenaryCost = selectedConfigs.reduce((sum, c) => sum + scaledAllyCost(c.combatCost || 0, r), 0);

  const unlockedElems = r.unlockedElementals || [];
  const validSelectedElemIds = (r.selectedElementals || [])
    .filter(eid => unlockedElems.includes(eid));
  r.selectedElementals = validSelectedElemIds;
  const selectedElementalConfigs = validSelectedElemIds
    .map(eid => ELEMENTALS.find(e => e.id === eid))
    .filter(Boolean);

  if (force && (r.gold || 0) < totalMercenaryCost) {
    return notify(`Or insuffisant pour payer la solde de vos mercenaires (${fmtGold(totalMercenaryCost)} requis, ${fmtGold(r.gold || 0)} disponibles).`);
  }

  if (!r.discoveredZones.includes(z.id)) {
    r.discoveredZones.push(z.id);
    save.legacy.discoveries = [...new Set([...(save.legacy.discoveries || []), z.id])];
    addShopItem(1);
  }
  const chance = Math.max(0.05, Math.min(0.65, 0.18 + z.difficulty * 0.045 - s.agility * 0.012));
  if (!force && Math.random() >= chance) {
    r.explorations++;
    const reward = Math.random() < 0.5 ? z.reward[0] : null;
    if (reward) {
      addItem(reward);
      r.itemsFound++;
      if (item(reward).kind === "material") r.materials++;
      if (item(reward).kind === "ingredient") r.ingredients = (r.ingredients || 0) + 1;
    }
    const result = reward
      ? `Exploration de ${z.name} sans combat : ${itemName(reward)} x1 trouvé.`
      : `Exploration de ${z.name} sans combat : aucune ressource trouvée.`;
    return completeAction(result, { agility: 0.2, luck: 0.15 });
  }

  const paidCompanions = [];
  const unpaidNames = [];
  let paidTotal = 0;
  for (const comp of selectedConfigs) {
    const cost = scaledAllyCost(comp.combatCost || 0, r);
    if ((r.gold || 0) >= cost) {
      spendGold(cost);
      paidTotal += cost;
      paidCompanions.push(comp);
    } else {
      unpaidNames.push(`${comp.name} (${fmtGold(cost)})`);
    }
  }

  const paidElementals = [];
  const unsummonedElemNames = [];
  let paidManaTotal = 0;
  for (const elem of selectedElementalConfigs) {
    const cost = elementalStats(elem, r).combatManaCost;
    if ((r.mana || 0) >= cost) {
      r.mana = Math.max(0, (r.mana || 0) - cost);
      paidManaTotal += cost;
      paidElementals.push(elem);
    } else {
      unsummonedElemNames.push(`${elem.name} (${fmtNumber(cost)} mana)`);
    }
  }

  const enemies = enemiesForZone(z);
  const companions = paidCompanions
    .map((comp, idx) => buildCompanionAlly(comp.id, idx + 1, r))
    .filter(Boolean);
  const elementals = paidElementals
    .map((elem, idx) => buildElementalAlly(elem.id, companions.length + idx + 1, r))
    .filter(Boolean);
  const allies = [buildPlayerAlly(r), ...companions, ...elementals];

  const initialLogs = [
    `Entrée dans ${z.name}. Rencontre contre ${enemies.map(e => e.name).join(", ")} (${Math.round(chance * 100)}%).`
  ];
  if (paidTotal > 0) {
    initialLogs.unshift(`Solde des mercenaires versée : -${fmtGold(paidTotal)}.`);
    log(`Solde des mercenaires versée pour ${z.name} : -${fmtGold(paidTotal)}.`);
  }
  if (unpaidNames.length) {
    initialLogs.unshift(`Solde impayée : ${unpaidNames.join(", ")} refuse(nt) de combattre.`);
  }
  if (paidManaTotal > 0) {
    initialLogs.unshift(`Invocation des élémentaires : -${fmtNumber(paidManaTotal)} mana.`);
    log(`Invocation des élémentaires pour ${z.name} : -${fmtNumber(paidManaTotal)} mana.`);
  }
  if (unsummonedElemNames.length) {
    initialLogs.unshift(`Mana insuffisant : ${unsummonedElemNames.join(", ")} n'a/n'ont pas pu être invoqué(s).`);
  }

  const combatObj = attachCombatGetters({
    zone: z,
    isCoop: false,
    coopEncounterId: null,
    allies,
    enemies,
    selectedTarget: 0,
    turn: 1,
    turnQueue: [],
    queueIndex: 0,
    waitingForAllyIndex: null,
    isStepping: false,
    stepDelayMs: 500,
    actingId: null,
    lastTargetId: null,
    log: initialLogs,
    finished: false
  });
  buildTurnQueue(combatObj);
  setCombat(combatObj);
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

  r.clearedZones ||= [];
  if (!c.isCoop && !r.clearedZones.includes(z.id)) {
    r.clearedZones.push(z.id);
  }
  const rewardPool = z.reward || ["old-gem"];
  const reward = rewardPool[Math.floor(Math.random() * rewardPool.length)];
  const gained = [];
  if (reward) {
    addItem(reward);
    r.itemsFound++;
    if (item(reward)?.kind === "material") r.materials++;
    if (item(reward)?.kind === "ingredient") r.ingredients = (r.ingredients || 0) + 1;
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
  persist();
  renderGame();
}

registerFinishCombat(finishCombat);