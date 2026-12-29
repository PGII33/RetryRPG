import { ELEMENTS, BASE_TRAIN_XP } from "./game-data.js";
import { zoneById } from "./catalog.js";
import { fmtGold } from "./format.js";
import { notify, warn } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, persist, runState, grantRunItem } from "./state.js";
import { totals } from "./formulas.js";
import { EXPLORE_GAINS, FREE_REST, REST_OPTIONS, STUDIES, ambushChance, availableTraining, elementalStudyGain, isZoneLocked } from "./activities.js";
import { gainMastery, log } from "./gains.js";
import { discoverZone, spendGold } from "./economy.js";
import { advanceYear, completeAction } from "./lifecycle.js";
import { recordExploration } from "./quests.js";
import { performWork } from "./work.js";
import { startCombat } from "./combat-start.js";
import { renderGame } from "./render.js";

export * from "./gains.js";
export * from "./economy.js";
export * from "./character.js";
export * from "./lifecycle.js";
export * from "./quests.js";

function study(r, type) {
  const activity = STUDIES.find(entry => entry.id === type);
  if (!activity?.available(r)) return warn("Cette étude n'est pas encore accessible.");
  const cost = activity.cost || 0;
  if ((r.gold || 0) < cost) return warn(`Vous n'avez pas assez d'or (${fmtGold(cost)} nécessaires).`);
  spendGold(cost);

  const masteryGain = ELEMENTS[activity.element]
    ? gainMastery("elementMastery", activity.element, elementalStudyGain(r.classId, activity.element))
    : 0;
  r.studyActions++;
  const costTag = cost > 0 ? ` (-${fmtGold(cost, "or")})` : "";
  return completeAction(
    `Étude accomplie${costTag}${masteryGain ? ` : +${masteryGain} XP de compétence.` : "."}`,
    activity.gains
  );
}

function train(r, type) {
  const activity = availableTraining().find(entry => entry.id === type);
  if (!activity) return warn("Cet entraînement n'est pas accessible.");
  let masteryGain = 0;
  if (activity.weapon) masteryGain = gainMastery("weaponMastery", activity.weapon, BASE_TRAIN_XP);
  else if (type === "concentration") masteryGain = gainMastery("techniqueMastery", "concentration", BASE_TRAIN_XP);
  const { concentration, ...statGains } = activity.gains;
  return completeAction(`Entraînement accompli${masteryGain ? ` : +${masteryGain} XP de compétence.` : "."}`, statGains);
}

function restFree(r) {
  // Un repos réussi protège toute l'année, même un personnage encore en bonne santé.
  const restSucceeds = Math.random() < FREE_REST.cureChance;
  advanceYear({ diseaseRisk: !restSucceeds });
  if (!save.run) return;
  r.hp = Math.min(r.maxHp, r.hp + FREE_REST.hp);
  r.mana = Math.min(totals().maxMana, r.mana + FREE_REST.mana);
  if (restSucceeds && r.diseases.length) {
    const healed = r.diseases.shift();
    log(`Repos efficace : ${healed.name} est guérie.`);
    notify(`Vous êtes guéri de : ${healed.name} !`, "success");
  } else {
    log("Repos : récupération partielle.");
  }
  persist();
  renderGame();
}

function restPaid(r, optionId) {
  const option = REST_OPTIONS.find(entry => entry.id === optionId);
  if (!option) return warn("Option de repos inconnue.");
  if (option.cureDisease && !r.diseases.length) return warn("Vous ne souffrez d'aucune maladie à soigner.");
  if ((r.gold || 0) < option.cost) return warn(`Vous n'avez pas assez d'or (${fmtGold(option.cost)} nécessaires).`);

  spendGold(option.cost);
  advanceYear({ diseaseRisk: !option.cureDisease });
  if (!save.run) return;

  const price = `(-${fmtGold(option.cost, "or")})`;
  if (option.cureDisease) {
    const cured = r.diseases.shift() || { name: "Maladie" };
    log(`${option.name} : ${cured.name} guérie à coup sûr ${price}.`);
  } else {
    const gains = [];
    if (option.hp) {
      r.hp = Math.min(r.maxHp, r.hp + option.hp);
      gains.push(`+${option.hp} PV`);
    }
    if (option.mana) {
      r.mana = Math.min(totals().maxMana, r.mana + option.mana);
      gains.push(`+${option.mana} mana`);
    }
    log(`${option.name} : ${gains.join(", ")} ${price}.`);
  }
  persist();
  renderGame();
}

const ACTION_HANDLERS = {
  study,
  train,
  rest: (r, option) => (option ? restPaid(r, option) : restFree(r)),
  work: (r, _argument, id, max) => performWork(r, id, max)
};

/** Exécute une action identifiée par `<famille>` ou `<famille>:<argument>`, autant que possible avec `max`. */
export function doAction(id, { max = false } = {}) {
  if (combat) return warn("Impossible d'effectuer une action pendant un combat.");
  const [family] = id.split(":", 1);
  return ACTION_HANDLERS[family]?.(save.run, id.slice(family.length + 1), id, max);
}

export function exploreZone(zoneId) {
  if (combat) return warn("Impossible d'explorer pendant un combat.");
  const zone = zoneById(zoneId);
  if (!zone) return;
  const r = runState();
  if (isZoneLocked(zone, r)) return warn("Cette zone n'est pas encore accessible.");
  if (Math.random() < ambushChance(zone)) {
    log(`Embuscade dans ${zone.name} : l'exploration échoue et l'ennemi prend l'initiative.`);
    notify(`Embuscade dans ${zone.name} !`);
    startCombat(zone.id, { ambush: true });
    return;
  }
  if (!r.discoveredZones.includes(zone.id) && r.classId === "relicHunter" && Math.random() < 0.25) {
    grantRunItem("old-gem");
  }
  discoverZone(zone, r);
  r.explorations++;
  recordExploration(zone.id);
  const reward = Math.random() < 0.7 ? zone.reward[Math.floor(Math.random() * zone.reward.length)] : null;
  if (reward) grantRunItem(reward);
  completeAction(
    reward ? `Exploration de ${zone.name} : ${itemName(reward)} trouvé.` : `Exploration de ${zone.name} : aucune ressource trouvée.`,
    EXPLORE_GAINS
  );
}
