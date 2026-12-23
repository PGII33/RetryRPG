/** Choix d'affichage de la session : ils ne concernent ni les règles du jeu ni la sauvegarde. */
const DEFAULT_UI_STATE = {
  panel: null,       // panneau latéral ouvert, ou null pour le journal condensé
  list: "study",     // famille détaillée dans le panneau « Tout voir »
  slot: "main",      // emplacement choisi dans le panneau Équipement
  goal: null,        // statistique dont les actions utiles sont surlignées
  repeat: 1,         // nombre de répétitions d'une action (Infinity = Max)
  last: null,        // dernière action jouée : { kind, id }
  stop: "",          // raison du dernier arrêt de la répétition
  codexShelf: "creatures",
  codexEntry: null,
  journalKind: "all",
  journalLife: "current",
  journalSearch: ""
};

export const uiState = { ...DEFAULT_UI_STATE };

export function resetUiState() {
  Object.assign(uiState, DEFAULT_UI_STATE);
}
