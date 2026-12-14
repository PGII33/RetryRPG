import { CLASSES, JOBS, STATS, WEAPONS, ELEMENTS, MASTERY_DOMAINS, MASTERY_LEVELS, MASTERY_XP } from "./game-data.js";
import { esc, fmtNumber } from "./game-helpers.js";
import { save } from "./state.js";
import { fmtPassiveValues } from "./formulas.js";
import { inheritedStartingLevel } from "./progression.js";

const DEFAULT_LEGACY_UI_STATE = {
  type: "all",       // all | technique | affinity | weapon | job | class
  rank: "all",       // all | 1..7 (index dans MASTERY_LEVELS)
  invertRank: false, // true = "Tout sauf le rang sélectionné"
  sortBy: "rank",    // rank | type | name
  sortDir: "desc"    // desc | asc
};

export const legacyUiState = { ...DEFAULT_LEGACY_UI_STATE };

export function resetLegacyUiState() {
  Object.assign(legacyUiState, DEFAULT_LEGACY_UI_STATE);
}

export function heritageDomainCategory(id) {
  if (id === "concentration" || id === "manaExpansion" || id === "poisonResistance") return "technique";
  if (ELEMENTS[id]) return "affinity";
  if (WEAPONS[id]) return "weapon";
  if (JOBS[id]) return "job";
  if (CLASSES[id]) return "class";
  return "other";
}

function acquiredHeritageEntries() {
  return Object.entries(MASTERY_DOMAINS)
    .filter(([id]) => id !== "class")
    .map(([id, domain]) => {
      const inherited = save.legacy.heritageDomains[id];
      return { id, domain, inherited, rank: inherited?.lastLevel || 0, category: heritageDomainCategory(id) };
    })
    .filter(item => item.rank > 0);
}

function filterAndSortHeritage(entries) {
  const targetRank = legacyUiState.rank === "all" ? null : Number(legacyUiState.rank);
  const dir = legacyUiState.sortDir === "asc" ? 1 : -1;

  return entries
    .filter(item => legacyUiState.type === "all" || item.category === legacyUiState.type)
    .filter(item => {
      if (targetRank === null) return true;
      return legacyUiState.invertRank ? item.rank !== targetRank : item.rank === targetRank;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (legacyUiState.sortBy === "rank") {
        cmp = a.rank - b.rank || a.domain.label.localeCompare(b.domain.label, "fr");
      } else if (legacyUiState.sortBy === "type") {
        cmp = a.domain.source.localeCompare(b.domain.source, "fr") || b.rank - a.rank;
      } else {
        cmp = a.domain.label.localeCompare(b.domain.label, "fr");
      }
      return cmp * dir;
    });
}

export function masteryRows(precomputedEntries = null) {
  const entries = precomputedEntries || filterAndSortHeritage(acquiredHeritageEntries());

  if (!entries.length) {
    return '<p class="empty">Aucun héritage acquis ne correspond à ces filtres.</p>';
  }

  return entries
    .map(({ id, domain, inherited, rank }) => {
      const effect = fmtPassiveValues(inherited.permanent || {});
      const hasGrowthBonus = Boolean(
        CLASSES[id] || JOBS[id] || WEAPONS[id] || ELEMENTS[id] || id === "concentration" || id === "manaExpansion" || id === "poisonResistance"
      );
      const growth = hasGrowthBonus
        ? `<br>Bonus de croissance : +${fmtNumber(rank * 0.5)} XP par gain associé.`
        : "";
      const isWeaponOrAffinity = Boolean(WEAPONS[id] || ELEMENTS[id]);
      const startRank = isWeaponOrAffinity ? inheritedStartingLevel(rank) : 0;
      const startInfo = startRank > 0
        ? `<br>Niveau de départ : <b>${MASTERY_LEVELS[startRank]}</b> (${MASTERY_XP[startRank]} XP).`
        : "";
      return `<article class="mastery-card">
        <header><strong>${esc(domain.label)}</strong><span class="tag">${esc(domain.source)}</span></header>
        <p>Meilleur rang atteint : <b>${MASTERY_LEVELS[rank]}</b> · par ${esc(inherited.lastCharacter || "Personnage historique")}</p>
        <small class="muted">Effets : ${effect}${growth}${startInfo}</small>
      </article>`;
    })
    .join("");
}

