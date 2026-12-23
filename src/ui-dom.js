/** Outils DOM autour des rendus complets par `innerHTML`. */

function focusSelector(element) {
  if (!element || element === document.body) return null;
  if (element.id) return `#${CSS.escape(element.id)}`;
  const attributes = [...element.attributes]
    .filter(({ name }) => name.startsWith("data-"))
    .map(({ name, value }) => `[${name}="${CSS.escape(value)}"]`);
  return attributes.length ? element.tagName.toLowerCase() + attributes.join("") : null;
}

/**
 * Exécute un rendu en conservant le focus clavier et l'état des sections dépliables
 * (`<details data-keep-open="identifiant">`), que le remplacement du HTML ferait perdre.
 */
export function preserveUiState(root, render) {
  const active = root.contains(document.activeElement) ? focusSelector(document.activeElement) : null;
  const openStates = new Map(
    [...root.querySelectorAll("details[data-keep-open]")].map(el => [el.dataset.keepOpen, el.open])
  );

  render();

  root.querySelectorAll("details[data-keep-open]").forEach(el => {
    if (openStates.has(el.dataset.keepOpen)) el.open = openStates.get(el.dataset.keepOpen);
  });
  if (active) root.querySelector(active)?.focus({ preventScroll: true });
}
