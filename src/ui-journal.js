import { esc } from "./format.js";
import { save } from "./state.js";
import { uiState } from "./ui-state.js";

/** Une entrée appartient à la première catégorie dont le motif correspond. */
const JOURNAL_KINDS = [
  ["quest", "Quêtes", /^quête/i],
  ["trade", "Commerce", /^achat|^vente|^le commerce|^contrat|^les contrats|^aucun nouveau mercenaire|^invocation liée/i],
  ["combat", "Combats", /combat|^défaite|^attaque de|^attaque avec|^solde des|^invocation des|coop/i],
  ["progress", "Progrès", /niveau|débloqué|connaissance acquise|choisie? pendant|évolution|hérit|naissance/i],
  ["health", "Santé", /maladie|aggrave|^repos|guérie|^soin|^méditation|^cure|vieillissement/i],
  ["gear", "Équipement", /^équipement|^retrait|^attaque équipée|^attaque retirée|^utilisation/i]
];
const FILTERS = [["all", "Tout"], ["activity", "Activités"], ...JOURNAL_KINDS.map(([id, label]) => [id, label])];
const MAX_ENTRIES = 500;

/** Le journal enregistre « 27 ans : texte ». */
function parseEntry(entry) {
  const [, age, text] = /^(\d+) ans : ([\s\S]*)$/.exec(entry) || [null, "", entry];
  return { age, text, kind: JOURNAL_KINDS.find(([, , pattern]) => pattern.test(text))?.[0] || "activity" };
}

const entryMarkup = ({ age, text, kind }) => `<li class="log-${kind}"><b title="${age} ans">${age}</b><span>${esc(text)}</span></li>`;

/** Journal condensé, toujours visible à côté du plateau. */
export function miniJournalMarkup() {
  return save.run.log.slice(0, 60).map(entry => entryMarkup(parseEntry(entry))).join("");
}

function selectedLog() {
  const past = save.legacy.characters[Number(uiState.journalLife)];
  return uiState.journalLife === "current" || !past ? save.run.log : past.log || [];
}

function lifeOptions() {
  const lives = save.legacy.characters
    .map((c, index) => [String(index), `${c.name}, ${c.age} ans`, Boolean(c.log?.length)])
    .filter(([, , readable]) => readable);
  return [["current", `${save.run.name}, vie en cours`], ...lives]
    .map(([value, label]) => `<option value="${value}"${uiState.journalLife === value ? " selected" : ""}>${esc(label)}</option>`)
    .join("");
}

/** Journal complet : toutes les vies, filtrables par catégorie et par mot. */
export function journalPanelMarkup() {
  const entries = selectedLog().map(parseEntry);
  const search = uiState.journalSearch.trim().toLowerCase();
  const found = entries.filter(entry =>
    (uiState.journalKind === "all" || entry.kind === uiState.journalKind) &&
    (!search || entry.text.toLowerCase().includes(search))
  );
  const count = kind => (kind === "all" ? entries.length : entries.filter(entry => entry.kind === kind).length);
  const filters = FILTERS.map(([id, label]) => {
    const active = uiState.journalKind === id;
    return `<button type="button" class="chip${active ? " active" : ""}" data-journal-kind="${id}" aria-pressed="${active}">${label} ${count(id)}</button>`;
  }).join("");
  const rest = found.length > MAX_ENTRIES
    ? `<p class="empty">${found.length - MAX_ENTRIES} entrées plus anciennes : précisez la recherche.</p>`
    : "";
  return `<div class="section">
      <select id="journal-life" data-journal-life aria-label="Vie à relire">${lifeOptions()}</select>
      <input id="journal-search" type="search" data-journal-search aria-label="Chercher dans le journal" placeholder="Chercher un mot" value="${esc(uiState.journalSearch)}">
      <div class="chips">${filters}</div>
    </div>
    ${found.length ? `<ul class="log">${found.slice(0, MAX_ENTRIES).map(entryMarkup).join("")}</ul>${rest}` : '<p class="empty">Aucune entrée ne correspond.</p>'}`;
}
