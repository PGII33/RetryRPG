import { BASE_WIN_XP, BASE_DIFFICULTY_BONUS_XP, BOSSES, BOSS_SCALING, ELEMENTS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { fmtGold } from "./format.js";
import { confirmDialog, notify, warn } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, setCombat, persist, runState, grantRunItem } from "./state.js";
import { gainClassXp, gainMastery, log } from "./gains.js";
import { spendGold } from "./economy.js";
import { advanceYear, die } from "./lifecycle.js";
import { recordKills } from "./codex.js";
import { recordVictory } from "./quests.js";
import { coopState, registerCoopHandlers, sendCoopMessage, sendCoopState, isCoopConnected } from "./coop.js";
import { createFightSnapshot, createPlayerSnapshot } from "./coop-snapshot.js";
import { renderGame } from "./render.js";
import {
  attachCombatGetters,
  createCombat,
  instantiateCreature,
  buildGuestAlly,
  isGuestControlled,
  syncGuestRunFromRemoteCombat
} from "./combat-units.js";
import { buildPartyUnits, prepareParty } from "./combat-party.js";
import { buildTurnQueue } from "./combat-queue.js";
import { advanceTurnQueue, resolveRound, resumeWithAutomaticTurn, useGuestItem } from "./combat-engine.js";
import { handleDuelMessage, startDuel } from "./combat-duel.js";

/** Combats à deux joueurs : proposition, accord de chacun, puis chasse au boss (l'hôte fait les calculs). */

const bossById = id => BOSSES.find(boss => boss.id === id);

/** Le boss et ses statistiques selon le nombre de joueurs engagés. */
export function buildBoss(bossId, players = 2) {
  const boss = instantiateCreature(bossById(bossId).boss, 0, players);
  boss.power += BOSS_SCALING.powerPerExtraPlayer * (players - 1);
  boss.defense += BOSS_SCALING.defensePerExtraPlayer * (players - 1);
  boss.prioritizesAllies = true;
  return boss;
}

const STAKES = {
  boss: id => ({
    title: `Affronter ${bossById(id).name} ?`,
    message: "Vos alliés sélectionnés vous accompagnent. Un personnage qui tombe pendant ce combat meurt, même si le boss est vaincu."
  }),
  duel: () => ({
    title: "Duel à mort ?",
    message: "Le perdant meurt. Le vainqueur prend son or, tout son sac et ses améliorations de forge."
  })
};

const isValidFight = (kind, id) => kind === "duel" || (kind === "boss" && Boolean(bossById(id)));
const partnerName = () => coopState.remoteSnapshot?.name || "Joueur 2";
const confirmFight = (kind, id, intro) => {
  const stakes = STAKES[kind](id);
  return confirmDialog({ ...stakes, message: `${intro} ${stakes.message}`.trim(), confirmLabel: "Combattre", cancelLabel: "Refuser", danger: true });
};

/** L'hôte propose un combat ; rien ne commence sans l'accord de l'invité. */
export async function requestDuoFight(kind, id = null) {
  if (combat || !isValidFight(kind, id)) return;
  if (coopState.role !== "host" || !isCoopConnected()) return warn("Connexion à un second joueur requise.");
  if (!await confirmFight(kind, id, "") || combat || !save.run) return;
  coopState.pending = { kind, id };
  sendCoopMessage({ type: "FIGHT_REQUEST", kind, id });
  renderGame();
}

async function answerRequest({ kind, id }) {
  if (coopState.role !== "guest" || !isValidFight(kind, id)) return;
  const free = () => !combat && Boolean(save.run);
  const accepted = free() && await confirmFight(kind, id, `${partnerName()} vous le propose.`) && free();
  if (!accepted) return sendCoopMessage({ type: "FIGHT_DECLINE" });
  const snapshot = kind === "boss" ? createFightSnapshot() : createPlayerSnapshot();
  coopState.pending = { kind, id, wages: snapshot.party?.wages || 0 };
  sendCoopMessage({ type: "FIGHT_ACCEPT", snapshot });
  renderGame();
}

function startPendingFight({ snapshot }) {
  const { pending } = coopState;
  if (coopState.role !== "host" || !pending || !snapshot) return;
  coopState.pending = null;
  const started = !combat && save.run && (pending.kind === "boss" ? startBossFight(pending.id, snapshot) : startDuel(snapshot));
  if (!started) sendCoopMessage({ type: "FIGHT_DECLINE" });
}

function cancelPendingFight() {
  if (!coopState.pending) return;
  coopState.pending = null;
  notify("Le combat à deux n'aura pas lieu.");
  renderGame();
}

/** Un allié amené par l'invité : identifiants distincts de ceux de l'hôte, qui peut avoir le même mercenaire. */
const guestAlly = (unit, guestName) => ({ ...unit, id: `guest:${unit.id}`, name: `${unit.name} (${guestName})`, owner: "guest", statuses: [] });

