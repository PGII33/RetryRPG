import { BASE_WIN_XP, BASE_DIFFICULTY_BONUS_XP } from "./game-data.js";
import { attackById, item } from "./catalog.js";
import { fmtGold } from "./format.js";
import { notify } from "./feedback.js";
import { save, combat, setCombat, persist, qty, grantRunItem } from "./state.js";
import { applyConsumable } from "./consumables.js";
import { gainClassXp, log } from "./gains.js";
import { advanceYear, die } from "./lifecycle.js";
import { coopState, sendCoopMessage, sendCoopState } from "./coop.js";
import { createPlayerSnapshot } from "./coop-snapshot.js";
import { renderGame } from "./render.js";
import { applyEnemyStatuses, applyPlayerStatuses, hasPlayerStatus, processEnemyTurnStatuses, tickEnemyStatuses, PLAYER_STATUS_EFFECTS } from "./combat-statuses.js";
import { buildGuestAlly, createCombat } from "./combat-units.js";
import { allyHitChance, calculateAllyDamage, computeAttackStatsForAlly } from "./combat-damage.js";
import { nameAction, recordTurn } from "./combat-recap.js";

/**
 * Duel à mort entre les deux joueurs. Les deux personnages sont construits de la même façon à partir de leur
 * portrait ; l'hôte fait tous les calculs, et chacun envoie ses actions.
 */

/** Au-delà, personne ne meurt : deux soigneurs ne doivent pas rester bloqués. */
const DUEL_TURN_LIMIT = 50;
/** Âge de la lignée ajouté au vainqueur comme une victoire de zone de cette difficulté. */
const DUEL_DIFFICULTY = 8;
const MAX_LOOT_QUANTITY = 999;

/** Vrai entre la victoire et la réception du butin : on n'accepte aucun cadeau en dehors. */
let awaitingSpoils = false;

export const duelUnits = c => [c.allies[0], c.enemies[0]];
export const duelSide = () => (coopState.role === "guest" ? "guest" : "host");
export const duelUnit = (c, side) => duelUnits(c)[side === "host" ? 0 : 1];

function duelist(snapshot, side) {
  const t = snapshot.totals || {};
  return {
    ...buildGuestAlly(snapshot),
    id: side === "host" ? "player" : "player-2",
    uid: `duel-${side}`,
    side,
    res: {
      slash: t.slashRes, pierce: t.pierceRes, blunt: t.bluntRes, fire: t.fireRes, ice: t.iceRes,
      wind: t.windRes, earth: t.earthRes, darkness: t.darknessRes, magic: Math.min(75, t.magicResistance || 0)
    }
  };
}

export function startDuel(guestSnapshot) {
  if (combat || !save.run) return false;
  const host = duelist(createPlayerSnapshot(), "host");
  const guest = duelist(guestSnapshot, "guest");
  const c = createCombat({
    zone: { id: "duel", name: "Duel à mort", difficulty: DUEL_DIFFICULTY, reward: [] },
    coopEncounterId: "duel",
    allies: [host],
    enemies: [guest],
    log: [`Duel à mort : ${host.name} contre ${guest.name}.`]
  });
  c.isDuel = true;
  c.order = host.speed >= guest.speed ? ["host", "guest"] : ["guest", "host"];
  c.step = 0;
  setCombat(c);
  beginTurn(c);
  return true;
}

function broadcast(c) {
  sendCoopState(c);
  persist();
  renderGame();
}

/** Altérations de début de tour : elles peuvent tuer ou faire perdre le tour. */
function beginTurn(c) {
  c.turnSide = c.order[c.step % 2];
  const unit = duelUnit(c, c.turnSide);
  const { diedFromStatus, stunned } = processEnemyTurnStatuses(unit);
  if (diedFromStatus) return endDuel(c, c.turnSide === "host" ? "guest" : "host");
  if (stunned) {
    c.log.unshift(`${unit.name} est étourdi et ne peut pas agir ce tour.`);
    return nextTurn(c);
  }
  broadcast(c);
}

