import { CLASSES, JOBS, MASTERY_XP } from "./game-data.js";
import { fmtBonuses, fmtGold, fmtNumber } from "./format.js";
import { save, activeActionTab } from "./state.js";
import { fmtPassiveValues } from "./formulas.js";
import { masteryDomain, masteryText } from "./progression.js";
import { FREE_REST, REST_OPTIONS, availableStudies, availableTraining, canChangeClass } from "./activities.js";
import { availableWorkActivities } from "./work-activities.js";
import { renderActionCard } from "./ui-shared.js";

export const ACTION_SUBTABS = [
  ["study", "Études"],
  ["training", "Entraînement"],
  ["work", "Travailler"],
  ["rest", "Se reposer"]
];

export function studyMarkup() {
  const gold = save.run.gold || 0;
  const groups = Object.entries(
    availableStudies().reduce((out, study) => {
      const key = study.element ? "Études élémentaires" : "Études disponibles";
      (out[key] ||= []).push(study);
      return out;
    }, {})
  );

  return `<div class="panel">
    <h2>Études</h2>
    <p class="muted">Les études accessibles dépendent de la classe et des connaissances du personnage. Les études magiques sont payantes.</p>
    ${groups.map(([title, studies]) => `<section class="category">
      <h3>${title}</h3>
      <div class="action-grid">
        ${studies.map(study => {
          const cost = study.cost || 0;
          const canAfford = gold >= cost;
          const baseInfo = study.element
            ? `${masteryText(save.run.elementMastery[study.element])} · ${fmtBonuses(study.gains)}`
            : fmtBonuses(study.gains);
          const subtitle = cost > 0
            ? (canAfford ? baseInfo : `${baseInfo} · Or insuffisant`)
            : `Gratuit · ${baseInfo}`;
          return renderActionCard(
            { ...study, price: cost > 0 ? fmtGold(cost, "or") : "", disabled: !canAfford },
            `study:${study.id}`,
            subtitle
          );
        }).join("")}
      </div>
    </section>`).join("")}
  </div>`;
}

export function trainingMarkup() {
  const activities = availableTraining();
  const weapons = activities.filter(activity => activity.weapon).map(activity => renderActionCard(
    activity,
    `train:${activity.id}`,
    `${masteryText(save.run.weaponMastery[activity.weapon])} · ${fmtPassiveValues(masteryDomain(activity.weapon).passive)}`
  )).join("");
  const physical = activities.find(activity => activity.id === "physical");
  const concentration = activities.find(activity => activity.id === "concentration");
  return `<div class="panel"><h2>Entraînement</h2><p class="muted">Chaque entraînement d'arme nécessite de posséder une arme correspondante et de remplir les prérequis pour l'équiper. La progression de classe vient des statistiques associées ou des combats.</p><div class="action-grid">${physical ? renderActionCard(physical, "train:physical") : ""}${weapons}${concentration ? renderActionCard(concentration, "train:concentration", `Niveau ${masteryText(save.run.techniqueMastery.concentration)} · héritage : ${fmtPassiveValues(masteryDomain("concentration").passive)}`) : ""}</div></div>`;
}

function workMarkup() {
  const cards = availableWorkActivities()
    .map(activity => renderActionCard(activity, activity.action, activity.extra))
    .join("");
  return `<div class="panel"><h2>Travailler</h2><p class="muted">Les revenus et les activités progressent avec la maîtrise du métier.</p><div class="action-grid">${cards}</div></div>`;
}

function restOptionCard(option) {
  const canAfford = (save.run.gold || 0) >= option.cost;
  const missingDisease = option.cureDisease && !save.run.diseases?.length;
  const effects = [];
  if (option.cureDisease) effects.push("Guérison garantie");
  if (option.hp) effects.push(`PV +${option.hp}`);
  if (option.mana) effects.push(`mana +${option.mana}`);
  if (missingDisease) effects.push("Aucune maladie active");
  else if (!canAfford) effects.push("Or insuffisant");
  return renderActionCard(
    { ...option, price: fmtGold(option.cost, "or"), disabled: missingDisease || !canAfford },
    `rest:${option.id}`,
    effects.join(" · ")
  );
}

