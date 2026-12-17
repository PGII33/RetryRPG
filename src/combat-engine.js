import { WEAPONS, CLASSES, ATTACKS, ENEMY_ATTACKS, COMPANIONS, BASE_WEAPON_XP } from "./game-data.js";
import { ENEMY_STATUS_EFFECTS } from "./status-config.js";
import { notify, fmtGold } from "./game-helpers.js";
import { save, combat, persist, runState } from "./state.js";
import { totals, lifeExpectancy } from "./formulas.js";
import { classLineage } from "./activities.js";
import { classProgressionHistory, level } from "./progression.js";
import { gainClassXp, gainMastery, log, spendGold, checkAgingMortality } from "./actions.js";
import { coopState, sendCoopMessage, sendCoopState } from "./coop.js";
import { renderGame } from "./ui.js";
import {
  hasEnemyStatus,
  applyPlayerStatuses,
  applyEnemyStatuses,
  normalizeEnemyStatuses,
  processEnemyTurnStatuses,
  tickPlayerStatuses,
  tickEnemyStatuses
} from "./combat-statuses.js";
import {
  syncPlayerAllyFromRun,
  syncRunFromPlayerAlly,
  firstLivingEnemyIndex,
  ensureValidSelectedTarget,
  allEnemiesDead,
  allAlliesDead
} from "./combat-units.js";
import {
  allyTotals,
  computeAttackStatsForAlly,
  calculateAllyDamage,
  calculateEnemyDamage,
  calculateCitadelThorns
} from "./combat-damage.js";

let stepTimer = null;
let onFinishCombatCallback = null;

export function registerFinishCombat(fn) {
  onFinishCombatCallback = fn;
}

export function clearStepTimer() {
  if (stepTimer) {
    clearTimeout(stepTimer);
    stepTimer = null;
  }
}

function triggerFinishCombat(win) {
  if (typeof onFinishCombatCallback === "function") {
    onFinishCombatCallback(win);
  }
}

export function effectiveUnitSpeed(unit, side) {
  let spd = unit.speed || 8;
  if (side === "ally" && unit.isPlayer) {
    spd = totals().attackSpeed;
  }
  if (hasEnemyStatus(unit, "slow")) {
    spd *= ENEMY_STATUS_EFFECTS.slow.speedMultiplier;
  }
  return spd;
}

export function buildTurnQueue(c) {
  if (!c) return [];
  syncPlayerAllyFromRun(c);
  const entries = [];
  (c.allies || []).forEach((ally, index) => {
    if (ally.hp > 0) {
      const spd = effectiveUnitSpeed(ally, "ally");
      const jitter = (Math.random() - 0.5) * 0.25;
      entries.push({ side: "ally", index, uid: ally.uid, speed: spd, sortKey: spd + jitter });
    }
  });
  (c.enemies || []).forEach((enemy, index) => {
    if (enemy.hp > 0) {
      const spd = effectiveUnitSpeed(enemy, "enemy");
      const jitter = (Math.random() - 0.5) * 0.25;
      entries.push({ side: "enemy", index, uid: enemy.uid, speed: spd, sortKey: spd + jitter });
    }
  });
  entries.sort((a, b) => {
    if (b.sortKey !== a.sortKey) return b.sortKey - a.sortKey;
    if (a.side !== b.side) return a.side === "ally" ? -1 : 1;
    return a.index - b.index;
  });
  c.turnQueue = entries;
  c.queueIndex = 0;
  return entries;
}

export function applyCitadelThorns(c, attacker, targetAlly, isGuarded, run = save.run) {
  const thorns = calculateCitadelThorns(targetAlly, isGuarded, run);
  if (!thorns || !attacker || attacker.hp <= 0) return "";
  attacker.hp = Math.max(0, attacker.hp - thorns);
  let msg = ` Riposte de Citadelle : ${attacker.name} subit ${thorns} dégâts${isGuarded ? " (Protection)" : ""}.`;
  if (attacker.hp <= 0) {
    msg += ` ${attacker.name} est vaincu !`;
    ensureValidSelectedTarget(c);
  }
  return msg;
}