function nextTurn(c) {
  c.step++;
  if (c.step % 2 === 0) {
    duelUnits(c).forEach(tickEnemyStatuses);
    c.turn++;
    if (c.turn > DUEL_TURN_LIMIT) return endDuel(c, null);
  }
  beginTurn(c);
}

function strike(attacker, defender, attack, context) {
  const evasion = defender.snapshot?.totals?.evasion || 6;
  const dodge = Math.max(0.02, Math.min(0.65, (evasion - attacker.speed * 0.5) / 100));
  if (Math.random() * 100 > allyHitChance(attacker, defender, context) || Math.random() < dodge) {
    return ` ${defender.name} esquive.`;
  }
  const hit = calculateAllyDamage(attacker, defender, attack, context, null);
  const guard = hasPlayerStatus(defender, "guard") ? PLAYER_STATUS_EFFECTS.guard.damageMultiplier : 1;
  const damage = Math.max(1, Math.round((hit.totalDamage - (defender.defense || 0) * 0.18) * guard));
  const dealt = Math.min(defender.hp, damage);
  defender.hp -= dealt;
  let line = ` ${defender.name} subit ${dealt} dégâts${hit.critical ? " critiques" : ""}.`;
  const inflicted = [...(attack.status || []), ...(attack.randomStatus ? [attack.randomStatus[Math.floor(Math.random() * attack.randomStatus.length)]] : [])];
  const messages = defender.hp > 0 ? applyEnemyStatuses(defender, inflicted, attack.statusChance ?? 1) : [];
  if (messages.length) line += ` ${messages.join(", ")}.`;
  if (attack.lifesteal) attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dealt * attack.lifesteal));
  return line;
}

/** Les coûts en or ou en années ne s'appliquent pas en duel : le perdant n'en aura plus l'usage. */
function playAttack(c, attacker, defender, attack) {
  const context = computeAttackStatsForAlly(attacker, attack);
  if (!context.check.available) return false;
  nameAction(c, attack.name, attack.type !== "heal" && attack.type !== "buff");
  attacker.mana = Math.max(0, attacker.mana - context.cost);
  if (attack.hpCost) attacker.hp = Math.max(1, attacker.hp - Math.max(1, Math.round(attacker.maxHp * attack.hpCost)));
  let line = `Tour ${c.turn} : ${attacker.name} · ${attack.name}.`;
  if (attack.type === "heal") {
    const heal = Math.round(16 + (attacker.snapshot?.totals?.magicPower || 0) * 0.4);
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
    line += ` Soin de ${heal} PV.`;
  } else if (attack.type === "buff") {
    applyPlayerStatuses(attacker, ["guard"]);
    line += " Protection active.";
  } else {
    for (let i = 0; i < (attack.hits || 1) && defender.hp > 0; i++) line += strike(attacker, defender, attack, context);
  }
  c.log.unshift(line);
  return true;
}

/** Joue l'action d'un camp, si c'est bien son tour. */
function act(side, play) {
  const c = combat;
  if (!c?.isDuel || c.finished || c.turnSide !== side) return;
  const attacker = duelUnit(c, side);
  const defender = duelUnit(c, side === "host" ? "guest" : "host");
  c.actingId = attacker.uid;
  if (recordTurn(c, attacker, () => play(c, attacker, defender)) === false) return;
  if (defender.hp <= 0) return endDuel(c, side);
  nextTurn(c);
}

const performAttack = (side, id) => {
  const attack = attackById(id);
  if (attack && duelUnit(combat, side).attacks.includes(id)) act(side, (c, me, foe) => playAttack(c, me, foe, attack));
};

const performItem = (side, id) => {
  const entry = item(id);
  if (entry?.kind !== "consumable") return;
  act(side, (c, me) => {
    nameAction(c, entry.name, false);
    me.hp = Math.min(me.maxHp, me.hp + (entry.effect?.hp || 0));
    me.mana = Math.min(me.maxMana, me.mana + (entry.effect?.mana || 0));
    c.log.unshift(`Tour ${c.turn} : ${me.name} utilise ${entry.name}.`);
  });
};

