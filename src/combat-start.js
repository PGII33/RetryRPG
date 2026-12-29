import { fmtGold, fmtNumber } from "./format.js";
import { warn } from "./feedback.js";
import { combat, setCombat, runState } from "./state.js";
import { log } from "./gains.js";
import { discoverZone, spendGold } from "./economy.js";
import { zoneById } from "./catalog.js";
import { createCombat, enemiesForZone } from "./combat-units.js";
import { buildPartyUnits, prepareParty } from "./combat-party.js";
import { buildTurnQueue } from "./combat-queue.js";
import { advanceTurnQueue, stepDelayFor } from "./combat-engine.js";

/** Lance un combat de zone. Une embuscade ne se refuse pas et donne l'initiative à l'adversaire. */
export function startCombat(zoneId, { ambush = false } = {}) {
  if (combat) return;
  const zone = zoneById(zoneId);
  if (!zone) return;
  const r = runState();

  const party = prepareParty(r);
  if (!party.canPay && !ambush) {
    return warn(`Or insuffisant pour payer la solde de vos mercenaires (${fmtGold(party.wages)} requis, ${fmtGold(r.gold || 0)} disponibles).`);
  }
  const mercenaries = party.canPay ? party.mercenaries : [];
  const wages = party.canPay ? party.wages : 0;

  discoverZone(zone, r);
  spendGold(wages);
  r.mana = Math.max(0, (r.mana || 0) - party.manaSpent);

  const enemies = enemiesForZone(zone);
  const allies = buildPartyUnits(r, mercenaries, party.elementals);

  const foes = enemies.map(e => e.name).join(", ");
  const combatLog = [ambush ? `Embuscade dans ${zone.name} ! ${foes} attaquent les premiers.` : `Entrée dans ${zone.name}. Rencontre contre ${foes}.`];
  if (!party.canPay) combatLog.unshift("Solde impayée : vos mercenaires restent à l'écart.");
  if (wages > 0) {
    combatLog.unshift(`Solde des mercenaires versée : -${fmtGold(wages)}.`);
    log(`Solde des mercenaires versée pour ${zone.name} : -${fmtGold(wages)}.`);
  }
  if (party.manaSpent > 0) {
    combatLog.unshift(`Invocation des élémentaires : -${fmtNumber(party.manaSpent)} mana.`);
    log(`Invocation des élémentaires pour ${zone.name} : -${fmtNumber(party.manaSpent)} mana.`);
  }
  if (party.missing.length) {
    combatLog.unshift(`Mana insuffisant : ${party.missing.join(", ")} n'a/n'ont pas pu être invoqué(s).`);
  }

  const c = createCombat({ zone, allies, enemies, log: combatLog, stepDelayMs: stepDelayFor(allies) });
  c.ambush = ambush;
  buildTurnQueue(c);
  setCombat(c);
  advanceTurnQueue(false);
}