function startBossFight(bossId, snapshot) {
  const entry = bossById(bossId);
  const r = runState();
  const party = prepareParty(r);
  if (!party.canPay) {
    warn(`Or insuffisant pour payer la solde de vos mercenaires (${fmtGold(party.wages)} requis).`);
    return false;
  }
  spendGold(party.wages);
  r.mana = Math.max(0, r.mana - party.manaSpent);

  const [player, ...mine] = buildPartyUnits(r, party.mercenaries, party.elementals);
  const guest = buildGuestAlly(snapshot);
  const theirs = (snapshot.party?.units || []).map(unit => guestAlly(unit, guest.name));
  const allies = [player, guest, ...mine, ...theirs].map((unit, i) => ({ ...unit, uid: `ally-${i}` }));
  const boss = buildBoss(bossId, 2);

  const combatObj = createCombat({
    zone: { id: entry.id, name: entry.name, difficulty: entry.difficulty, reward: [entry.trophy] },
    coopEncounterId: entry.id,
    allies,
    enemies: [boss],
    stepDelayMs: 400,
    log: [`${entry.name} : ${player.name} et ${guest.name} engagent le combat.`]
  });
  buildTurnQueue(combatObj);
  setCombat(combatObj);
  sendCoopState(combatObj);
  advanceTurnQueue(false);
  return true;
}

/** Conclusion côté hôte : appelée par `finishCombat`, puis appliquée de la même façon chez l'invité. */
export function finishBossFight(c, win) {
  const info = {
    type: "BOSS_END",
    win,
    bossId: c.coopEncounterId,
    fallen: { host: c.allies[0].hp <= 0, guest: c.allies[1].hp <= 0 },
    elementXp: c.guestElementXp || {}
  };
  sendCoopState(c);
  sendCoopMessage(info);
  resolveBossFight(info, "host");
}

/** Un personnage tombé meurt ; chaque survivant d'une victoire reçoit le trophée, l'or et l'XP de classe. */
function resolveBossFight({ win, bossId, fallen, elementXp }, me) {
  const entry = bossById(bossId);
  if (!save.run || !entry) return;
  if (!win || fallen?.[me]) {
    setCombat(null);
    log(`Défaite contre ${entry.name}.`);
    return die(win ? `Tombé au combat contre ${entry.name}.` : `Défaite mortelle contre ${entry.name}.`);
  }
  const defeated = combat?.enemies || [];
  recordKills(defeated);
  recordVictory(defeated);
  save.run.statuses = [];
  grantRunItem(entry.trophy);
  save.run.gold += entry.gold;
  save.legacy.goldEarned = (save.legacy.goldEarned || 0) + entry.gold;
  if (me === "guest") {
    Object.entries(elementXp || {}).forEach(([element, xp]) => {
      if (ELEMENTS[element] && xp > 0) gainMastery("elementMastery", element, xp);
    });
  }
  const xp = gainClassXp(+(BASE_WIN_XP + entry.difficulty * BASE_DIFFICULTY_BONUS_XP).toFixed(2));
  const gains = [itemName(entry.trophy), fmtGold(entry.gold), ...(xp ? [`+${xp} XP de classe`] : [])];
  log(`${entry.name} est vaincu : ${gains.join(", ")}.`);
  setCombat(null);
  advanceYear();
  if (!save.run) return;
  notify(`${entry.name} est vaincu ! ${gains.join(" · ")}`, "success");
  persist();
  renderGame();
  sendCoopMessage({ type: "HELLO", snapshot: createPlayerSnapshot() });
}

/** L'invité affiche l'état calculé par l'hôte, uniquement pour un combat qu'il a accepté. */
function receiveState({ combat: remote }) {
  const { pending } = coopState;
  if (coopState.role !== "guest" || !remote || !save.run || !(combat?.isCoop || pending)) return;
  if (pending) {
    spendGold(pending.wages);
    coopState.pending = null;
  }
  syncGuestRunFromRemoteCombat(remote);
  if (combat?.isCoop && remote.enemies?.[combat.selectedTarget]?.hp > 0) remote.selectedTarget = combat.selectedTarget;
  attachCombatGetters(remote);
  setCombat(remote);
  persist();
  renderGame();
}

/** Messages de l'invité pendant une chasse : seulement pour les unités qu'il commande. */
const guestTurn = handler => msg => {
  if (coopState.role !== "host" || !combat?.isCoop || combat.isDuel || combat.finished) return;
  handler(msg);
};

registerCoopHandlers({
  FIGHT_REQUEST: answerRequest,
  FIGHT_ACCEPT: startPendingFight,
  FIGHT_DECLINE: cancelPendingFight,
  STATE: receiveState,
  BOSS_END(info) {
    if (coopState.role === "guest" && combat?.isCoop) resolveBossFight(info, "guest");
  },
  DUEL_ACTION: handleDuelMessage,
  DUEL_END: handleDuelMessage,
  SPOILS: handleDuelMessage,
  ACTION: guestTurn(msg => {
    const index = combat.waitingForAllyIndex;
    const attack = attackById(msg.attackId);
    if (!attack || !isGuestControlled(combat.allies[index])) return;
    if (combat.enemies[msg.targetIndex]?.hp > 0) combat.selectedTarget = msg.targetIndex;
    resolveRound(attack, index);
  }),
  ITEM: guestTurn(msg => useGuestItem(msg.itemId)),
  TOGGLE_AUTO: guestTurn(msg => {
    const index = combat.allies.findIndex(a => a.id === msg.allyId && isGuestControlled(a));
    const ally = combat.allies[index];
    if (!ally) return;
    ally.auto = Boolean(msg.auto);
    sendCoopState(combat);
    renderGame();
    if (ally.auto && !combat.isStepping && combat.waitingForAllyIndex === index) resumeWithAutomaticTurn(combat, index);
  }),
  onClose() {
    coopState.pending = null;
    if (!combat?.isCoop) return;
    setCombat(null);
    notify("Connexion perdue : le combat à deux est annulé.");
    persist();
    renderGame();
  },
  onStatusChange() {
    if (!combat) renderGame();
  }
});
