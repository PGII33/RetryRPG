import { CLASSES, JOBS } from "./game-data.js";
import { attackById, companionById } from "./catalog.js";
import { warn } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, persist, qty, runState } from "./state.js";
import { ensureClassAttack, grantStartingEquipment, startingEquipmentForClass } from "./progression.js";
import { canChangeClass } from "./activities.js";
import { log } from "./gains.js";
import { renderGame } from "./render.js";

export function toggleElemental(id) {
  if (combat) return warn("Impossible de modifier vos invocations pendant un combat.");
  const r = runState();
  if (!r || !(r.unlockedElementals || []).includes(id)) return;
  r.selectedElementals ||= [];
  if (r.selectedElementals.includes(id)) {
    r.selectedElementals = r.selectedElementals.filter(eid => eid !== id);
  } else {
    r.selectedElementals.push(id);
  }
  persist();
  renderGame();
}

export function setAttack(id) {
  if (!save.run.learned.includes(id) || save.run.equippedAttacks.includes(id)) return;
  const slot = save.run.equippedAttacks.findIndex(value => !value);
  if (slot < 0) return warn("Tous les emplacements sont occupés.");
  equipAttackToSlot(id, slot);
}

export function equipAttackToSlot(id, slot) {
  if (!save.run.learned.includes(id) || slot < 0 || slot >= save.run.equippedAttacks.length) return;
  const previous = save.run.equippedAttacks.findIndex(value => value === id);
  if (previous >= 0) save.run.equippedAttacks[previous] = null;
  save.run.equippedAttacks[slot] = id;
  log(`Attaque équipée : ${attackById(id)?.name} dans l'emplacement ${slot + 1}.`);
  persist();
  renderGame();
}

export function removeAttackFromSlot(slot) {
  if (slot < 0 || slot >= save.run.equippedAttacks.length) return;
  const id = save.run.equippedAttacks[slot];
  if (!id) return;
  save.run.equippedAttacks[slot] = null;
  log(`Attaque retirée : ${attackById(id)?.name}.`);
  persist();
  renderGame();
}

export function chooseClass(id, fromItem = false) {
  const target = CLASSES[id];
  const isEvolution = Boolean(target?.hidden && save.run.classId !== "none");
  if (!target || save.run.classId === id || (!fromItem && !canChangeClass(id))) return;
  save.run.classId = id;
  save.run.classXP = 0;
  save.run.classXPById[id] ||= 0;
  save.run.classHistory ||= [];
  if (id !== "none" && !save.run.classHistory.includes(id)) {
    save.run.classHistory.push(id);
  }
  ensureClassAttack(save.run);
  log(`${isEvolution ? "Évolution" : "Classe"} choisie pendant la run : ${target.name}.`);

  if (isEvolution) {
    const starterId = startingEquipmentForClass(id);
    const alreadyHasIt = starterId && (qty(starterId) > 0 || Object.values(save.run.equipment || {}).includes(starterId));
    if (starterId && !alreadyHasIt) {
      const starterItem = grantStartingEquipment(save.run);
      if (starterItem) {
        log(`Équipement d'évolution obtenu : ${itemName(starterItem.id)}.`);
      }
    }
  }

  persist();
  renderGame();
}

export function chooseJob(id) {
  if (save.run.jobId !== "none" || !save.legacy.unlockedJobs.includes(id)) return;
  save.run.jobId = id;
  save.run.jobXP = 0;
  log(`Métier choisi pendant la run : ${JOBS[id].name}.`);
  persist();
  renderGame();
}

export function toggleCompanion(companionId) {
  if (combat) return;
  const r = runState();
  const comp = companionById(companionId);
  if (!r || !comp) return;
  if (!(r.unlockedCompanions || []).includes(companionId)) {
    return warn("Vous devez d'abord engager ce mercenaire dans le Commerce.");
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
