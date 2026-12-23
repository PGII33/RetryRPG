import { COOP_ENCOUNTERS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { notify, warn } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, setCombat, persist, runState, grantRunItem } from "./state.js";
import { gainClassXp, log } from "./gains.js";
import { die } from "./lifecycle.js";
import { recordKills } from "./codex.js";
import { recordVictory } from "./quests.js";
import {
  coopState,
  registerCoopHandlers,
  createPlayerSnapshot,
  sendCoopMessage,
  sendCoopState,
  isCoopConnected
} from "./coop.js";
import { renderGame } from "./render.js";
import {
  attachCombatGetters,
  createCombat,
  instantiateCreature,
  buildPlayerAlly,
  buildGuestAlly,
  syncGuestRunFromRemoteCombat
} from "./combat-units.js";
import { buildTurnQueue } from "./combat-queue.js";
import { advanceTurnQueue, resolveRound, resumeWithAutomaticTurn } from "./combat-engine.js";

export function startCoopCombat(encounterId) {
  if (combat) return;
  if (coopState.role !== "host" || !isCoopConnected()) {
    return warn("Connexion Coop 2v2 requise pour lancer le combat.");
  }
  const enc = COOP_ENCOUNTERS.find(e => e.id === encounterId) || COOP_ENCOUNTERS[0];
  if (!enc) return;
  const r = runState();
  const allies = [buildPlayerAlly(r), buildGuestAlly(coopState.remoteSnapshot)];
  const enemies = enc.enemies.map((cid, idx) => instantiateCreature(cid, idx, enc.hpScale || 1));

  const combatObj = createCombat({
    zone: { id: enc.id, name: enc.name, difficulty: enc.difficulty, reward: enc.reward },
    coopEncounterId: enc.id,
    allies,
    enemies,
    stepDelayMs: 400,
    log: [`Combat Coop 2v2 : ${enc.name} ! ${allies[0].name} et ${allies[1].name} affrontent ${enemies.map(e => e.name).join(" & ")}.`]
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
    const a = attackById(msg.attackId);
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
      resumeWithAutomaticTurn(combat, 1);
    }
  },
  onFinish(info) {
    if (coopState.role !== "guest") return;
    const r = save.run;
    if (!r) return;
    if (info.win) {
      recordKills(combat?.enemies);
      recordVictory(combat?.enemies);
      r.statuses = [];
      (info.items || []).forEach(id => {
        grantRunItem(id);
      });
      const gainedNames = (info.items || []).map(id => `${itemName(id)} x1`).join(", ");
      const xp = info.classXp ? gainClassXp(info.classXp) : 0;
      log(`Coop 2v2 remportée (${info.encounterName}) : ${gainedNames}${xp ? ` ; +${xp} XP de classe` : ""}.`);
      notify(`Victoire Coop ! ${gainedNames}`, "success");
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