export function executeAllyAttack(allyIndex, a, targetIndex) {
  const c = combat;
  if (!c || c.finished || !a) return false;
  const ally = c.allies[allyIndex];
  if (!ally || ally.hp <= 0) return false;
  syncPlayerAllyFromRun(c);

  const r = save.run;
  const tot = allyTotals(ally);
  const attackContext = computeAttackStatsForAlly(ally, a);
  const { stats, cost, weaponLegacy, check } = attackContext;
  if (!check.available) {
    if (ally.isPlayer) notify(check.reasons[0] || "Attaque indisponible.");
    return false;
  }

  ally.mana = Math.max(0, ally.mana - cost);
  if (ally.isPlayer) {
    r.mana = ally.mana;
  }

  const levelTag = (ally.isPlayer && !a.classId && (a.weapon || a.element)) ? ` (${stats.levelLabel})` : "";
  const actorPrefix = c.allies.length > 1 ? `${ally.name} · ` : "";
  let line = `Tour ${c.turn} : ${actorPrefix}${a.name}${levelTag}.`;

  if (a.goldCost && ally.isPlayer) {
    spendGold(a.goldCost);
    line += ` (-${fmtGold(a.goldCost, "or")})`;
  }
  if (a.hpCost) {
    const hpCostAmount = Math.max(1, Math.round((ally.maxHp || 100) * a.hpCost));
    if (ally.hp <= hpCostAmount) {
      if (ally.isPlayer) notify(`PV insuffisants (${hpCostAmount + 1} PV requis).`);
      return false;
    }
    ally.hp = Math.max(1, ally.hp - hpCostAmount);
    if (ally.isPlayer) r.hp = ally.hp;
    line += ` (-${hpCostAmount} PV)`;
  }
  if (a.ageCost && ally.isPlayer) {
    r.age += a.ageCost;
    line += ` (+${a.ageCost} an${a.ageCost > 1 ? "s" : ""} d'âge)`;
  }
  if (ally.isPlayer && a.classId && (classLineage(r.classId).includes(a.classId) || classProgressionHistory(r).includes(a.classId))) {
    const classXp = gainClassXp(0.25, classLineage(r.classId).includes(a.classId) ? null : a.classId);
    line += ` +${classXp} XP de classe.`;
    log(`Attaque de ${CLASSES[a.classId].name} : +${classXp} XP de classe.`);
  }

  c.actingId = ally.uid;

  if (a.type === "heal") {
    const livingAllies = c.allies.filter(u => u.hp > 0);
    const targetAlly = livingAllies.slice().sort((x, y) => (x.hp / x.maxHp) - (y.hp / y.maxHp))[0] || ally;
    const heal = 16 + (tot.magicPower || 0) * 0.4;
    targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + heal);
    if (targetAlly.isPlayer) r.hp = targetAlly.hp;
    c.lastTargetId = targetAlly.uid;
    line += targetAlly.uid === ally.uid
      ? ` Soin de ${Math.round(heal)} PV.`
      : ` Soigne ${targetAlly.name} de ${Math.round(heal)} PV.`;
  } else if (a.type === "buff") {
    const msgs = applyPlayerStatuses(ally, ["guard"]);
    if (ally.isPlayer) syncRunFromPlayerAlly(c);
    c.lastTargetId = ally.uid;
    line += ` ${msgs.length ? msgs.join(", ") : "Protection active"}.`;
  } else {
    const idx = Number.isInteger(targetIndex) && c.enemies[targetIndex]?.hp > 0
      ? targetIndex
      : ensureValidSelectedTarget(c);
    const e = c.enemies[idx];
    if (!e || e.hp <= 0) return false;
    c.lastTargetId = e.uid;
    normalizeEnemyStatuses(e);

    if (Math.random() * 100 > stats.accuracy + ((tot.accuracy || 80) - 80) + (weaponLegacy.accuracy || 0)) {
      line += ` ${e.name} esquive l'attaque.`;
    } else {
      const hit = calculateAllyDamage(ally, e, a, attackContext, r);
      if (hit.notes.length) {
        line += ` ${hit.notes.join(" ")}`;
      }

      e.hp = Math.max(0, e.hp - hit.totalDamage);
      line += ` ${e.name} subit ${hit.damage} dégâts${hit.critical ? " critiques" : ""}${hit.doubleHit ? ` + ${hit.bonusHitDamage} (double frappe)` : ""} (${hit.resLabel}).`;

      if (ally.isPlayer && a.weapon) {
        const masteryGain = gainMastery("weaponMastery", a.weapon, BASE_WEAPON_XP);
        log(`Attaque avec ${WEAPONS[a.weapon]} : +${masteryGain} XP de compétence.`);
      }
      if (a.goldGain && ally.isPlayer) {
        const bonusGold = Math.max(1, Math.round(a.goldGain + (tot.luck || 0) * 0.5));
        r.gold = (r.gold || 0) + bonusGold;
        save.legacy.goldEarned = (save.legacy.goldEarned || 0) + bonusGold;
        line += ` (+${fmtGold(bonusGold, "or")})`;
      }
      const poisonLvl = a.selfPoison
        ? (ally.isPlayer ? Math.min(7, level(r.techniqueMastery?.poisonResistance?.xp || 0) + 1) : 1)
        : 1;
      if (e.hp > 0 && a.status?.length) {
        const statusSpecs = a.selfPoison
          ? a.status.map(st => (st === "poison" ? { id: "poison", level: poisonLvl } : st))
          : a.status;
        const statusMessages = applyEnemyStatuses(e, statusSpecs, a.statusChance ?? 1);
        if (statusMessages.length) line += ` ${statusMessages.join(", ")}.`;
      }
      if (e.hp > 0 && a.randomStatus?.length) {
        const picked = a.randomStatus[Math.floor(Math.random() * a.randomStatus.length)];
        const statusMessages = applyEnemyStatuses(e, [picked], a.statusChance ?? 1);
        if (statusMessages.length) line += ` ${statusMessages.join(", ")}.`;
      }
      if (a.selfPoison) {
        const selfMsgs = applyPlayerStatuses(ally, [{ id: "poison", level: poisonLvl }]);
        if (selfMsgs.length) line += ` Auto-poison : ${selfMsgs.join(", ")}.`;
      }
      if (e.hp <= 0) {
        line += ` ${e.name} est vaincu !`;
        ensureValidSelectedTarget(c);
      }
    }
  }

  c.log.unshift(line);
  if (ally.isPlayer) syncRunFromPlayerAlly(c);
  if (a.ageCost && ally.isPlayer && r.age > lifeExpectancy()) {
    if (checkAgingMortality()) return true;
  }
  if (allEnemiesDead(c)) {
    triggerFinishCombat(true);
    return true;
  }
  return true;
}

