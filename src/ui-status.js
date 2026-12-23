import { CLASSES, JOBS, MASTERY_LEVELS, STATS } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { save, equippedBonuses } from "./state.js";
import { deadlyAge, lifeExpectancy, totals } from "./formulas.js";
import { canChangeClass } from "./activities.js";
import { level, masteryText } from "./progression.js";
import { gaugeMarkup, masteryPercent } from "./ui-shared.js";
import { readyQuestCount } from "./ui-quests.js";
import { uiState } from "./ui-state.js";

/** Menus de la barre du haut : `[panneau, libellé, touche]`. Les entrées `phone` sont déjà à l'écran sur ordinateur. */
export const MENUS = [
  ["bag", "Sac", "", "phone"],
  ["market", "Marché", "", "phone"],
  ["quests", "Quêtes", "", "phone"],
  ["group", "Groupe", "", "phone"],
  ["equipment", "Équipement", "I"],
  ["character", "Perso", "O"],
  ["journal", "Journal", "P"],
  ["codex", "Codex", ";"],
  ["duo", "Duo", "M"],
  ["legacy", "Lignée", "N"],
  ["help", "Aide", "?"],
  ["game", "Partie", ""]
];

function lifeGauge(r) {
  const life = lifeExpectancy();
  const percent = age => Math.max(0, Math.min(100, ((age - 16) / Math.max(1, life - 16)) * 100));
  const danger = r.age >= deadlyAge();
  const title = `À partir de ${Math.ceil(deadlyAge())} ans, chaque année peut être la dernière.`;
  return `<div class="gauge gauge-life${danger ? " is-danger" : ""}" title="${title}"><i style="width:${percent(r.age)}%"></i><b>${esc(r.name)}</b><span>${r.age} / ${fmtNumber(life)} ans</span></div>`;
}

function pathGauge(name, xp) {
  return `<div class="gauge gauge-path" title="${esc(name)} · ${masteryText({ xp })}"><i style="width:${masteryPercent(xp)}%"></i><b>${esc(name)}</b><span>${MASTERY_LEVELS[level(xp)]}</span></div>`;
}

/** Signale les évolutions ou classes que le personnage peut choisir dès maintenant. */
function evolutionBadge(r) {
  const choices = save.legacy.unlockedClasses.filter(id => id !== r.classId && canChangeClass(id)).length;
  return choices ? ` <span class="dot" title="${choices} classe(s) disponible(s)">${choices}</span>` : "";
}

function readyQuestBadge() {
  const ready = readyQuestCount();
  return ready ? ` <span class="dot" title="${ready} récompense(s) à toucher">${ready}</span>` : "";
}

const BADGES = { character: evolutionBadge, quests: readyQuestBadge };

export function statusBarMarkup(inCombat) {
  const r = save.run;
  const disease = r.diseases[0];
  const cure = disease
    ? `<button class="ill" type="button" data-cure title="Soin des maladies : 25 or, 1 an"${inCombat ? " disabled" : ""}>${esc(disease.name)} (${esc(disease.severity)})</button>`
    : "";
  const menus = MENUS.map(([id, label, key, phone]) => {
    const open = uiState.panel === id;
    return `<button type="button" class="menu${phone ? " phone-only" : ""}${open ? " active" : ""}" data-panel="${id}"${key ? ` data-key="${key.toLowerCase()}" title="Touche ${key}"` : ""} aria-expanded="${open}"${inCombat ? " disabled" : ""}>${label}${BADGES[id]?.(r) || ""}</button>`;
  }).join("");
  return `${lifeGauge(r)}
    ${gaugeMarkup("PV", r.hp, r.maxHp, "hp")}
    ${gaugeMarkup("Mana", r.mana, totals().maxMana, "mana")}
    <div class="purse price">${fmtGold(r.gold || 0)}</div>
    ${cure}
    ${pathGauge(CLASSES[r.classId].name, r.classXP)}
    ${pathGauge(JOBS[r.jobId].name, r.jobXP)}
    <nav class="menus" aria-label="Menus du jeu">${menus}</nav>`;
}

/** Derniers totaux affichés, pour signaler ce que la dernière action a rapporté. */
let shown = { life: null, values: {}, changes: {} };

function statChanges(r, total) {
  const values = Object.fromEntries(STATS.map(([id]) => [id, total[id]]));
  if (shown.life !== r) shown = { life: r, values, changes: {} };
  const changed = STATS.filter(([id]) => Math.abs(values[id] - shown.values[id]) > 0.001);
  if (changed.length) {
    shown = { life: r, values, changes: Object.fromEntries(changed.map(([id]) => [id, values[id] - shown.values[id]])) };
  }
  return shown.changes;
}

export function statsBarMarkup() {
  const total = totals();
  const equipment = equippedBonuses();
  const changes = statChanges(save.run, total);
  return STATS.map(([id, name]) => {
    const active = uiState.goal === id;
    const change = changes[id];
    const flash = change ? `<em class="${change > 0 ? "good" : "danger"}">${change > 0 ? "+" : ""}${fmtNumber(change)}</em>` : "";
    const gear = equipment[id] ? `, dont ${fmtNumber(equipment[id])} d'équipement` : "";
    return `<button type="button" class="stat-cell${active ? " active" : ""}" data-goal="${id}" aria-pressed="${active}" title="Surligner les actions utiles${gear}"><span>${name}</span>${flash}<b>${fmtNumber(total[id])}</b></button>`;
  }).join("");
}

const REPEATS = [[1, "×1"], [5, "×5"], [10, "×10"], [Infinity, "Max"]];

export function repeatBarMarkup() {
  return `<span>Répéter</span>${REPEATS.map(([value, label]) => {
    const active = uiState.repeat === value;
    return `<button type="button" class="${active ? "active" : ""}" data-repeat="${value}" aria-pressed="${active}">${label}</button>`;
  }).join("")}`;
}
