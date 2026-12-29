import { BOSSES, CREATURES } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { itemName } from "./game-helpers.js";
import { coopState, isCoopConnected } from "./coop.js";
import { buildBoss } from "./combat-coop.js";

/** Ce que l'hôte peut proposer : les boss, à deux contre un, et le duel. */
function fightsMarkup() {
  const bosses = BOSSES.map(entry => {
    const boss = buildBoss(entry.id, 2);
    return `<article class="zone-card">
      <header><strong>${esc(entry.name)}</strong><span class="tag">2J · Diff. ${entry.difficulty}</span></header>
      <p>${esc(entry.description)}<br><small class="muted">${esc(CREATURES[entry.boss].name)} : ${fmtNumber(boss.maxHp)} PV · Récompense par survivant : ${esc(itemName(entry.trophy))}, ${fmtGold(entry.gold)}</small></p>
      <button class="primary-button" data-coop-combat="${entry.id}">Chasser le boss</button>
    </article>`;
  });
  return `<div class="zone-grid">${bosses.join("")}<article class="zone-card">
      <header><strong>Duel à mort</strong><span class="tag">1V1</span></header>
      <p>Les deux personnages s'affrontent.<br><small class="muted">Le perdant meurt. Le vainqueur prend son or et son sac.</small></p>
      <button class="danger-button" data-coop-duel>Défier en duel</button>
    </article></div>`;
}

export function coopPanelMarkup() {
  const cs = coopState;
  const connected = isCoopConnected();
  const statusLabels = {
    idle: "Hors ligne",
    creating: "Création du salon...",
    "waiting-answer": "En attente du code réponse de Joueur 2",
    joining: "Connexion au salon...",
    "waiting-connect": "Code réponse prêt — envoyez-le à l'Hôte",
    connected: `Connecté avec ${cs.remoteSnapshot?.name || "Joueur 2"}`,
    error: cs.error || "Erreur de connexion"
  };

  let controls = "";
  if (cs.role === null || cs.status === "error") {
    controls = `<div class="coop-columns">
      <div>
        <h4>J'invite (Joueur 1)</h4>
        <button class="primary-button" data-coop-create>Créer un salon</button>
      </div>
      <div>
        <h4>J'ai reçu un code (Joueur 2)</h4>
        <div class="inline-actions">
          <input id="coop-offer-input" data-keep-value="coop-offer" type="text" aria-label="Code d'offre" placeholder="Coller le code d'offre ici">
          <button class="secondary-button" data-coop-join>Rejoindre</button>
        </div>
      </div>
    </div>`;
  } else if (cs.role === "host" && !connected) {
    controls = `<div class="coop-flow">
      <label>1. Code d'offre à envoyer à Joueur 2
        <div class="inline-actions">
          <input id="coop-local-code" type="text" readonly value="${esc(cs.localCode)}">
          <button class="mini-button" data-coop-copy>Copier</button>
        </div>
      </label>
      <label>2. Coller le code réponse de Joueur 2
        <div class="inline-actions">
          <input id="coop-answer-input" data-keep-value="coop-answer" type="text" placeholder="Coller le code réponse">
          <button class="primary-button" data-coop-accept>Connecter</button>
          <button class="danger-button" data-coop-disconnect>Annuler</button>
        </div>
      </label>
    </div>`;
  } else if (cs.role === "guest" && !connected) {
    controls = `<div class="coop-flow">
      <label>Envoyez ce code réponse à l'Hôte
        <div class="inline-actions">
          <input id="coop-local-code" type="text" readonly value="${esc(cs.localCode)}">
          <button class="mini-button" data-coop-copy>Copier</button>
          <button class="danger-button" data-coop-disconnect>Annuler</button>
        </div>
      </label>
    </div>`;
  } else if (connected) {
    const partner = cs.remoteSnapshot;
    const encountersMarkup = cs.pending
      ? `<p class="notice" role="status">${cs.role === "host" ? `En attente de l'accord de <b>${esc(partner.name)}</b>…` : "Combat accepté, ouverture en cours…"}</p>`
      : cs.role === "host"
        ? fightsMarkup()
        : `<p class="notice">Connecté en tant qu'Invité avec <b>${esc(partner.name)}</b>. En attente d'une proposition de l'Hôte.</p>`;

    controls = `<div class="coop-connected">
      <div class="inline-actions">
        <span class="tag">Partenaire : ${esc(partner.name)} (PV ${fmtNumber(partner.hp)}/${fmtNumber(partner.maxHp)} · Mana ${fmtNumber(partner.mana)}/${fmtNumber(partner.maxMana)})</span>
        <button class="danger-button" data-coop-disconnect>Déconnecter</button>
      </div>
      ${encountersMarkup}
    </div>`;
  }

  return `<div class="section coop-panel">
    <p><b>Jeu à deux (sans serveur)</b> · <span class="muted" role="status">${esc(statusLabels[cs.status] || cs.status)}</span></p>
    <p class="muted">Chasse au boss ou duel : chacun doit accepter, et un personnage qui tombe meurt. Vous pouvez continuer à jouer pendant la connexion.</p>
    <div class="coop-body">${controls}</div>
  </div>`;
}
