/**
 * Pont de rendu : la logique métier demande un rafraîchissement sans dépendre de l'interface.
 * `ui.js` enregistre les implémentations au démarrage.
 */
const renderers = { game: null, create: null, death: null };

export function registerRenderers(implementations) {
  Object.assign(renderers, implementations);
}

export const renderGame = () => renderers.game?.();
export const renderCreate = () => renderers.create?.();
export const renderDeath = () => renderers.death?.();
