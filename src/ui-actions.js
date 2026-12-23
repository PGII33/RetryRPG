import { CLASSES, ELEMENTS, JOBS, MASTERY_XP, WEAPONS } from "./game-data.js";
import { fmtBonuses, fmtGold, fmtNumber } from "./format.js";
import { save } from "./state.js";
import { fmtPassiveValues } from "./formulas.js";
import { masteryDomain, masteryText } from "./progression.js";
import { FREE_REST, REST_OPTIONS, availableStudies, availableTraining, canChangeClass } from "./activities.js";
import { availableWorkActivities } from "./work-activities.js";

/** Noms courts des tuiles ; la famille affichée au-dessus donne le contexte. */
const SHORT_NAMES = {
  "study:general": "Générales",
  "study:mana": "Mana",
  "train:physical": "Physique",
  "train:concentration": "Concentration",
  "rest:cure": "Guérison",
  "rest:hp": "Soins",
  "rest:mana": "Méditation",
  "rest:both": "Cure complète",
  "work:merchant:items": "Négocier",
  "work:merchant:restock": "Réapprovisionner",
  "work:blacksmith:gather": "Prospecter",
  "work:blacksmith:upgrade:none": "Forger",
  "work:alchemist:gather": "Cueillir",
  "work:alchemist:cure:ingredients": "Remède",
  "work:alchemist:potion:hp": "Élixir de soin",
  "work:alchemist:potion:mana": "Élixir de mana",
  "work:scholar:read": "Archives",
  "work:scholar:mana-heart": "Cœur de mana",
  "work:scholar:arcane-resonance": "Résonance",
  "work:scholar:time-mastery": "Maîtrise du temps"
};

const FORGE_PREFIX = "Améliorer : ";

function studyEntries() {
  const gold = save.run.gold || 0;
  return availableStudies().map(study => {
    const mastery = study.element && save.run.elementMastery[study.element];
    const canAfford = gold >= (study.cost || 0);
    const info = mastery ? `${masteryText(mastery)} · ${fmtBonuses(study.gains)}` : fmtBonuses(study.gains);
    return {
      ...study,
      action: `study:${study.id}`,
      short: study.element ? ELEMENTS[study.element] : undefined,
      price: study.cost ? fmtGold(study.cost) : "",
      xp: mastery?.xp,
      extra: canAfford ? info : `${info} · Or insuffisant`,
      disabled: !canAfford
    };
  });
}

function trainingEntries() {
  return availableTraining().map(activity => {
    const mastery = activity.weapon
      ? save.run.weaponMastery[activity.weapon]
      : save.run.techniqueMastery[activity.id];
    const { concentration, ...gains } = activity.gains;
    return {
      ...activity,
      gains,
      action: `train:${activity.id}`,
      short: activity.weapon ? WEAPONS[activity.weapon] : undefined,
      xp: mastery?.xp,
      extra: mastery
        ? `${masteryText(mastery)} · ${fmtBonuses(gains)} · par rang : ${fmtPassiveValues(masteryDomain(activity.weapon || activity.id).passive)}`
        : fmtBonuses(gains)
    };
  });
}

function workEntries() {
  return availableWorkActivities().map(activity => ({
    ...activity,
    short: activity.name.startsWith(FORGE_PREFIX) ? activity.name.slice(FORGE_PREFIX.length) : undefined
  }));
}

function restEntries() {
  const free = {
    action: "rest",
    name: "Repos réparateur",
    short: "Repos",
    description: "Récupération gratuite ; une guérison réussie écarte aussi toute nouvelle maladie dans l'année.",
    price: "",
    extra: `PV +${FREE_REST.hp} · mana +${FREE_REST.mana} · ${Math.round(FREE_REST.cureChance * 100)} % guérison`
  };
  return [free, ...REST_OPTIONS.map(option => {
    const canAfford = (save.run.gold || 0) >= option.cost;
    const healthy = option.cureDisease && !save.run.diseases.length;
    const effects = [];
    if (option.cureDisease) effects.push(healthy ? "Aucune maladie active" : "Guérison garantie");
    if (option.hp) effects.push(`PV +${option.hp}`);
    if (option.mana) effects.push(`mana +${option.mana}`);
    if (!healthy && !canAfford) effects.push("Or insuffisant");
    return {
      ...option,
      action: `rest:${option.id}`,
      price: fmtGold(option.cost),
      extra: effects.join(" · "),
      disabled: healthy || !canAfford
    };
  })];
}

const FAMILY_ENTRIES = { study: studyEntries, train: trainingEntries, work: workEntries, rest: restEntries };

/** Toutes les actions d'une famille, dans un ordre stable d'une année à l'autre. */
export function familyEntries(id) {
  return FAMILY_ENTRIES[id]().map(entry => ({ ...entry, short: entry.short || SHORT_NAMES[entry.action] || entry.name }));
}

function choiceCard(entry, attribute, id) {
  return `<article class="item-card"><header><strong>${entry.name}</strong><button class="mini-button" type="button" ${attribute}="${id}" aria-label="Choisir ${entry.name}">Choisir</button></header><p>${entry.description}</p></article>`;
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

  return `<div class="section">
      <h3>Classe : ${cls.name}</h3>
      <p class="muted">${cls.description}</p>
      <div class="summary-list">
        <div>Maîtrise : <b>${masteryText({ xp: r.classXP })}</b> · Bonus actif : <b>${cls.stat ? fmtBonuses({ [cls.stat]: 1 }) : "aucun"}</b></div>
      </div>
      <h4>Classes disponibles</h4>${classChoices || '<p class="empty">Aucune autre classe ou évolution disponible.</p>'}
    </div>
    <div class="section">
      <h3>Métier : ${job.name}</h3>
      <p class="muted">${job.description}</p>
      <div class="summary-list">
        <div>Niveau : <b>${masteryText({ xp: r.jobXP })}</b> · XP : <b>${fmtNumber(r.jobXP)} / ${fmtNumber(MASTERY_XP.at(-1))}</b></div>
        <div>Effet travail : <b>${fmtGold(job.work, "or")} de base</b></div>
      </div>
      <h4>Métiers disponibles</h4>${jobChoices || `<p class="empty">${emptyJobMessage}</p>`}
    </div>`;
}