export function duelAttack(id) {
  if (!combat?.isDuel || combat.turnSide !== duelSide()) return;
  if (duelSide() === "guest") return sendCoopMessage({ type: "DUEL_ACTION", attackId: id });
  performAttack("host", id);
}

export function duelUseItem(id) {
  if (!combat?.isDuel || combat.turnSide !== duelSide() || item(id)?.kind !== "consumable" || !qty(id)) return;
  applyConsumable(id);
  persist();
  if (duelSide() === "guest") return sendCoopMessage({ type: "DUEL_ACTION", itemId: id });
  performItem("host", id);
}

function endDuel(c, winner) {
  c.finished = true;
  sendCoopState(c);
  sendCoopMessage({ type: "DUEL_END", winner });
  resolveDuel(winner, "host");
}

/** Or et sac que le perdant laisse au vainqueur. */
function collectSpoils() {
  const { gold, inventory } = save.run;
  return { gold, inventory: { ...inventory } };
}

function resolveDuel(winner, me) {
  const c = combat;
  if (!c?.isDuel || !save.run) return;
  const mine = duelUnit(c, me);
  const foe = duelUnit(c, me === "host" ? "guest" : "host");
  setCombat(null);
  if (winner && winner !== me) {
    sendCoopMessage({ type: "SPOILS", spoils: collectSpoils() });
    log(`Vaincu en duel par ${foe.name}.`);
    return die(`Vaincu en duel par ${foe.name}.`);
  }
  save.run.hp = Math.max(1, Math.min(save.run.maxHp, mine.hp));
  save.run.mana = mine.mana;
  if (winner) {
    awaitingSpoils = true;
    const xp = gainClassXp(+(BASE_WIN_XP + DUEL_DIFFICULTY * BASE_DIFFICULTY_BONUS_XP).toFixed(2));
    log(`Duel remporté contre ${foe.name}${xp ? ` : +${xp} XP de classe` : ""}.`);
    notify(`Duel remporté contre ${foe.name} !`, "success");
  } else {
    log(`Duel contre ${foe.name} sans vainqueur.`);
    notify("Le duel s'achève sans vainqueur.");
  }
  advanceYear();
  if (!save.run) return;
  persist();
  renderGame();
}

const isCount = (value, max) => Number.isInteger(value) && value > 0 && value <= max;

/** Le butin vient d'un autre navigateur : seuls les objets du catalogue et des quantités plausibles passent. */
function receiveSpoils(spoils) {
  if (!awaitingSpoils || !save.run || !spoils) return;
  awaitingSpoils = false;
  const gold = Number.isFinite(spoils.gold) && spoils.gold > 0 ? spoils.gold : 0;
  save.run.gold += gold;
  const loot = Object.entries(spoils.inventory || {}).filter(([id, n]) => item(id) && isCount(n, MAX_LOOT_QUANTITY));
  loot.forEach(([id, n]) => grantRunItem(id, n, { countAsFound: false }));
  log(`Butin du duel : ${fmtGold(gold)} et ${loot.reduce((sum, [, n]) => sum + n, 0)} objet(s).`);
  notify(`Butin récupéré : ${fmtGold(gold)} et le sac adverse.`, "success");
  persist();
  renderGame();
}

export function handleDuelMessage(msg) {
  if (msg.type === "SPOILS") return receiveSpoils(msg.spoils);
  if (!combat?.isDuel) return;
  if (msg.type === "DUEL_ACTION" && coopState.role === "host") {
    return msg.itemId ? performItem("guest", msg.itemId) : performAttack("guest", msg.attackId);
  }
  if (msg.type === "DUEL_END" && coopState.role === "guest") resolveDuel(msg.winner, "guest");
}
