import { STATS, STAT_LABELS, WEAPONS, ELEMENTS, ZONES, ATTACKS, COMPANIONS, ELEMENTALS, COOP_ENCOUNTERS, RES_KEYS, MASTERY_DOMAINS, STATUS } from "./game-data.js";
import { esc, fmtGold, fmtNumber, statName, itemName } from "./game-helpers.js";
import { save, combat, equippedBonuses } from "./state.js";
import { totals, masteryText, level, fmtPassiveValues, lifeExpectancy } from "./formulas.js";
import { attackAvailability, classProgressionHistory, hasEquippedWeapon, attackMasteryStats, effectiveAttackPower, elementalStats, allyCostMultiplier, scaledAllyCost } from "./progression.js";
import { coopState, isCoopConnected } from "./coop.js";
import { zoneCard, effectiveAttackCost, formatAttackCost, attackTagsMarkup, formatAttackDetails } from "./ui-shared.js";

function companionSelectorMarkup() {
  const r = save.run;
  const unlocked = r.unlockedCompanions || [];
  const unlockedElems = r.unlockedElementals || [];
  const hiredCompanions = COMPANIONS.filter(c => unlocked.includes(c.id));
  const boundElementals = ELEMENTALS.filter(e => unlockedElems.includes(e.id));
  const selected = (r.selectedCompanions || []).filter(id => unlocked.includes(id));
  const selectedElems = (r.selectedElementals || []).filter(id => unlockedElems.includes(id));
  const totalSelected = selected.length + selectedElems.length;
  const hasStrategistDiscount = allyCostMultiplier(r) < 1;
  const discountTag = hasStrategistDiscount ? ' <span class="tag">Stratège -25 %</span>' : "";
  const totalUpkeep = selected.reduce((sum, id) => {
    const comp = COMPANIONS.find(c => c.id === id);
    return sum + scaledAllyCost(comp?.combatCost || 0, r);
  }, 0);
  const totalManaUpkeep = selectedElems.reduce((sum, id) => {
    const elem = ELEMENTALS.find(e => e.id === id);
    return sum + (elem ? elementalStats(elem, r).combatManaCost : 0);
  }, 0);

  if (!hiredCompanions.length && !boundElementals.length) {
    return `<div class="panel">
      <h2>Alliés et invocations (0)</h2>
      <p class="muted">Aucun mercenaire engagé ni élémentaire lié pour cette vie. Rendez-vous dans l'onglet <b>Commerce</b> pour recruter des mercenaires ou invoquer des élémentaires.</p>
    </div>`;
  }

  const mercenaryCards = hiredCompanions.map(c => {
    const isSelected = selected.includes(c.id);
    const isAuto = typeof r.allyAutoModes?.[c.id] === "boolean" ? r.allyAutoModes[c.id] : c.auto;
    const combatCost = scaledAllyCost(c.combatCost || 0, r);
    return `<article class="zone-card${isSelected ? " selected-card" : ""}">
      <header><strong>${esc(c.name)}</strong><span class="tag">${esc(c.role)} · Vit. ${c.speed}</span></header>
      <p>${esc(c.description)}<br><small class="muted">PV ${c.maxHp} · Mana ${c.maxMana} · Déf. ${c.defense} · Solde : <b>${fmtGold(combatCost)}/combat</b>${hasStrategistDiscount ? " (-25 %)" : ""}</small></p>
      <div class="inline-actions">
        <button class="mini-button" data-toggle-companion="${c.id}">${isSelected ? "Retirer" : "Embarquer"}</button>
        <button class="secondary-button mini-button" data-toggle-ally-auto="${c.id}">Auto : ${isAuto ? "ON" : "OFF"}</button>
      </div>
    </article>`;
  }).join("");

  const elementalCards = boundElementals.map(el => {
    const st = elementalStats(el, r);
    const isSelected = selectedElems.includes(el.id);
    const isAuto = typeof r.allyAutoModes?.[el.id] === "boolean" ? r.allyAutoModes[el.id] : el.auto;
    return `<article class="zone-card${isSelected ? " selected-card" : ""}">
      <header><strong>${esc(el.name)}</strong><span class="tag">${esc(st.affinityLabel)} (niv. ${st.affinityLevel}) · Vit. ${st.speed}</span></header>
      <p>${esc(el.description)}<br><small class="muted">PV ${fmtNumber(st.maxHp)} · Mana ${fmtNumber(st.maxMana)} · Puiss. mag. ${fmtNumber(st.magicPower)} · Déf. ${fmtNumber(st.defense)} · Coût : <b>${fmtNumber(st.combatManaCost)} mana/combat</b>${hasStrategistDiscount ? " (-25 %)" : ""}</small></p>
      <div class="inline-actions">
        <button class="mini-button" data-toggle-elemental="${el.id}">${isSelected ? "Retirer" : "Invoquer au combat"}</button>
        <button class="secondary-button mini-button" data-toggle-ally-auto="${el.id}">Auto : ${isAuto ? "ON" : "OFF"}</button>
      </div>
    </article>`;
  }).join("");

  return `<div class="panel">
    <h2>Alliés et invocations (${totalSelected})${discountTag}</h2>
    <p class="muted">Sélectionnez les alliés (mercenaires ou élémentaires) qui combattront à vos côtés. Coût par combat : <b>${fmtGold(totalUpkeep)}</b> (Or : <b>${fmtGold(r.gold || 0)}</b>) · <b>${fmtNumber(totalManaUpkeep)} mana</b> (Mana : <b>${fmtNumber(Math.floor(r.mana || 0))}</b>).</p>
    <div class="zone-grid">${mercenaryCards}${elementalCards}</div>
  </div>`;
}

