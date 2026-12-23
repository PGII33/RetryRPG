import { confirmDialog, notify, warn } from "./feedback.js";
import { parseImportedSave } from "./storage.js";
import { save, combat, defaultSave, ensureSaveShape, normalizeLoadedSave, persist, setActiveTab, setLastDeathSummary, setSave } from "./state.js";
import { renderCreate } from "./render.js";

export const IMPORT_BLOCKED_MESSAGE = "Impossible d'importer une sauvegarde pendant un combat.";

function hasProgress() {
  return Boolean(save.run) || save.legacy.deaths > 0;
}

function confirmReplacement() {
  return confirmDialog({
    title: "Remplacer la partie en cours ?",
    message: "La sauvegarde importée remplacera votre personnage et tout l'héritage de votre lignée. Exportez d'abord votre partie si vous voulez la conserver.",
    confirmLabel: "Remplacer ma partie",
    danger: true
  });
}

/** Remplace la sauvegarde et restaure la précédente si la nouvelle est inutilisable. */
function replaceSave(imported) {
  const previousSave = save;
  const previousSummary = save.legacy?.lastDeathSummary ?? null;
  const definedLegacy = Object.fromEntries(
    Object.entries(imported.legacy).filter(([, value]) => value !== undefined)
  );
  try {
    setSave({
      schema: imported.schema ?? 3,
      legacy: { ...defaultSave().legacy, ...definedLegacy },
      run: imported.run
    });
    ensureSaveShape();
    setLastDeathSummary(save.run ? null : (save.legacy.lastDeathSummary ?? null));
    if (save.run) setActiveTab("summary");
    persist();
    renderCreate();
  } catch (error) {
    setSave(previousSave);
    setLastDeathSummary(previousSummary);
    try {
      persist();
    } catch {
      // La sauvegarde précédente reste en mémoire même si le stockage est indisponible.
    }
    renderCreate();
    throw error;
  }
}

export async function importSaveFile(file) {
  if (!file) return;
  if (combat) return warn(IMPORT_BLOCKED_MESSAGE);
  try {
    const imported = parseImportedSave(await file.text(), normalizeLoadedSave);
    if (hasProgress() && !(await confirmReplacement())) return;
    if (combat) return warn(IMPORT_BLOCKED_MESSAGE);
    replaceSave(imported);
    notify("Sauvegarde importée.", "success");
  } catch (error) {
    warn(error?.message || "Échec de l'import de la sauvegarde.");
  }
}