export function chooseAutoAttackForAlly(allyIndex) {
  const c = combat;
  const ally = c.allies[allyIndex];
  const livingEnemies = c.enemies.filter(e => e.hp > 0);
  const target = c.enemies[c.selectedTarget]?.hp > 0
    ? c.enemies[c.selectedTarget]
    : (livingEnemies[0] || c.enemies[0]);

  const rawIds = (ally.attacks || []).filter(Boolean);
  const pool = rawIds.length ? rawIds : ["punch"];
  const usable = pool
    .map(id => ATTACKS.find(a => a.id === id))
    .filter(a => a && computeAttackStatsForAlly(ally, a).check.available);

  const someoneHurt = c.allies.some(u => u.hp > 0 && u.hp < u.maxHp * 0.45);
  const healAtk = someoneHurt ? usable.find(x => x.type === "heal") : null;
  if (healAtk) return { attack: healAtk, targetIndex: c.enemies.indexOf(target) };

  const offensive = usable.filter(x => x.type !== "heal" && x.type !== "buff");
  if (offensive.length && target) {
    let best = { attack: offensive[0], targetIndex: c.enemies.indexOf(target), score: -Infinity };
    for (const atk of offensive) {
      const { stats } = computeAttackStatsForAlly(ally, atk);
      for (const e of livingEnemies) {
        const eIdx = c.enemies.indexOf(e);
        const mult = Math.max(0.1, 1 - (e.res?.[atk.damage] || 0) / 100);
        const score = stats.power * mult;
        if (score > best.score) {
          best = { attack: atk, targetIndex: eIdx, score };
        }
      }
    }
    return best;
  }

  return { attack: usable[0] || ATTACKS[0], targetIndex: c.enemies.indexOf(target) };
}

