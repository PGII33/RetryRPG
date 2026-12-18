import {
  save,
  defaultSave,
  persist,
  setSave,
  setActiveTab,
  setActiveActionTab,
  ensureSaveShape,
  normalizeLoadedSave,
  combat,
  setLastDeathSummary
} from "./src/state.js";
import { renderCreate, renderGame, legacyUiState, resetLegacyUiState } from "./src/ui.js";
import {
  doAction,
  buy,
  buyCompanion,
  unlockElemental,
  sell,
  useItem,
  equip,
  exploreZone,
  setAttack,
  removeAttackFromSlot,
  equipAttackToSlot,
  chooseClass,
  chooseJob,
  startLife,
  abandonLife,
  toggleElemental
} from "./src/actions.js";
import {
  startCombat,
  startCoopCombat,
  chooseAttack,
  autoTurn,
  selectTarget,
  toggleCompanion,
  toggleAllyAuto
} from "./src/combat.js";
import { createHostSession, acceptGuestAnswer, joinHostSession, disconnectCoop } from "./src/coop.js";
import { notify } from "./src/game-helpers.js";
import { downloadSave, parseImportedSave } from "./src/storage.js";

function ensureSaveControls() {
  const hasExport = document.querySelector("[data-export-save]");
  const hasImport = document.querySelector("[data-import-save]");
  const hasInput = document.querySelector("[data-import-save-input]");
  if (hasExport && hasImport && hasInput) return;

  const container = document.querySelector(".top-actions") || document.querySelector(".topbar");
  if (!container) return;

  container.style.flexWrap = "wrap";
  const newLifeBtn = container.querySelector("#new-life");
  const insertNode = node => {
    if (newLifeBtn && newLifeBtn.parentElement === container) {
      container.insertBefore(node, newLifeBtn);
    } else {
      container.appendChild(node);
    }
  };

  if (!hasExport) {
    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.className = "secondary-button";
    exportBtn.dataset.exportSave = "";
    exportBtn.textContent = "Exporter";
    insertNode(exportBtn);
  }

  if (!hasImport) {
    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "secondary-button";
    importBtn.dataset.importSave = "";
    importBtn.textContent = "Importer";
    insertNode(importBtn);
  }

  if (!hasInput) {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".json,application/json";
    fileInput.dataset.importSaveInput = "";
    fileInput.hidden = true;
    insertNode(fileInput);
  }
}

async function handleImportFile(input) {
  const file = input.files?.[0];
  const previousSave = save;
  const previousLastDeathSummary = save?.legacy?.lastDeathSummary ?? null;
  let replacedSave = false;

  try {
    if (!file) return;
    if (combat) {
      notify("Impossible d'importer une sauvegarde pendant un combat.");
      return;
    }

    const rawText = await file.text();
    const imported = parseImportedSave(rawText, normalizeLoadedSave);
    const mergedLegacy = { ...defaultSave().legacy };
    Object.entries(imported.legacy).forEach(([key, value]) => {
      if (value !== undefined) mergedLegacy[key] = value;
    });

    setSave({
      schema: imported.schema ?? 3,
      legacy: mergedLegacy,
      run: imported.run
    });
    replacedSave = true;

    ensureSaveShape();
    setLastDeathSummary(save.run ? null : (save.legacy.lastDeathSummary ?? null));
    if (save.run) setActiveTab("summary");
    persist();
    renderCreate();
    notify("Sauvegarde importée.");
  } catch (error) {
    if (replacedSave) {
      setSave(previousSave);
      setLastDeathSummary(previousLastDeathSummary);
      try {
        persist();
      } catch {
        // Ignore les erreurs de persistance lors du rollback.
      }
    }
    notify(error?.message || "Échec de l'import de la sauvegarde.");
  } finally {
    input.value = "";
  }
}

