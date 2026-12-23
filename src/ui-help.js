import { JOBS, STATS } from "./game-data.js";
import { fmtNumber } from "./format.js";
import { save } from "./state.js";
import { deadlyAge, lifeExpectancy, totals } from "./formulas.js";
import { EXPLORE_GAINS, STUDIES, TRAINING } from "./activities.js";
import { JOB_STAT_GAIN } from "./jobs.js";
import { uiState } from "./ui-state.js";

/** Ce qu'apporte chaque point ; ces textes suivent les calculs de `totals()` dans `formulas.js`. */
const STAT_EFFECTS = {
  strength: "+0.7 dégât physique, +2 % de dégâts critiques, un peu de résistance contondante",
  magic: "+4 mana max, +2 puissance magique, +1 résistance magique",
  agility: "+2 précision, +1 esquive, +1 vitesse d'attaque",
  constitution: "+2 défense, -0.6 % de risque de maladie, +1 PV régénéré tous les 5 points. Aucun PV max",
  knowledge: "+2 mana max, +1 puissance magique, +0.5 résistance magique",
  luck: "+0.4 % de coup critique, +2 % de réussite aux paris, de meilleures récoltes"
};

const DERIVED = [
  ["maxMana", "Mana maximal", "25 + 4 × Magie + 2 × Savoir"],
  ["magicPower", "Puissance magique", "2 × Magie + Savoir"],
  ["defense", "Défense physique", "2 × Constitution"],
  ["magicResistance", "Résistance magique", "Magie + moitié du Savoir"],
  ["accuracy", "Précision", "80 + 2 × Agilité"],
  ["evasion", "Esquive", "3 + Agilité"],
  ["attackSpeed", "Vitesse", "10 + Agilité. Fixe l'ordre des tours"],
  ["crit", "Coup critique (%)", "3 + 0.4 × Chance"],
  ["critDamage", "Dégâts critiques (%)", "150 + 2 × Force"]
];

/** Sources annuelles d'une statistique, de la plus rapide à la plus lente. */
function sourcesOf(statId) {
  const weapon = TRAINING.find(entry => entry.weapon);
  const activities = [...STUDIES.filter(s => !s.element), ...TRAINING.filter(t => !t.weapon)]
    .map(entry => [entry.name, entry.gains[statId]]);
  const element = STUDIES.find(entry => entry.element);
  const jobs = Object.values(JOBS).filter(job => job.stat === statId).map(job => job.name);
  return [
    ...activities,
    ["Études élémentaires", element.gains[statId]],
    ["Entraînement à une arme", weapon.gains[statId]],
    ["Explorer une zone", EXPLORE_GAINS[statId]],
    [`Travail (${jobs.join(", ")})`, jobs.length ? JOB_STAT_GAIN : 0]
  ].filter(([, gain]) => gain).sort((a, b) => b[1] - a[1]);
}

function statHelp([id, name], total) {
  const active = uiState.goal === id;
  const sources = sourcesOf(id).slice(0, 4).map(([label, gain]) => `${label} +${fmtNumber(gain)}`).join(", ");
  return `<button type="button" class="help-stat${active ? " active" : ""}" data-goal="${id}" aria-pressed="${active}" title="Surligner les actions utiles">
    <span class="row-ends"><b class="price">${name}</b><b>${fmtNumber(total[id])}</b></span>
    <span><i>1 point</i>${STAT_EFFECTS[id]}</span>
    <span><i>Monter</i>${sources}</span>
  </button>`;
}

export function helpPanelMarkup() {
  const total = totals();
  const derived = DERIVED.map(([id, name, formula]) =>
    `<div class="row-help"><span>${name}</span><b>${fmtNumber(total[id])}</b><span class="muted">${formula}</span></div>`
  ).join("");
  const basics = [
    ["Le temps", "Une action coûte 1 an, un combat entier aussi. Les actions « 0 an » sont instantanées."],
    ["La fin de vie", `Votre espérance de vie est de ${fmtNumber(lifeExpectancy())} ans. Dès ${Math.ceil(deadlyAge())} ans, chaque année peut être la dernière.`],
    ["Répéter", "×5, ×10 et Max enchaînent une action. Tout s'arrête avant l'âge mortel et dès qu'une maladie apparaît ou s'aggrave."],
    ["L'héritage", "Vos meilleurs rangs passent aux vies suivantes et allongent l'espérance de vie."],
    ["Clavier", "La lettre d'une tuile la joue. Un chiffre combat, Maj + chiffre explore. Espace refait la dernière action, Échap ferme un panneau."]
  ].map(([title, text]) => `<p><b>${title}.</b> <span class="muted">${text}</span></p>`).join("");
  return `${STATS.map(stat => statHelp(stat, total)).join("")}
    <div class="section"><h3>Valeurs calculées</h3>${derived}<p class="muted">L'équipement, les maîtrises et l'héritage s'y ajoutent. PV max : ${fmtNumber(save.run.maxHp)}, augmentés par le Cœur de mana en héritage.</p></div>
    <div class="section"><h3>Bases</h3>${basics}</div>`;
}