function restMarkup() {
  const freeRest = renderActionCard(
    { name: "Repos réparateur", description: "Récupération gratuite avec une chance de guérison.", price: "Gratuit" },
    "rest",
    `PV +${FREE_REST.hp} · mana +${FREE_REST.mana} · ${Math.round(FREE_REST.cureChance * 100)} % guérison · 1 an`
  );
  return `<div class="panel"><h2>Se reposer</h2><p class="muted">Choisissez entre un repos simple gratuit et des soins spécialisés payants.</p><div class="action-grid">${freeRest}${REST_OPTIONS.map(restOptionCard).join("")}</div></div>`;
}

const ACTION_VIEWS = { study: studyMarkup, training: trainingMarkup, work: workMarkup, rest: restMarkup };

export function actionsMarkup() {
  const controls = ACTION_SUBTABS.map(([id, name]) => {
    const active = activeActionTab === id;
    return `<button class="tab ${active ? "active" : ""}" type="button" data-action-tab="${id}"${active ? ' aria-current="true"' : ""}>${name}</button>`;
  }).join("");
  return `<div class="subtabs" role="group" aria-label="Types d'actions">${controls}</div>${(ACTION_VIEWS[activeActionTab] || studyMarkup)()}`;
}

function choiceCard(entry, attribute, id) {
  return `<article class="item-card"><header><strong>${entry.name}</strong></header><p>${entry.description}</p><button class="mini-button" type="button" ${attribute}="${id}" aria-label="Choisir ${entry.name}">Choisir</button></article>`;
}

export function classJobMarkup() {
  const r = save.run;
  const cls = CLASSES[r.classId];
  const job = JOBS[r.jobId];
  const classChoices = save.legacy.unlockedClasses
    .filter(id => id !== r.classId && id !== "none" && canChangeClass(id))
    .map(id => choiceCard(CLASSES[id], "data-select-class", id))
    .join("");
  const jobChoices = r.jobId === "none"
    ? save.legacy.unlockedJobs.filter(id => id !== "none").map(id => choiceCard(JOBS[id], "data-select-job", id)).join("")
    : "";
  const emptyJobMessage = r.jobId === "none"
    ? "Aucun autre métier disponible."
    : "Métier déjà choisi pour cette vie.";

  return `<div class="two-columns">
    <div class="panel">
      <p class="eyebrow">Classe</p>
      <h2>${cls.name}</h2>
      <p>${cls.description}</p>
      <div class="summary-list">
        <div>Maîtrise actuelle : <b>${masteryText({ xp: r.classXP })}</b></div>
        <div>Bonus actif : <b>${cls.stat ? fmtBonuses({ [cls.stat]: 1 }) : "aucun"}</b></div>
      </div>
      <section class="category"><h3>Classes disponibles</h3><div class="item-grid">${classChoices || '<p class="empty">Aucune autre classe ou évolution disponible.</p>'}</div></section>
    </div>
    <div class="panel">
      <p class="eyebrow">Métier</p>
      <h2>${job.name}</h2>
      <p>${job.description}</p>
      <div class="summary-list">
        <div>Niveau actuel : <b>${masteryText({ xp: r.jobXP })}</b></div>
        <div>XP : <b>${fmtNumber(r.jobXP)} / ${fmtNumber(MASTERY_XP.at(-1))}</b></div>
        <div>Effet travail : <b>${fmtGold(job.work, "or")} de base</b></div>
      </div>
      <section class="category"><h3>Métiers disponibles</h3><div class="item-grid">${jobChoices || `<p class="empty">${emptyJobMessage}</p>`}</div></section>
    </div>
  </div>`;
}