function handleGameClick(e) {
  if (combat) {
    const attackBtn = e.target.closest("[data-attack]");
    if (attackBtn) return chooseAttack(attackBtn.dataset.attack);

    const targetBtn = e.target.closest("[data-select-target]");
    if (targetBtn) return selectTarget(targetBtn.dataset.selectTarget);

    const autoBtn = e.target.closest("[data-toggle-ally-auto]");
    if (autoBtn) return toggleAllyAuto(autoBtn.dataset.toggleAllyAuto);

    if (e.target.closest("[data-auto-turn]")) return autoTurn();

    return;
  }

  const tab = e.target.closest("[data-tab]");
  if (tab) {
    setActiveTab(tab.dataset.tab);
    return renderGame();
  }

  const actionTab = e.target.closest("[data-action-tab]");
  if (actionTab) {
    if (actionTab.dataset.actionTab === "exploration") {
      setActiveTab("combat");
      return renderGame();
    }
    setActiveActionTab(actionTab.dataset.actionTab);
    setActiveTab("actions");
    return renderGame();
  }

  const action = e.target.closest("[data-action]");
  if (action) return doAction(action.dataset.action);

  const buyBtn = e.target.closest("[data-buy]");
  if (buyBtn) return buy(buyBtn.dataset.buy);

  const buyCompanionBtn = e.target.closest("[data-buy-companion]");
  if (buyCompanionBtn) return buyCompanion(buyCompanionBtn.dataset.buyCompanion);

  const unlockElemBtn = e.target.closest("[data-unlock-elemental]");
  if (unlockElemBtn) return unlockElemental(unlockElemBtn.dataset.unlockElemental);

  const sellBtn = e.target.closest("[data-sell]");
  if (sellBtn) return sell(sellBtn.dataset.sell, sellBtn.dataset.sellQty || 1);

  const useBtn = e.target.closest("[data-use]");
  if (useBtn) return useItem(useBtn.dataset.use);

  const equipBtn = e.target.closest("[data-equip]");
  if (equipBtn) return equip(equipBtn.dataset.equip);

  const exploreZoneBtn = e.target.closest("[data-explore-zone]");
  if (exploreZoneBtn) return exploreZone(exploreZoneBtn.dataset.exploreZone);

  const combatZoneBtn = e.target.closest("[data-combat-zone]");
  if (combatZoneBtn) return startCombat(combatZoneBtn.dataset.combatZone, true);

  const companionBtn = e.target.closest("[data-toggle-companion]");
  if (companionBtn) return toggleCompanion(companionBtn.dataset.toggleCompanion);

  const toggleElemBtn = e.target.closest("[data-toggle-elemental]");
  if (toggleElemBtn) return toggleElemental(toggleElemBtn.dataset.toggleElemental);

  const allyAutoBtn = e.target.closest("[data-toggle-ally-auto]");
  if (allyAutoBtn) return toggleAllyAuto(allyAutoBtn.dataset.toggleAllyAuto);

  if (e.target.closest("[data-coop-create]")) {
    createHostSession();
    return;
  }
  if (e.target.closest("[data-coop-copy]")) {
    const code = document.querySelector("#coop-local-code")?.value || "";
    if (code) {
      navigator.clipboard?.writeText(code).catch(() => {});
      notify("Code Coop copié.");
    }
    return;
  }
  if (e.target.closest("[data-coop-accept]")) {
    const code = document.querySelector("#coop-answer-input")?.value || "";
    acceptGuestAnswer(code).catch(err => notify(err?.message || "Code réponse invalide."));
    return;
  }
  if (e.target.closest("[data-coop-join]")) {
    const code = document.querySelector("#coop-offer-input")?.value || "";
    joinHostSession(code).catch(err => notify(err?.message || "Code d'offre invalide."));
    return;
  }
  if (e.target.closest("[data-coop-disconnect]")) return disconnectCoop();

  const coopCombatBtn = e.target.closest("[data-coop-combat]");
  if (coopCombatBtn) return startCoopCombat(coopCombatBtn.dataset.coopCombat);

  const attackBtn = e.target.closest("[data-attack]");
  if (attackBtn) return chooseAttack(attackBtn.dataset.attack);

  const setAttackBtn = e.target.closest("[data-set-attack]");
  if (setAttackBtn) return setAttack(setAttackBtn.dataset.setAttack);

  const removeSlotBtn = e.target.closest("[data-remove-attack-slot]");
  if (removeSlotBtn) return removeAttackFromSlot(Number(removeSlotBtn.dataset.removeAttackSlot));

  const selectClassBtn = e.target.closest("[data-select-class]");
  if (selectClassBtn) return chooseClass(selectClassBtn.dataset.selectClass);

  const selectJobBtn = e.target.closest("[data-select-job]");
  if (selectJobBtn) return chooseJob(selectJobBtn.dataset.selectJob);

  if (e.target.closest("[data-auto-turn]")) return autoTurn();
}

