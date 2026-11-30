import { CLASSES, JOBS, ZONES, MASTERY_XP } from "./game-data.js";
import { fmtBonuses } from "./game-helpers.js?v=3";
import { save, activeActionTab, runState } from "./state.js";
import { masteryText, fmtPassiveValues, masteryDomain } from "./formulas.js";
import {
  availableStudies, availableTraining, availableWorkActivities, canChangeClass
} from "./activities.js";
import { renderActionCard, zoneCard } from "./ui-shared.js";

export const ACTION_SUBTABS = [
  ["study", "Études"],
  ["training", "Entraînement"],
  ["work", "Travailler"],
  ["rest", "Se reposer"]
];

export function studyMarkup() {
  const groups = Object.entries(
    availableStudies().reduce((out, study) => {
      const key = study.element ? "Études élémentaires" : "Études disponibles";
      (out[key] ||= []).push(study);
      return out;
    }, {})
  );
  return `<div class="panel"><h2>Études</h2><p class="muted">Les études accessibles dépendent de la classe et des connaissances du personnage.</p>${groups.map(([title, studies]) => `<section class="category"><h3>${title}</h3><div class="action-grid">${studies.map(study => renderActionCard(study, `study:${study.id}`, study.element ? `${masteryText(save.run.elementMastery[study.element])} · +${study.gains.knowledge} Savoir` : fmtBonuses(study.gains))).join("")}</div></section>`).join("")}</div>`;
}

export function trainingMarkup() {
  const activities = availableTraining();
  const weapons = activities.filter(activity => activity.weapon).map(activity =>
    renderActionCard(
      activity,
      `train:${activity.id}`,
      `${masteryText(save.run.weaponMastery[activity.weapon])} · ${fmtPassiveValues(masteryDomain(activity.weapon).passive)}`
    )
  ).join("");
  const physical = activities.find(activity => activity.id === "physical");
  const concentration = activities.find(activity => activity.id === "concentration");
  return `<div class="panel"><h2>Entraînement</h2><p class="muted">Chaque entraînement d'arme est réservé à sa branche de classe et nécessite de posséder l'arme correspondante. La progression de classe vient des statistiques associées ou des combats.</p><div class="action-grid">${physical ? renderActionCard(physical, "train:physical") : ""}${weapons}${concentration ? renderActionCard(concentration, "train:concentration", `Niveau ${save.run.techniqueMastery.concentration} · héritage : ${fmtPassiveValues(masteryDomain("concentration").passive)}`) : ""}</div></div>`;
}

export function explorationMarkup() {
  runState();
  return `<div class="panel"><h2>Exploration</h2><p class="muted">Explorez les zones pour découvrir des ressources. Les combats se lancent exclusivement depuis le menu Combat.</p><div class="zone-grid">${ZONES.map(zone => zoneCard(zone)).join("")}</div></div>`;
}

export function actionsMarkup() {
  const controls = `<div class="subtabs">${ACTION_SUBTABS.map(([id, name]) => `<button class="tab ${activeActionTab === id ? "active" : ""}" data-action-tab="${id}">${name}</button>`).join("")}<button class="tab" data-action-tab="exploration" style="position:absolute;width:1px;height:1px;opacity:0.001;pointer-events:auto;overflow:hidden;" tabindex="-1" aria-hidden="true">Exploration</button></div>`;
  let content = "";
  if (activeActionTab === "study") content = studyMarkup();
  else if (activeActionTab === "training") content = trainingMarkup();
  else if (activeActionTab === "work") {
    const activities = availableWorkActivities();
    content = `<div class="panel"><h2>Travailler</h2><p class="muted">Les revenus et les activités progressent avec la maîtrise du métier.</p><div class="action-grid">${activities.map(activity => renderActionCard(activity, activity.action, activity.extra)).join("")}</div></div>`;
  } else if (activeActionTab === "rest") {
    content = `<div class="panel"><h2>Se reposer</h2><p class="muted">Récupère les PV et le mana et peut guérir une maladie.</p><div class="action-grid">${renderActionCard({ name: "Repos réparateur", description: "Récupération avec une chance de guérison.", gains: {} }, "rest", "PV +18 · mana +12 · 1 an")}</div></div>`;
  } else {
    content = studyMarkup();
  }
  return `<div class="panel"><h2>Actions</h2><p class="muted">Chaque action principale fait avancer le personnage d'une année. Les sous-onglets regroupent toutes les activités.</p>${controls}</div>${content}`;
}

export function classJobMarkup() {
  const r = save.run;
  const cls = CLASSES[r.classId];
  const job = JOBS[r.jobId];
  const classChoices = save.legacy.unlockedClasses
    .filter(id => id !== r.classId && id !== "none" && canChangeClass(id))
    .map(id => `<button class="mini-button" data-select-class="${id}">${CLASSES[id].name}</button>`)
    .join("");
  const jobChoices = r.jobId === "none"
    ? save.legacy.unlockedJobs
        .filter(id => id !== "none")
        .map(id => `<button class="mini-button" data-select-job="${id}">${JOBS[id].name}</button>`)
        .join("")
    : "";
  const emptyJobMessage = r.jobId === "none"
    ? "Aucun autre métier disponible."
    : "Métier déjà choisi pour cette vie.";
  return `<div class="two-columns"><div class="panel"><h2>Classe et progression</h2><p><b>${cls.name}</b> · ${cls.description}</p><div class="summary-list"><div>Maîtrise actuelle : <b>${masteryText({ xp: r.classXP })}</b></div><div>Bonus actif : <b>${cls.stat ? fmtBonuses({ [cls.stat]: 1 }) : "aucun"}</b></div><div>Techniques propres : <b>${r.classId === "none" ? "aucune" : "progression spécifique à la classe"}</b></div></div><h3>Classes disponibles</h3><div class="tag-list">${classChoices || '<span class="empty">Aucune autre classe ou évolution disponible.</span>'}</div></div><div class="panel"><h2>Métier et maîtrise</h2><p><b>${job.name}</b> · ${job.description}</p><div class="summary-list"><div>Niveau actuel : <b>${masteryText({ xp: r.jobXP })}</b></div><div>XP : <b>${r.jobXP} / ${MASTERY_XP[6]}</b></div><div>Effet travail : <b>${job.work} or de base</b></div></div><h3>Métiers disponibles</h3><div class="tag-list">${jobChoices || `<span class="empty">${emptyJobMessage}</span>`}</div></div></div>`;
}