export function executeEnemyTurn(enemyIndex) {
  const c = combat;
  if (!c || c.finished) return;
  const e = c.enemies[enemyIndex];
  if (!e || e.hp <= 0) return;

  syncPlayerAllyFromRun(c);
  normalizeEnemyStatuses(e);
  c.actingId = e.uid;

  const statusTurn = processEnemyTurnStatuses(e);
  if (statusTurn.diedFromStatus) {
    ensureValidSelectedTarget(c);
    if (allEnemiesDead(c)) {
      triggerFinishCombat(true);
    }
    return;
  }
  if (statusTurn.stunned) {
    c.lastTargetId = e.uid;
    c.log.unshift(`${e.name} est étourdi et ne peut pas agir ce tour.`);
    return;
  }

  const attackPool = (e.attacks || [])
    .map(id => ENEMY_ATTACKS[id])
    .filter(Boolean);
  const livingEnemies = c.enemies.filter(u => u.hp > 0);
  const injuredEnemy = livingEnemies.find(u => u.hp < u.maxHp * 0.55);
  const healCandidates = attackPool.filter(a => a.type === "heal");
  let chosen = null;
  if (injuredEnemy && healCandidates.length && Math.random() < 0.45) {
    chosen = healCandidates[Math.floor(Math.random() * healCandidates.length)];
  } else {
    const nonHeal = attackPool.filter(a => a.type !== "heal");
    const candidates = nonHeal.length ? nonHeal : attackPool;
    chosen = candidates[Math.floor(Math.random() * candidates.length)] || ENEMY_ATTACKS.bite;
  }

  if (chosen.type === "heal") {
    const targets = chosen.target === "all"
      ? livingEnemies
      : [livingEnemies.slice().sort((x, y) => (x.hp / x.maxHp) - (y.hp / y.maxHp))[0]];
    const amount = chosen.power || 14;
    targets.forEach(t => {
      t.hp = Math.min(t.maxHp, t.hp + amount);
    });
    c.lastTargetId = targets[0]?.uid || e.uid;
    c.log.unshift(`${e.name} utilise ${chosen.name} et restaure ${amount} PV.`);
    return;
  }

  if (chosen.type === "buff") {
    const targets = chosen.target === "all" ? livingEnemies : [e];
    targets.forEach(t => applyEnemyStatuses(t, ["guard"]));
    c.lastTargetId = targets[0]?.uid || e.uid;
    c.log.unshift(`${e.name} utilise ${chosen.name} (Protection active).`);
    return;
  }

  const livingAllies = c.allies.filter(a => a.hp > 0);
  if (!livingAllies.length) return;
  const targets = chosen.target === "all"
    ? livingAllies
    : [livingAllies[Math.floor(Math.random() * livingAllies.length)]];

  const isSlowed = hasEnemyStatus(e, "slow");
  const effectiveEnemySpeed = isSlowed ? e.speed * ENEMY_STATUS_EFFECTS.slow.speedMultiplier : e.speed;

  for (const ally of targets) {
    if (ally.hp <= 0) continue;
    c.lastTargetId = ally.uid;
    const tot = allyTotals(ally);

    const { damageTaken, isGuarded, isBlinded, accuracy } = calculateEnemyDamage(e, ally, chosen, c.zone?.difficulty || 1);

    if (Math.random() * 100 > accuracy) {
      c.log.unshift(`${e.name} utilise ${chosen.name} sur ${ally.name}${isBlinded ? " (aveuglé)" : ""}, mais échoue !`);
      continue;
    }

    const dodgeChance = Math.max(0.02, Math.min(0.65, ((tot.evasion || 6) - effectiveEnemySpeed * 0.5) / 100));
    if (Math.random() < dodgeChance) {
      c.log.unshift(`${ally.name} esquive ${chosen.name} de ${e.name} !`);
      continue;
    }

    ally.hp -= damageTaken;
    let statusMsg = "";
    if (ally.hp > 0 && chosen.status?.length) {
      const applied = applyPlayerStatuses(ally, chosen.status.map(id => ({ id, chance: chosen.statusChance ?? 1 })));
      if (applied.length) statusMsg = ` (${applied.join(", ")})`;
    }
    const thornsMsg = damageTaken > 0
      ? applyCitadelThorns(c, e, ally, isGuarded, save.run)
      : "";
    const targetPrefix = c.allies.length > 1 ? ` à ${ally.name}` : "";
    c.log.unshift(`${e.name} (${chosen.name}) inflige ${damageTaken} dégâts${targetPrefix}${isSlowed ? " (ralenti)" : ""}${isGuarded ? " (Garde)" : ""}${statusMsg}.${thornsMsg}`);

    if (ally.isPlayer && ally.hp <= 0 && Math.random() < 0.12) {
      ally.hp = 1;
      c.log.unshift("Dernier souffle : vous survivez à l'attaque mortelle.");
    } else if (ally.hp <= 0) {
      ally.hp = 0;
      if (c.allies.length > 1) {
        c.log.unshift(`${ally.name} est hors de combat !`);
      }
    }
    if (ally.isPlayer) syncRunFromPlayerAlly(c);
    if (allAlliesDead(c)) {
      triggerFinishCombat(false);
      return;
    }
    if (allEnemiesDead(c)) {
      triggerFinishCombat(true);
      return;
    }
    if (e.hp <= 0) {
      break;
    }
  }
}

