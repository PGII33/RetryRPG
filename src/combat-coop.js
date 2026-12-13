import { ATTACKS, COOP_ENCOUNTERS } from "./game-data.js";
import { notify, item, itemName } from "./game-helpers.js";
import { save, combat, setCombat, persist, runState, addItem } from "./state.js";
import { gainClassXp, die, log } from "./actions.js";
import {
  coopState,
  registerCoopHandlers,
  createPlayerSnapshot,
  sendCoopMessage,
  sendCoopState,
  isCoopConnected
} from "./coop.js";
import { renderGame } from "./ui.js";
import {
  attachCombatGetters,
  instantiateCreature,
  buildPlayerAlly,
  buildGuestAlly,
  syncGuestRunFromRemoteCombat
} from "./combat-units.js";
import {
  buildTurnQueue,
  advanceTurnQueue,
  chooseAutoAttackForAlly,
  executeAllyAttack,
  resolveRound
} from "./combat-engine.js";

export function startCoopCombat(encounterId) {
  if (combat) return;
  if (coopState.role !== "host" || !isCoopConnected()) {
    return notify("Connexion Coop 2v2 requise pour lancer le combat.");
  }
  const enc = COOP_ENCOUNTERS.find(e => e.id === encounterId) || COOP_ENCOUNTERS[0];
  if (!enc) return;
  const r = runState();
  const allies = [buildPlayerAlly(r), buildGuestAlly(coopState.remoteSnapshot)];
  const enemies = enc.enemies.map((cid, idx) => instantiateCreature(cid, idx, enc.hpScale || 1));

  const combatObj = attachCombatGetters({
    zone: { id: enc.id, name: enc.name, difficulty: enc.difficulty, reward: enc.reward },
    isCoop: true,
    coopEncounterId: enc.id,
    allies,
    enemies,
    selectedTarget: 0,
    turn: 1,
    turnQueue: [],
    queueIndex: 0,
    waitingForAllyIndex: null,
    isStepping: false,
    stepDelayMs: 400,
    actingId: null,
    lastTargetId: null,
    log: [`Combat Coop 2v2 : ${enc.name} ! ${allies[0].name} et ${allies[1].name} affrontent ${enemies.map(e => e.name).join(" & ")}.`],
    finished: false
  });
  buildTurnQueue(combatObj);
  setCombat(combatObj);
  sendCoopState(combatObj);
  advanceTurnQueue(false);
}

registerCoopHandlers({
  onState(remoteCombat) {
    if (coopState.role !== "guest" || !remoteCombat) return;
    syncGuestRunFromRemoteCombat(remoteCombat);
    if (combat?.isCoop && Number.isInteger(combat.selectedTarget) && remoteCombat.enemies?.[combat.selectedTarget]?.hp > 0) {
      remoteCombat.selectedTarget = combat.selectedTarget;
    }
    attachCombatGetters(remoteCombat);
    setCombat(remoteCombat);
    persist();
    renderGame();
  },
  onGuestAction(msg) {
    if (coopState.role !== "host" || !combat || combat.finished || !combat.isCoop) return;
    if (combat.waitingForAllyIndex !== 1) return;
    const a = ATTACKS.find(x => x.id === msg.attackId);
    if (!a) return;
    if (Number.isInteger(msg.targetIndex) && combat.enemies[msg.targetIndex]?.hp > 0) {
      combat.selectedTarget = msg.targetIndex;
    }
    resolveRound(a, 1);
  },
  onGuestToggleAuto(msg) {
    if (coopState.role !== "host" || !combat || combat.finished || !combat.isCoop) return;
    const ally = combat.allies?.[1];
    if (!ally) return;
    ally.auto = Boolean(msg.auto);
    sendCoopState(combat);
    renderGame();
    if (ally.auto && !combat.isStepping && combat.waitingForAllyIndex === 1) {
      combat.waitingForAllyIndex = null;
      const { attack, targetIndex } = chooseAutoAttackForAlly(1);
      executeAllyAttack(1, attack, targetIndex);
      if (combat && !combat.finished) {
        combat.queueIndex += 1;
        advanceTurnQueue(false);
      }
    }
  },
  onFinish(info) {
    if (coopState.role !== "guest") return;
    const r = save.run;
    if (!r) return;
    if (info.win) {
      r.statuses = [];
      (info.items || []).forEach(id => {
        addItem(id);
        r.itemsFound++;
        if (item(id)?.kind === "material") r.materials++;
        if (item(id)?.kind === "ingredient") r.ingredients = (r.ingredients || 0) + 1;
      });
      const gainedNames = (info.items || []).map(id => `${itemName(id)} x1`).join(", ");
      const xp = info.classXp ? gainClassXp(info.classXp) : 0;
      log(`Coop 2v2 remportée (${info.encounterName}) : ${gainedNames}${xp ? ` ; +${xp} XP de classe` : ""}.`);
      notify(`Victoire Coop ! ${gainedNames}`);
      const updatedSnap = createPlayerSnapshot();
      if (updatedSnap) sendCoopMessage({ type: "HELLO", snapshot: updatedSnap });
      setCombat(null);
      persist();
      renderGame();
    } else {
      setCombat(null);
      return die(`Défaite mortelle en Coop 2v2 (${info.encounterName}).`);
    }
  },
  onStatusChange() {
    if (!combat) renderGame();
  }
});