function coopPanelMarkup() {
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
        <h4>Héberger (Joueur 1)</h4>
        <button class="primary-button" data-coop-create>Créer un salon</button>
      </div>
      <div>
        <h4>Rejoindre (Joueur 2)</h4>
        <div class="inline-actions">
          <input id="coop-offer-input" type="text" placeholder="Coller le code d'offre ici">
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
          <input id="coop-answer-input" type="text" placeholder="Coller le code réponse">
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

  return `<details class="panel coop-panel"${cs.role ? " open" : ""}>
    <summary><strong>Coop 2v2 (Sans serveur)</strong> · <span class="muted">${esc(statusLabels[cs.status] || cs.status)}</span></summary>
    <div class="coop-body">${controls}</div>
  </details>`;
}

export function combatMarkup() {
  if (combat) return combatMarkupActive();
  return `${coopPanelMarkup()}${companionSelectorMarkup()}<div class="panel"><h2>Combat et Exploration</h2><p class="muted">Choisissez une zone pour lancer immédiatement un combat ou partir en exploration.</p><div class="zone-grid">${ZONES.map(zone => zoneCard(zone)).join("")}</div></div>`;
}

function formatStatuses(list) {
  return (list || [])
    .map(s => {
      if (typeof s === "string") return STATUS[s] || s;
      const label = STATUS[s.id] || s.id;
      const levelSuffix = s.id === "poison" ? ` niv. ${s.level || 1}` : "";
      return `${label}${levelSuffix} (${s.duration} t.)`;
    })
    .join(", ");
}

function allyCardMarkup(ally, idx, c) {
  const isActing = c.actingId === ally.uid;
  const isTargeted = c.lastTargetId === ally.uid;
  const isDown = ally.hp <= 0;
  const isActiveTurn = c.waitingForAllyIndex === idx && !c.isStepping;
  const statusStr = formatStatuses(ally.statuses);
  const statusClass = ally.isPlayer ? "player-statuses muted" : "ally-statuses muted";
  const canToggleAuto = !(
    c.isCoop &&
    ((coopState.role === "host" && ally.isGuest) || (coopState.role === "guest" && !ally.isGuest))
  );

  return `<article class="combat-unit-card${isActing ? " unit-acting" : ""}${isTargeted ? " unit-targeted" : ""}${isActiveTurn ? " unit-active-turn" : ""}${isDown ? " unit-down" : ""}" data-unit-uid="${ally.uid}">
    <header>
      <strong>${esc(ally.name)}</strong>
      <button class="mini-button" data-toggle-ally-auto="${esc(ally.id)}" ${canToggleAuto ? "" : "disabled"}>Auto : ${ally.auto ? "ON" : "OFF"}</button>
    </header>
    <p class="hp">PV ${fmtNumber(Math.max(0, Math.ceil(ally.hp)))} / ${fmtNumber(ally.maxHp)}</p>
    <div class="bar"><i style="width:${Math.max(0, Math.min(100, (ally.hp / ally.maxHp) * 100))}%"></i></div>
    <p class="mana">Mana ${fmtNumber(Math.max(0, Math.ceil(ally.mana)))} / ${fmtNumber(Math.ceil(ally.maxMana))}</p>
    <p class="muted">Vitesse ${fmtNumber(ally.speed)}${ally.isPlayer ? ` · Or : <b>${fmtGold(save.run.gold || 0)}</b>` : ""}</p>
    <p class="${statusClass}">Statuts : ${statusStr ? esc(statusStr) : "Aucun"}</p>
  </article>`;
}

