import { attackById, countPlayerRelics, item } from "./catalog.js";
import { runState } from "./state.js";
import { totals, inheritedBonuses, lifeExpectancy } from "./formulas.js";
import { attackAvailability, attackMasteryStats, archiveMasteryTotalLevel } from "./progression.js";
import { buildPartyUnits, prepareParty } from "./combat-party.js";

/** Portrait du personnage envoyé à l'autre joueur : tout ce qu'il faut pour le faire combattre à distance. */
export function createPlayerSnapshot() {
  const r = runState();
  if (!r) return null;
  const tot = totals();
  const inh = inheritedBonuses();
  const equipped = (r.equippedAttacks || []).filter(Boolean);
  const attackList = equipped.length ? equipped : ["punch"];
  const attackDetails = {};
  attackList.forEach(id => {
    const a = attackById(id);
    if (!a) return;
    const stats = attackMasteryStats(r, a);
    const cost = Math.max(0, Math.ceil(stats.mana * (1 - (inh.manaEfficiency || 0) / 100)));
    attackDetails[id] = {
      power: stats.power,
      accuracy: stats.accuracy,
      mana: cost,
      levelLabel: stats.levelLabel,
      available: attackAvailability(r, a, cost).available
    };
  });
  const equippedWeapons = Object.values(r.equipment || {})
    .map(id => item(id)?.weapon)
    .filter(Boolean);

  return {
    name: r.name || "Voyageur",
    hp: Math.max(1, Math.ceil(r.hp)),
    maxHp: r.maxHp,
    mana: Math.max(0, Math.ceil(r.mana)),
    maxMana: Math.ceil(tot.maxMana),
    classId: r.classId,
    age: r.age,
    lifeExpectancy: lifeExpectancy(),
    gold: r.gold || 0,
    relicsCount: countPlayerRelics(r),
    archiveMasteryLevel: archiveMasteryTotalLevel(r),
    totals: {
      strength: tot.strength,
      magicPower: tot.magicPower,
      defense: tot.defense,
      knowledge: tot.knowledge || 0,
      attackSpeed: tot.attackSpeed,
      evasion: tot.evasion,
      accuracy: tot.accuracy,
      crit: tot.crit,
      critDamage: tot.critDamage,
      luck: tot.luck,
      maxMana: tot.maxMana,
      slashRes: tot.slashRes || 0,
      pierceRes: tot.pierceRes || 0,
      bluntRes: tot.bluntRes || 0,
      fireRes: tot.fireRes || 0,
      iceRes: tot.iceRes || 0,
      windRes: tot.windRes || 0,
      earthRes: tot.earthRes || 0,
      darknessRes: tot.darknessRes || 0,
      poisonRes: tot.poisonRes || 0,
      magicResistance: tot.magicResistance || 0
    },
    inheritedDamage: inh.damage || 0,
    equippedAttacks: attackList,
    attackDetails,
    equippedWeapons,
    auto: Boolean(r.allyAutoModes?.guest)
  };
}

/**
 * Portrait au moment d'engager un boss : le personnage amène ses alliés sélectionnés. La solde et le mana
 * d'invocation sont annoncés ici et prélevés à l'ouverture du combat.
 */
export function createFightSnapshot() {
  const snapshot = createPlayerSnapshot();
  const r = runState();
  const party = prepareParty(r);
  const mercenaries = party.canPay ? party.mercenaries : [];
  snapshot.party = {
    units: buildPartyUnits(r, mercenaries, party.elementals).slice(1),
    wages: party.canPay ? party.wages : 0
  };
  snapshot.mana = Math.max(0, snapshot.mana - party.manaSpent);
  return snapshot;
}
