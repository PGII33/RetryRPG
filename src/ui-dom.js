/** Outils DOM autour des rendus complets par `innerHTML`. */

/** Attributs dont la valeur change d'un rendu à l'autre : ils n'identifient pas un élément. */
const VOLATILE_ATTRIBUTES = ["data-tip", "data-key"];

function focusSelector(element) {
  if (!element || element === document.body) return null;
  if (element.id) return `#${CSS.escape(element.id)}`;
  const attributes = [...element.attributes]
    .filter(({ name }) => name.startsWith("data-") && !VOLATILE_ATTRIBUTES.includes(name))
    .map(({ name, value }) => `[${name}="${CSS.escape(value)}"]`);
  return attributes.length ? element.tagName.toLowerCase() + attributes.join("") : null;
}

const mapBy = (root, attribute, read) => new Map(
  [...root.querySelectorAll(`[${attribute}]`)].map(el => [el.getAttribute(attribute), read(el)])
);

/**
 * Exécute un rendu en conservant ce que le remplacement du HTML ferait perdre : le focus clavier et le curseur,
 * les sections dépliables (`data-keep-open`), le défilement (`data-keep-scroll`) et les champs (`data-keep-value`).
 */
export function preserveUiState(root, render) {
  const focused = root.contains(document.activeElement) ? document.activeElement : null;
  const active = focusSelector(focused);
  const cursor = focused?.matches("input[type=text], input[type=search]") ? focused.selectionStart : null;
  const openStates = mapBy(root, "data-keep-open", el => el.open);
  const scrolls = mapBy(root, "data-keep-scroll", el => el.scrollTop);
  const values = mapBy(root, "data-keep-value", el => el.value);

  render();

  root.querySelectorAll("[data-keep-open]").forEach(el => {
    if (openStates.has(el.dataset.keepOpen)) el.open = openStates.get(el.dataset.keepOpen);
  });
  root.querySelectorAll("[data-keep-scroll]").forEach(el => {
    el.scrollTop = scrolls.get(el.dataset.keepScroll) || 0;
  });
  root.querySelectorAll("[data-keep-value]").forEach(el => {
    if (values.has(el.dataset.keepValue)) el.value = values.get(el.dataset.keepValue);
  });
  const restored = active ? root.querySelector(active) : null;
  restored?.focus({ preventScroll: true });
  if (restored && cursor !== null) restored.setSelectionRange(cursor, cursor);
}