function tickAllRoundStatuses(c) {
  (c.enemies || []).forEach(e => {
    if (e.hp > 0) tickEnemyStatuses(e);
  });
  (c.allies || []).forEach(a => {
    if (a.hp > 0) {
      tickPlayerStatuses(a);
      if (a.isPlayer) syncRunFromPlayerAlly(c);
    }
  });
}

function advanceRoundEnd(c) {
  tickAllRoundStatuses(c);
  c.turn += 1;
  buildTurnQueue(c);
}

function isSimpleTrailingEnemy(c, fromManualAction) {
  return Boolean(
    fromManualAction &&
    c.allies.length === 1 &&
    c.enemies.length === 1 &&
    c.queueIndex === 1 &&
    c.turnQueue[0]?.side === "ally" &&
    c.turnQueue[1]?.side === "enemy" &&
    effectiveUnitSpeed(c.allies[0], "ally") >= effectiveUnitSpeed(c.enemies[0], "enemy")
  );
}

function processSingleTurnEntry(entry) {
  const c = combat;
  if (!c || c.finished) return "finished";

  if (entry.side === "enemy") {
    const e = c.enemies[entry.index];
    if (!e || e.hp <= 0) return "skip";
    executeEnemyTurn(entry.index);
    return c.finished ? "finished" : "acted";
  }

  const ally = c.allies[entry.index];
  if (!ally || ally.hp <= 0) return "skip";
  syncPlayerAllyFromRun(c);

  const statusTurn = processEnemyTurnStatuses(ally);
  if (ally.isPlayer) syncRunFromPlayerAlly(c);
  if (statusTurn.diedFromStatus) {
    if (allAlliesDead(c)) {
      triggerFinishCombat(false);
      return "finished";
    }
    return "acted";
  }
  if (statusTurn.stunned) {
    c.actingId = ally.uid;
    c.lastTargetId = ally.uid;
    c.log.unshift(`${ally.name} est étourdi et ne peut pas agir ce tour.`);
    return "acted";
  }

  if (ally.auto) {
    const { attack, targetIndex } = chooseAutoAttackForAlly(entry.index);
    executeAllyAttack(entry.index, attack, targetIndex);
    return c.finished ? "finished" : "acted";
  }

  return "manual";
}