function enemyCardMarkup(e, idx, c) {
  const isActing = c.actingId === e.uid;
  const isTargeted = c.lastTargetId === e.uid;
  const isSelected = c.selectedTarget === idx && e.hp > 0;
  const isDown = e.hp <= 0;
  const statusStr = formatStatuses(e.statuses);
  const statusClass = idx === 0 ? "enemy-statuses muted" : "enemy-statuses-extra muted";
  const resText = Object.entries(e.res || {})
    .map(([k, v]) => `${statName(RES_KEYS[k])} ${fmtNumber(v)}%`)
    .join(" · ");

  return `<article class="combat-unit-card${isActing ? " unit-acting" : ""}${isTargeted ? " unit-targeted" : ""}${isSelected ? " is-selected" : ""}${isDown ? " unit-down" : ""}" data-enemy-index="${idx}" data-unit-uid="${e.uid}">
    <header>
      <strong>${esc(e.name)}</strong>
      <button class="mini-button" data-select-target="${idx}" ${isDown ? "disabled" : ""}>${isSelected ? "Cible active" : "Cibler"}</button>
    </header>
    <p class="hp">PV ${fmtNumber(Math.max(0, Math.ceil(e.hp)))} / ${fmtNumber(e.maxHp)}</p>
    <div class="bar"><i style="width:${Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100))}%"></i></div>
    <p class="muted">Vitesse ${fmtNumber(e.speed)} · Défense ${fmtNumber(e.defense)}</p>
    <p class="muted"><small>Résistances : ${esc(resText)}</small></p>
    <p class="${statusClass}">Statuts : ${statusStr ? esc(statusStr) : "Aucun"}</p>
  </article>`;
}

function companionAttackCard(a, ally) {
  if (!a) return "";
  const cost = scaledAllyCost(a.mana || 0, save.run);
  const hasDiscount = allyCostMultiplier(save.run) < 1 && (a.mana || 0) > 0;
  const hasMana = ally.mana >= cost;
  const power = ally.isElemental
    ? Math.round((a.power || 0) * (1 + (ally.affinityLevel || 0) * 0.15))
    : (a.power || 0);
  return `<article class="attack-card${hasMana ? "" : " locked"}" data-attack-card="${a.id}">
    <strong>${esc(a.name)}</strong>
    <small>${a.damage || a.type} · puissance ${power} · Précision : ${a.accuracy || 92}% · ${fmtNumber(cost)} mana${hasDiscount ? " (-25 %)" : ""}</small>
    ${attackTagsMarkup(a)}
    <p>${esc(a.desc)}</p>
    ${hasMana ? "" : `<small class="danger">Mana insuffisant (${fmtNumber(cost)} requis)</small>`}
    <button class="mini-button" data-attack="${a.id}" ${hasMana ? "" : "disabled"}>Utiliser</button>
  </article>`;
}