export function characterHistoryMarkup() {
  const characters = save.legacy.characters || [];
  if (!characters.length) return '<p class="empty">Les personnages terminés apparaîtront ici.</p>';
  return `<table><thead><tr><th>Personnage</th><th>Statistiques principales</th><th>Classe / métier</th><th>Fin</th></tr></thead><tbody>${characters
    .map(
      c => `<tr><td>${esc(c.name)}</td><td>${STATS.map(([id, name]) => {
        const eqBonus = c.equippedBonuses?.[id] || 0;
        const totalStat = c.totalStats?.[id] ?? ((c.stats?.[id] || 0) + eqBonus);
        return `${name} ${fmtNumber(totalStat)} (${fmtNumber(eqBonus)})`;
      }).join("<br>")}</td><td>Classe : ${CLASSES[c.classId]?.name || "Sans classe"} (${c.classLevel})<br>Métier : ${
        JOBS[c.jobId]?.name || "Sans métier"
      } (${c.jobLevel})</td><td>${c.age} ans${c.causeCategory ? `<br><span class="muted">${esc(c.causeCategory)}</span>` : ""}</td></tr>`
    )
    .join("")}</tbody></table>`;
}

export function legacyMarkup() {
  const allAcquired = acquiredHeritageEntries();
  const filtered = filterAndSortHeritage(allAcquired);
  const rankOptions = MASTERY_LEVELS
    .map((label, idx) =>
      idx > 0 ? `<option value="${idx}" ${String(legacyUiState.rank) === String(idx) ? "selected" : ""}>${esc(label)}</option>` : ""
    )
    .join("");

  return `
    <div class="panel">
      <h2>Héritage évolutif <span class="muted">(${filtered.length} / ${allAcquired.length})</span></h2>
      <p class="muted">Chaque domaine conserve le meilleur rang atteint au cours des vies précédentes. Les effets affichés correspondent à ce meilleur rang.</p>

      <div class="legacy-controls" style="display:flex; flex-wrap:wrap; gap:0.6rem; align-items:center; margin:0.75rem 0 1rem;">
        <label>Type :
          <select data-legacy-filter="type">
            <option value="all" ${legacyUiState.type === "all" ? "selected" : ""}>Tous les types</option>
            <option value="technique" ${legacyUiState.type === "technique" ? "selected" : ""}>Techniques</option>
            <option value="affinity" ${legacyUiState.type === "affinity" ? "selected" : ""}>Affinités</option>
            <option value="weapon" ${legacyUiState.type === "weapon" ? "selected" : ""}>Armes</option>
            <option value="job" ${legacyUiState.type === "job" ? "selected" : ""}>Métiers</option>
            <option value="class" ${legacyUiState.type === "class" ? "selected" : ""}>Classes</option>
          </select>
        </label>

        <label>Maîtrise :
          <select data-legacy-filter="rank">
            <option value="all" ${legacyUiState.rank === "all" ? "selected" : ""}>Tous les rangs</option>
            ${rankOptions}
          </select>
        </label>

        <label style="display:inline-flex; align-items:center; gap:0.3rem;">
          <input type="checkbox" data-legacy-filter="invertRank" ${legacyUiState.invertRank ? "checked" : ""} ${legacyUiState.rank === "all" ? "disabled" : ""}>
          <span>Tout sauf ce rang</span>
        </label>

        <label>Trier par :
          <select data-legacy-filter="sortBy">
            <option value="rank" ${legacyUiState.sortBy === "rank" ? "selected" : ""}>Niveau de maîtrise</option>
            <option value="type" ${legacyUiState.sortBy === "type" ? "selected" : ""}>Type d'héritage</option>
            <option value="name" ${legacyUiState.sortBy === "name" ? "selected" : ""}>Nom (A-Z)</option>
          </select>
        </label>

        <button type="button" class="mini-button" data-legacy-toggle-dir title="Inverser l'ordre de tri">
          ${legacyUiState.sortDir === "desc" ? "↓ Décroissant" : "↑ Croissant"}
        </button>

        <button type="button" class="mini-button" data-legacy-reset>Réinitialiser</button>
      </div>

      <div class="item-grid">${masteryRows(filtered)}</div>
    </div>
    <div class="panel">
      <h2>Historique</h2>
      <p class="muted">${save.legacy.deaths} mort(s), ${save.legacy.abandoned} vie(s) abandonnée(s), record : ${save.legacy.bestAge} ans.</p>
      ${characterHistoryMarkup()}
    </div>
  `;
}