export function advanceTurnQueue(fromManualAction = false) {
  const c = combat;
  if (!c || c.finished) return;
  clearStepTimer();

  const delay = Number.isFinite(c.stepDelayMs) ? c.stepDelayMs : 500;
  const runSync = delay <= 0 || isSimpleTrailingEnemy(c, fromManualAction);

  while (c && !c.finished) {
    if (!c.turnQueue || c.queueIndex >= c.turnQueue.length) {
      advanceRoundEnd(c);
    }

    const entry = c.turnQueue[c.queueIndex];
    if (!entry) break;
    const unit = entry.side === "ally" ? c.allies[entry.index] : c.enemies[entry.index];
    if (!unit || unit.hp <= 0) {
      c.queueIndex += 1;
      continue;
    }

    if (entry.side === "ally" && !unit.auto) {
      syncPlayerAllyFromRun(c);
      const statusTurn = processEnemyTurnStatuses(unit);
      if (unit.isPlayer) syncRunFromPlayerAlly(c);
      if (statusTurn.diedFromStatus) {
        if (allAlliesDead(c)) {
          triggerFinishCombat(false);
          return;
        }
        c.queueIndex += 1;
        continue;
      }
      if (statusTurn.stunned) {
        c.actingId = unit.uid;
        c.lastTargetId = unit.uid;
        c.log.unshift(`${unit.name} est étourdi et ne peut pas agir ce tour.`);
        c.queueIndex += 1;
        if (delay > 0 && !runSync) {
          c.isStepping = true;
          sendCoopState(c);
          renderGame();
          stepTimer = setTimeout(() => advanceTurnQueue(false), delay);
          return;
        }
        continue;
      }

      c.waitingForAllyIndex = entry.index;
      c.isStepping = false;
      c.actingId = unit.uid;
      persist();
      sendCoopState(c);
      renderGame();
      return;
    }

    if (!runSync) {
      c.isStepping = true;
      c.waitingForAllyIndex = null;
      sendCoopState(c);
      renderGame();
      stepTimer = setTimeout(() => {
        if (!combat || combat.finished) return;
        processSingleTurnEntry(entry);
        if (!combat || combat.finished) return;
        combat.queueIndex += 1;
        if (combat.queueIndex >= combat.turnQueue.length) {
          advanceRoundEnd(combat);
        }
        persist();
        sendCoopState(combat);
        renderGame();
        advanceTurnQueue(false);
      }, delay);
      return;
    }

    const res = processSingleTurnEntry(entry);
    if (res === "finished" || !combat || combat.finished) return;
    c.queueIndex += 1;
  }
}

export function selectTarget(index) {
  if (!combat || combat.finished) return;
  const idx = Number(index);
  if (!Number.isInteger(idx) || !combat.enemies[idx] || combat.enemies[idx].hp <= 0) return;
  combat.selectedTarget = idx;
  renderGame();
}

export function toggleCompanion(companionId) {
  if (combat) return;
  const r = runState();
  const comp = COMPANIONS.find(c => c.id === companionId);
  if (!r || !comp) return;
  if (!(r.unlockedCompanions || []).includes(companionId)) {
    return notify("Vous devez d'abord engager ce mercenaire dans le Commerce.");
  }
  r.selectedCompanions ||= [];
  if (r.selectedCompanions.includes(companionId)) {
    r.selectedCompanions = r.selectedCompanions.filter(id => id !== companionId);
  } else {
    r.selectedCompanions.push(companionId);
  }
  persist();
  renderGame();
}