export function combatMarkupActive() {
  const c = combat;
  const r = save.run;
  const allies = c.allies || [];
  const enemies = c.enemies || [];

  const queuePreview = (c.turnQueue || [])
    .slice(c.queueIndex || 0, (c.queueIndex || 0) + 5)
    .map(entry => {
      const u = entry.side === "ally" ? allies[entry.index] : enemies[entry.index];
      return u && u.hp > 0 ? `${u.name} (${Math.round(entry.speed)})` : null;
    })
    .filter(Boolean)
    .join(" → ");

  const activeIdx = c.waitingForAllyIndex;
  const activeAlly = Number.isInteger(activeIdx) ? allies[activeIdx] : null;
  let actionsSection = "";

  if (c.isStepping || !activeAlly) {
    actionsSection = `<div class="notice">Résolution des tours par ordre de vitesse en cours…</div>`;
  } else if (c.isCoop && ((coopState.role === "host" && activeIdx !== 0) || (coopState.role === "guest" && activeIdx !== 1))) {
    actionsSection = `<div class="notice">En attente de l'action de <b>${esc(activeAlly.name)}</b>…</div>`;
  } else if (activeAlly.auto) {
    actionsSection = `<div class="notice">L'automatisation contrôle <b>${esc(activeAlly.name)}</b>.<br><button class="primary-button" data-auto-turn>Résoudre le tour automatique</button></div>`;
  } else if (activeAlly.isPlayer || (c.isCoop && coopState.role === "guest" && activeAlly.isGuest)) {
    const equipped = (r.equippedAttacks || []).filter(Boolean);
    const combatAttacks = equipped.length ? equipped : ["punch"];
    const history = classProgressionHistory(r);
    const lockedAttacks = ATTACKS.filter(a => !r.learned.includes(a.id) && a.classId && !history.includes(a.classId));
    const lockedSection = lockedAttacks.length
      ? `<details class="locked-attacks-panel"><summary class="muted">Attaques verrouillées par classe (${lockedAttacks.length})</summary><div class="attack-grid">${lockedAttacks.map(a => lockedAttackCard(a)).join("")}</div></details>`
      : "";
    actionsSection = `<h3>Tour de ${esc(activeAlly.name)} — Choisir une attaque</h3><div class="attack-grid">${combatAttacks.map(id => attackCard(ATTACKS.find(a => a.id === id))).join("")}</div>${lockedSection}`;
  } else {
    const compAttacks = (activeAlly.attacks || []).filter(Boolean);
    actionsSection = `<h3>Tour de ${esc(activeAlly.name)} — Choisir une attaque</h3><div class="attack-grid">${compAttacks.map(id => companionAttackCard(ATTACKS.find(a => a.id === id), activeAlly)).join("")}</div>`;
  }

  return `<div class="panel">
    <div class="combat-status-bar">
      <span><strong>${esc(c.zone?.name || "Combat")}</strong> · Tour ${fmtNumber(c.turn)}${c.isCoop ? " · Coop 2v2" : ""}</span>
      ${queuePreview ? `<span class="muted">Ordre : ${esc(queuePreview)}</span>` : ""}
    </div>
    <div class="combat-head">
      <div class="combat-side">
        <h3>Ennemis</h3>
        <div class="combat-units">${enemies.map((e, idx) => enemyCardMarkup(e, idx, c)).join("")}</div>
      </div>
      <div class="combat-side">
        <h3>Alliés</h3>
        <div class="combat-units">${allies.map((a, idx) => allyCardMarkup(a, idx, c)).join("")}</div>
      </div>
    </div>
    ${actionsSection}
    <div class="battle-log">${c.log.map(x => `<p>${esc(x)}</p>`).join("")}</div>
  </div>`;
}

export function attackCard(a) {
  if (!a) return '<article class="attack-card locked"><strong>Emplacement vide</strong><p>Aucune technique équipée.</p></article>';
  const cost = effectiveAttackCost(a);
  const stats = attackMasteryStats(save.run, a);
  const power = effectiveAttackPower(save.run, a, totals(), lifeExpectancy());
  const levelBadge = (!a.classId && (a.weapon || a.element)) ? ` · ${stats.levelLabel}` : "";
  const scalingNotes = [];
  if (a.defenseScaling) scalingNotes.push(`Déf. ×${fmtNumber(a.defenseScaling)}`);
  if (a.knowledgeScaling) scalingNotes.push(`Sav. ×${fmtNumber(a.knowledgeScaling)}`);
  if (a.archiveMasteryScaling) scalingNotes.push(`Archives +${fmtNumber(a.archiveMasteryScaling)}/rang`);
  if (a.guardDamageMult) scalingNotes.push(`Protection ×${fmtNumber(a.guardDamageMult)}`);
  const scalingBadge = scalingNotes.length ? `<small class="muted">${esc(scalingNotes.join(" · "))}</small>` : "";
  const check = attackAvailability(save.run, a, cost);
  const lockNote = !check.available ? `<small class="danger">${esc(check.reasons.join(" · "))}</small>` : "";
  return `<article class="attack-card${check.available ? "" : " locked"}" data-attack-card="${a.id}"><strong>${esc(a.name)}${levelBadge}</strong><small>${a.damage || a.type} · puissance ${power} · Précision : ${stats.accuracy}% · ${formatAttackCost(a)}</small>${scalingBadge}${attackTagsMarkup(a)}<p>${esc(a.desc)}</p>${lockNote}<button class="mini-button" data-attack="${a.id}" ${check.available ? "" : "disabled"}>Utiliser</button></article>`;
}

