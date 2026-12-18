const STORAGE_KEY = "retry-rpg-save-v2";

export function loadSave(defaultSave, normalize = value => value) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!raw?.legacy || raw.run === undefined) return defaultSave();
    return normalize(raw);
  } catch (error) {
    console.warn("Impossible de charger la sauvegarde locale.", error);
    return defaultSave();
  }
}

export function saveGame(save) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  const status = document.querySelector("#save-status");
  if (status) status.textContent = "Sauvegardé à l'instant";
}

export function serializeSave(save) {
  return JSON.stringify(save, null, 2);
}

export function downloadSave(
  save,
  filename = `retryrpg-save-${new Date().toISOString().slice(0, 10)}.json`
) {
  const blob = new Blob([serializeSave(save)], {
    type: "application/json;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseImportedSave(rawText, normalize = value => value) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new Error("Fichier ou texte de sauvegarde vide.");
  }

  let raw;
  try {
    raw = JSON.parse(rawText);
  } catch {
    throw new Error("JSON invalide : vérifiez le fichier sélectionné.");
  }

  const hasValidLegacy =
    Boolean(raw) &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    Boolean(raw.legacy) &&
    typeof raw.legacy === "object" &&
    !Array.isArray(raw.legacy);

  const hasValidRun =
    Boolean(raw) &&
    (raw.run === null || (typeof raw.run === "object" && !Array.isArray(raw.run)));

  if (!hasValidLegacy || !hasValidRun) {
    throw new Error("Structure de sauvegarde invalide (champs legacy ou run incorrects).");
  }

  try {
    return normalize(raw);
  } catch (error) {
    throw new Error(error?.message || "Impossible de normaliser la sauvegarde importée.");
  }
}