export function toggleAllyAuto(allyId) {
  const r = runState();
  if (coopState.role === "guest" && combat?.isCoop) {
    if (allyId !== "player-2") return;
    const current = Boolean(combat.allies?.[1]?.auto);
    sendCoopMessage({ type: "TOGGLE_AUTO", auto: !current });
    return;
  }
  if (!combat) {
    if (!r) return;
    r.allyAutoModes ||= { player: false };
    const comp = COMPANIONS.find(c => c.id === allyId);
    const prev = typeof r.allyAutoModes[allyId] === "boolean"
      ? r.allyAutoModes[allyId]
      : (comp ? comp.auto : false);
    r.allyAutoModes[allyId] = !prev;
    persist();
    renderGame();
    return;
  }

  const allyIndex = combat.allies.findIndex(a => a.id === allyId);
  if (allyIndex < 0) return;
  const ally = combat.allies[allyIndex];
  ally.auto = !ally.auto;
  if (r && !ally.isGuest) {
    r.allyAutoModes ||= { player: false };
    r.allyAutoModes[ally.id] = ally.auto;
  }
  persist();
  sendCoopState(combat);
  renderGame();

  if (ally.auto && !combat.isStepping && combat.waitingForAllyIndex === allyIndex) {
    combat.waitingForAllyIndex = null;
    const { attack, targetIndex } = chooseAutoAttackForAlly(allyIndex);
    executeAllyAttack(allyIndex, attack, targetIndex);
    if (combat && !combat.finished) {
      combat.queueIndex += 1;
      advanceTurnQueue(false);
    }
  }
}

export function chooseAttack(id, targetIndex = null) {
  if (!combat || combat.finished || combat.isStepping) return;
  if (coopState.role === "guest" && combat.isCoop) {
    if (combat.waitingForAllyIndex !== 1) return;
    const tIdx = targetIndex ?? combat.selectedTarget ?? firstLivingEnemyIndex(combat);
    sendCoopMessage({ type: "ACTION", attackId: id, targetIndex: tIdx });
    return;
  }
  const activeIdx = Number.isInteger(combat.waitingForAllyIndex) ? combat.waitingForAllyIndex : 0;
  if (combat.isCoop && activeIdx !== 0) return;
  const a = ATTACKS.find(x => x.id === id);
  if (!a) return;
  if (Number.isInteger(targetIndex) && combat.enemies[targetIndex]?.hp > 0) {
    combat.selectedTarget = targetIndex;
  }
  resolveRound(a, activeIdx);
}

export function autoTurn() {
  if (!combat || combat.finished || combat.isStepping) return;
  if (coopState.role === "guest" && combat.isCoop) {
    if (combat.waitingForAllyIndex !== 1) return;
    const { attack, targetIndex } = chooseAutoAttackForAlly(1);
    const atk = attack || ATTACKS[0];
    const tIdx = Number.isInteger(targetIndex)
      ? targetIndex
      : (combat.selectedTarget ?? firstLivingEnemyIndex(combat));
    sendCoopMessage({ type: "ACTION", attackId: atk.id, targetIndex: tIdx });
    return;
  }
  const activeIdx = Number.isInteger(combat.waitingForAllyIndex) ? combat.waitingForAllyIndex : 0;
  if (combat.isCoop && activeIdx !== 0) return;
  const { attack, targetIndex } = chooseAutoAttackForAlly(activeIdx);
  if (Number.isInteger(targetIndex)) combat.selectedTarget = targetIndex;
  resolveRound(attack || ATTACKS[0], activeIdx);
}

export function resolveRound(a, allyIndex = null) {
  if (!a || !combat || combat.finished) return;
  const c = combat;
  const idx = Number.isInteger(allyIndex)
    ? allyIndex
    : (Number.isInteger(c.waitingForAllyIndex) ? c.waitingForAllyIndex : 0);

  if (!c.turnQueue?.length) {
    buildTurnQueue(c);
  }
  const ok = executeAllyAttack(idx, a, c.selectedTarget);
  if (!ok || !combat || combat.finished) return;

  c.waitingForAllyIndex = null;
  const currentEntry = c.turnQueue[c.queueIndex];
  if (currentEntry && currentEntry.side === "ally" && currentEntry.index === idx) {
    c.queueIndex += 1;
  } else {
    const matchIdx = c.turnQueue.findIndex((e, i) => i >= c.queueIndex && e.side === "ally" && e.index === idx);
    c.queueIndex = matchIdx >= 0 ? matchIdx + 1 : c.queueIndex + 1;
  }

  advanceTurnQueue(true);
}