export function lockedAttackCard(a) {
  const cost = effectiveAttackCost(a);
  const check = attackAvailability(save.run, a, cost);
  const lockReasons = check.reasons.filter(reason => !reason.startsWith("Mana insuffisant"));
  return `<article class="attack-card locked" data-locked-attack="${a.id}"><strong>${esc(a.name)} 🔒</strong><small>${a.damage || a.type} · puissance ${a.power} · Précision : ${a.accuracy}% · ${formatAttackCost(a)}</small>${attackTagsMarkup(a)}<small class="danger">${esc(lockReasons.join(" · ") || "Verrouillée")}</small></article>`;
}

export function statsMarkup() {
  const r = save.run;
  const tot = totals();
  const eq = equippedBonuses();
  const slots = r.equippedAttacks.map((id, index) => {
    if (!id) return `<article class="attack-slot" data-attack-slot="${index}"><span class="muted">Emplacement vide</span></article>`;
    const a = ATTACKS.find(atk => atk.id === id);
    const detailsHtml = a ? formatAttackDetails(a) : "";
    return `<article class="attack-slot" data-attack-slot="${index}"><header><strong>${a?.name || id}</strong><button class="mini-button" data-remove-attack-slot="${index}">Retirer</button></header>${detailsHtml}</article>`;
  }).join("");
  const learned = r.learned.map(id => {
    const a = ATTACKS.find(atk => atk.id === id);
    const equipped = r.equippedAttacks.includes(id);
    const attackName = a?.name || id;
    const detailsHtml = a ? formatAttackDetails(a) : "";
    const missingWeapon = a?.weapon && !hasEquippedWeapon(r, a.weapon)
      ? `<small class="danger">Arme requise non équipée : ${esc(WEAPONS[a.weapon] || a.weapon)}</small>`
      : "";
    return `<article class="attack-card" draggable="true" data-drag-attack="${id}"><header><strong>${attackName}</strong><small class="muted">${equipped ? "Déjà équipée" : "Glisser ou équiper automatiquement"}</small></header>${detailsHtml}${missingWeapon}<button class="mini-button" data-set-attack="${id}" ${equipped ? "disabled" : ""}>Équiper</button></article>`;
  }).join("");
  const detailedStats = [...STATS.map(([id, name]) => [id, name]), ...Object.entries(STAT_LABELS)];
  const detailed = detailedStats.map(([id, name]) =>
    `<div class="stat"><span>${name}</span> <strong>${fmtNumber(tot[id] || 0)} (${fmtNumber(eq[id] || 0)})</strong></div>`
  ).join("");
  const techRows = Object.entries(r.techniqueMastery || {})
    .map(([id, d]) => `<tr><td>${MASTERY_DOMAINS[id]?.label || id}</td><td>${masteryText(typeof d === "object" ? d : { xp: d * 5 })}</td></tr>`)
    .join("");
  const formatSkillPassive = (id, d) => {
    const lvl = level(d?.xp || 0);
    if (lvl <= 0) return "Aucun bonus actif";
    const scaled = Object.fromEntries(
      Object.entries(MASTERY_DOMAINS[id]?.passive || {}).map(([k, v]) => [k, +(v * lvl).toFixed(2)])
    );
    return fmtPassiveValues(scaled);
  };

  return `<div class="two-columns"><div class="panel"><h2>Statistiques de combat</h2><h3>Maîtrises d'armes</h3><table><tbody>${Object.entries(r.weaponMastery).map(([id, d]) => `<tr><td>${WEAPONS[id]}</td><td>${masteryText(d)}</td><td><small class="muted">${esc(formatSkillPassive(id, d))}</small></td></tr>`).join("")}</tbody></table></div><div class="panel"><h2>Maîtrises élémentaires</h2><table><tbody>${Object.entries(r.elementMastery).map(([id, d]) => `<tr><td>${ELEMENTS[id]}</td><td>${masteryText(d)}</td><td><small class="muted">${esc(formatSkillPassive(id, d))}</small></td></tr>`).join("")}</tbody></table><h3>Techniques</h3><table><tbody>${techRows}</tbody></table></div><div class="panel"><h2>Statistiques détaillées</h2><div class="stat-grid">${detailed}</div></div><div class="panel"><h2>Emplacements d'attaques</h2><p class="muted">Cliquez sur Équiper pour remplir le premier emplacement libre, ou glissez une attaque pour choisir sa position.</p><div class="attack-slots">${slots}</div><h3>Attaques apprises</h3><div class="attack-grid">${learned}</div></div></div>`;
}