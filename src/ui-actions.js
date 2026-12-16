import { CLASSES, JOBS, ZONES, MASTERY_XP } from "./game-data.js";
import { fmtBonuses, fmtGold, fmtNumber } from "./game-helpers.js";
import { save, activeActionTab } from "./state.js";
import { masteryText, fmtPassiveValues, masteryDomain } from "./formulas.js";
import { availableStudies, availableTraining, availableWorkActivities, canChangeClass, REST_OPTIONS } from "./activities.js";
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
    <p class="muted">Or en poche : <b>${fmtGold(gold)}</b> · Les études accessibles dépendent de la classe et des connaissances du personnage. Les études magiques sont payantes.</p>
    ${groups.map(([title, studies]) => `<section class="category">
      <h3>${title}</h3>
      <div class="action-grid">
        ${studies.map(study => {
          const cost = study.cost || 0;
          const canAfford = gold >= cost;
          const baseInfo = study.element
            ? `${masteryText(save.run.elementMastery[study.element])} · +${study.gains.knowledge} Savoir`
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

export function actionsMarkup() {
  const controls = `<div class="subtabs">${ACTION_SUBTABS.map(([id, name]) => `<button class="tab ${activeActionTab === id ? "active" : ""}" data-action-tab="${id}">${name}</button>`).join("")}</div>`;
  let content = "";
  if (activeActionTab === "study") content = studyMarkup();
  else if (activeActionTab === "training") content = trainingMarkup();
  else if (activeActionTab === "work") {
    const activities = availableWorkActivities();
    content = `<div class="panel"><h2>Travailler</h2><p class="muted">Or en poche : <b>${fmtGold(save.run.gold || 0)}</b> · Les revenus et les activités progressent avec la maîtrise du métier.</p><div class="action-grid">${activities.map(activity => renderActionCard(activity, activity.action, activity.extra)).join("")}</div></div>`;
  } else if (activeActionTab === "rest") {
    const gold = save.run.gold || 0;
    const hasDisease = Boolean(save.run.diseases?.length);

    const freeRestCard = renderActionCard(
      {
        name: "Repos réparateur",
        description: "Récupération gratuite avec une chance de guérison.",
        price: "Gratuit",
        gains: {}
      },
      "rest",
      "PV +18 · mana +12 · 45 % guérison · 1 an"
    );

    const paidRestCards = REST_OPTIONS.map(opt => {
      const canAfford = gold >= opt.cost;
      const missingDisease = opt.cureDisease && !hasDisease;
      const disabled = missingDisease || !canAfford;

      const effectParts = [];
      if (opt.cureDisease) effectParts.push("Guérison garantie");
      if (opt.hp) effectParts.push(`PV +${opt.hp}`);
      if (opt.mana) effectParts.push(`mana +${opt.mana}`);

      if (missingDisease) effectParts.push("Aucune maladie active");
      else if (!canAfford) effectParts.push("Or insuffisant");

      return renderActionCard(
        {
          name: opt.name,
          description: opt.description,
          price: fmtGold(opt.cost, "or"),
          disabled
        },
        `rest:${opt.id}`,
        effectParts.join(" · ")
      );
    }).join("");

    content = `<div class="panel"><h2>Se reposer</h2><p class="muted">Or en poche : <b>${fmtGold(gold)}</b> · Choisissez entre un repos simple gratuit ou des soins spécialisés payants.</p><div class="action-grid">${freeRestCard}${paidRestCards}</div></div>`;
  }
  else {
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
  return `<div class="two-columns"><div class="panel"><h2>Classe et progression</h2><p><b>${cls.name}</b> · ${cls.description}</p><div class="summary-list"><div>Maîtrise actuelle : <b>${masteryText({ xp: r.classXP })}</b></div><div>Bonus actif : <b>${cls.stat ? fmtBonuses({ [cls.stat]: 1 }) : "aucun"}</b></div><div>Techniques propres : <b>${r.classId === "none" ? "aucune" : "progression spécifique à la classe"}</b></div></div><h3>Classes disponibles</h3><div class="tag-list">${classChoices || '<span class="empty">Aucune autre classe ou évolution disponible.</span>'}</div></div><div class="panel"><h2>Métier et maîtrise</h2><p><b>${job.name}</b> · ${job.description}</p><div class="summary-list"><div>Niveau actuel : <b>${masteryText({ xp: r.jobXP })}</b></div><div>XP : <b>${fmtNumber(r.jobXP)} / ${fmtNumber(MASTERY_XP[6])}</b></div><div>Effet travail : <b>${fmtGold(job.work, "or")} de base</b></div></div><h3>Métiers disponibles</h3><div class="tag-list">${jobChoices || `<span class="empty">${emptyJobMessage}</span>`}</div></div></div>`;
}