function setupEventListeners() {
  document.querySelector("#create-form")?.addEventListener("submit", startLife);
  document.querySelector("#new-life")?.addEventListener("click", abandonLife);
  document.querySelector("#death-screen")?.addEventListener("click", e => {
    if (e.target.closest("#continue-next-life")) {
      setLastDeathSummary(null);
      renderCreate();
    }
  });

  ensureSaveControls();

  document.addEventListener("click", event => {
    if (event.target.closest?.("[data-export-save]")) {
      downloadSave(save);
      notify("Sauvegarde exportée.");
    } else if (event.target.closest?.("[data-import-save]")) {
      if (combat) {
        notify("Impossible d'importer une sauvegarde pendant un combat.");
        return;
      }
      const input = document.querySelector("[data-import-save-input]");
      if (input) input.click();
    }
  });

  document.addEventListener("change", event => {
    const input = event.target.closest?.("[data-import-save-input]");
    if (input) {
      handleImportFile(input);
      return;
    }
  });

  const gameScreen = document.querySelector("#game-screen");
  if (!gameScreen) return;

  gameScreen.addEventListener("click", handleGameClick);

  document.addEventListener("change", event => {
    const filterKey = event.target.dataset?.legacyFilter;
    if (!filterKey) return;

    if (filterKey === "invertRank") {
      legacyUiState.invertRank = event.target.checked;
    } else {
      legacyUiState[filterKey] = event.target.value;
      if (filterKey === "rank" && event.target.value === "all") {
        legacyUiState.invertRank = false;
      }
    }
    save.run ? renderGame() : renderCreate();
  });

  document.addEventListener("click", event => {
    if (event.target.closest("[data-legacy-toggle-dir]")) {
      legacyUiState.sortDir = legacyUiState.sortDir === "desc" ? "asc" : "desc";
      save.run ? renderGame() : renderCreate();
    } else if (event.target.closest("[data-legacy-reset]")) {
      resetLegacyUiState();
      save.run ? renderGame() : renderCreate();
    }
  });

  gameScreen.addEventListener("change", e => {
    if (e.target.id === "combat-mode") {
      localStorage.setItem("retry-combat-mode", e.target.value);
      renderGame();
    }
  });

  gameScreen.addEventListener("dragstart", e => {
    const attack = e.target.closest("[data-drag-attack]");
    if (attack) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", attack.dataset.dragAttack);
    }
  });

  gameScreen.addEventListener("dragover", e => {
    if (e.target.closest("[data-attack-slot]")) {
      e.preventDefault();
    }
  });

  gameScreen.addEventListener("drop", e => {
    const slot = e.target.closest("[data-attack-slot]");
    if (slot) {
      equipAttackToSlot(e.dataTransfer.getData("text/plain"), Number(slot.dataset.attackSlot));
    }
  });
}

ensureSaveShape();
setupEventListeners();
persist();
renderCreate();