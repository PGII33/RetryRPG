import { ATTACKS } from "./game-data.js";
import { attackById, companionById, elementalById } from "./catalog.js";
import { combat, persist, runState } from "./state.js";
import { coopState, sendCoopMessage, sendCoopState } from "./coop.js";
import { renderGame } from "./render.js";
import { processEnemyTurnStatuses, tickEnemyStatuses, tickPlayerStatuses } from "./combat-statuses.js";
import { allAlliesDead, firstLivingEnemyIndex, syncPlayerAllyFromRun, syncRunFromPlayerAlly } from "./combat-units.js";
import { buildTurnQueue, effectiveUnitSpeed } from "./combat-queue.js";
import { chooseAutoAttackForAlly } from "./combat-ai.js";
import { executeAllyAttack, executeEnemyTurn, triggerFinishCombat } from "./combat-attacks.js";

/** Pause entre deux tours automatiques, raccourcie quand le joueur ne prend aucune décision. */
const STEP_MS = 500;
const FAST_STEP_MS = 150;

export const stepDelayFor = allies => (allies.every(ally => ally.auto) ? FAST_STEP_MS : STEP_MS);

let stepTimer = null;

export function clearStepTimer() {
  if (stepTimer) {
    clearTimeout(stepTimer);
    stepTimer = null;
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

/**
 * Applique les effets de début de tour d'un allié.
 * Renvoie `ready` s'il peut agir, `acted` si son tour est perdu, `finished` si le combat se termine.
 */
function beginAllyTurn(c, ally) {
  syncPlayerAllyFromRun(c);
  const { diedFromStatus, stunned } = processEnemyTurnStatuses(ally);
  if (ally.isPlayer) syncRunFromPlayerAlly(c);
  if (diedFromStatus) {
    if (!allAlliesDead(c)) return "acted";
    triggerFinishCombat(false);
    return "finished";
  }
  if (stunned) {
    c.actingId = ally.uid;
    c.lastTargetId = ally.uid;
    c.log.unshift(`${ally.name} est étourdi et ne peut pas agir ce tour.`);
    return "acted";
  }
  return "ready";
}

/** Joue le tour d'une unité contrôlée par l'ordinateur (ennemi ou allié automatisé). */
function playAutomaticTurn(c, entry) {
  if (entry.side === "enemy") return executeEnemyTurn(entry.index);
  if (beginAllyTurn(c, c.allies[entry.index]) !== "ready") return;
  const { attack, targetIndex } = chooseAutoAttackForAlly(entry.index);
  executeAllyAttack(entry.index, attack, targetIndex);
}

const isOngoing = c => combat === c && !c.finished;

function broadcast(c) {
  sendCoopState(c);
  renderGame();
}

/** Fait progresser la file des tours jusqu'à la prochaine décision du joueur ou la fin du combat. */
export function advanceTurnQueue(fromManualAction = false) {
  const c = combat;
  if (!c || c.finished) return;
  clearStepTimer();

  const delay = Number.isFinite(c.stepDelayMs) ? c.stepDelayMs : 500;
  const runSync = delay <= 0 || isSimpleTrailingEnemy(c, fromManualAction);

  while (isOngoing(c)) {
    if (!c.turnQueue || c.queueIndex >= c.turnQueue.length) advanceRoundEnd(c);

    const entry = c.turnQueue[c.queueIndex];
    if (!entry) break;
    const unit = (entry.side === "ally" ? c.allies : c.enemies)[entry.index];
    if (!unit || unit.hp <= 0) {
      c.queueIndex += 1;
      continue;
    }

    if (entry.side === "ally" && !unit.auto) {
      const outcome = beginAllyTurn(c, unit);
      if (outcome === "finished") return;
      if (outcome === "ready") {
        c.waitingForAllyIndex = entry.index;
        c.isStepping = false;
        c.actingId = unit.uid;
        persist();
        return broadcast(c);
      }
      c.queueIndex += 1;
      if (!runSync && unit.hp > 0) {
        c.isStepping = true;
        broadcast(c);
        stepTimer = setTimeout(() => advanceTurnQueue(false), delay);
        return;
      }
      continue;
    }

    if (!runSync) {
      c.isStepping = true;
      c.waitingForAllyIndex = null;
      broadcast(c);
      stepTimer = setTimeout(() => {
        if (!isOngoing(c)) return;
        playAutomaticTurn(c, entry);
        if (!isOngoing(c)) return;
        c.queueIndex += 1;
        if (c.queueIndex >= c.turnQueue.length) advanceRoundEnd(c);
        persist();
        broadcast(c);
        advanceTurnQueue(false);
      }, delay);
      return;
    }

    playAutomaticTurn(c, entry);
    if (!isOngoing(c)) return;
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

/** Laisse l'IA terminer le tour d'un allié qui vient de passer en mode automatique. */
export function resumeWithAutomaticTurn(c, allyIndex) {
  c.waitingForAllyIndex = null;
  const { attack, targetIndex } = chooseAutoAttackForAlly(allyIndex);
  executeAllyAttack(allyIndex, attack, targetIndex);
  if (!isOngoing(c)) return;
  c.queueIndex += 1;
  advanceTurnQueue(false);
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
    const defaults = companionById(allyId) || elementalById(allyId);
    r.allyAutoModes[allyId] = !(r.allyAutoModes[allyId] ?? defaults?.auto ?? false);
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
    resumeWithAutomaticTurn(combat, allyIndex);
  }
}

/** Confie tout le groupe à l'automatisation, ou rend la main au joueur. Sans effet sur l'équipier d'un duo. */
export function setFullAuto(enabled) {
  const c = combat;
  const r = runState();
  if (!c || c.finished || c.isCoop || !r) return;
  c.allies.forEach(ally => {
    if (!enabled && !ally.isPlayer) return;
    ally.auto = enabled;
    r.allyAutoModes[ally.id] = enabled;
  });
  c.stepDelayMs = stepDelayFor(c.allies);
  persist();
  renderGame();
  const waiting = c.waitingForAllyIndex;
  if (enabled && !c.isStepping && Number.isInteger(waiting)) resumeWithAutomaticTurn(c, waiting);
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
  const a = attackById(id);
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
