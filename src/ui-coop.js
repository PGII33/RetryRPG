import { COOP_ENCOUNTERS } from "./game-data.js";
import { esc, fmtNumber } from "./format.js";
import { itemName } from "./game-helpers.js";
import { coopState, isCoopConnected } from "./coop.js";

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
    const encountersMarkup =
      cs.role === "host"
        ? `<div class="zone-grid">${COOP_ENCOUNTERS.map(enc => {
            const rewards = enc.reward.map(id => itemName(id) || id).join(", ");
            return `<article class="zone-card">
              <header><strong>${esc(enc.name)}</strong><span class="tag">2v2 · Diff. ${enc.difficulty}</span></header>
              <p>${esc(enc.description)}<br><small class="muted">Récompenses : ${esc(rewards)}</small></p>
              <button class="primary-button" data-coop-combat="${enc.id}">Combattre 2v2</button>
            </article>`;
          }).join("")}</div>`
        : `<p class="notice">Connecté en tant qu'Invité avec <b>${esc(partner.name)}</b>. En attente du lancement du combat par l'Hôte.</p>`;

    controls = `<div class="coop-connected">
      <div class="inline-actions">
        <span class="tag">Partenaire : ${esc(partner.name)} (PV ${fmtNumber(partner.hp)}/${fmtNumber(partner.maxHp)} · Mana ${fmtNumber(partner.mana)}/${fmtNumber(partner.maxMana)})</span>
        <button class="danger-button" data-coop-disconnect>Déconnecter</button>
      </div>
      ${encountersMarkup}
    </div>`;
  }

  return `<div class="section coop-panel">
    <p><b>Coop 2v2 (Sans serveur)</b> · <span class="muted" role="status">${esc(statusLabels[cs.status] || cs.status)}</span></p>
    <p class="muted">Chacun gagne un objet et de l'XP de classe. Une défaite est mortelle pour les deux personnages. Vous pouvez continuer à jouer pendant la connexion.</p>
    <div class="coop-body">${controls}</div>
  </div>`;
}
