/** Retours ponctuels à l'utilisateur : notifications empilées et fenêtre de confirmation. */
const TOAST_DURATION_MS = { info: 3200, success: 4200, warning: 4200 };
const TOAST_LEAVE_MS = 200;
const MAX_TOASTS = 4;

function dismissToast(toast) {
  toast.classList.add("leaving");
  setTimeout(() => toast.remove(), TOAST_LEAVE_MS);
}

/** Affiche une notification. Un message identique encore visible est prolongé au lieu d'être dupliqué. */
export function notify(text, type = "info") {
  const stack = document.querySelector("#toast");
  if (!stack) return;
  const message = String(text);

  [...stack.children].find(toast => toast.textContent === message)?.remove();
  while (stack.children.length >= MAX_TOASTS) stack.firstElementChild.remove();

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  stack.appendChild(toast);
  setTimeout(() => dismissToast(toast), TOAST_DURATION_MS[type] ?? TOAST_DURATION_MS.info);
}

/** Signale une action refusée ou impossible. */
export function warn(text) {
  notify(text, "warning");
}

/** Ouvre la fenêtre de confirmation et résout `true` si l'utilisateur valide. */
export function confirmDialog({
  title,
  message,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  danger = false
}) {
  const dialog = document.querySelector("#confirm-dialog");
  if (!dialog || dialog.open) return Promise.resolve(false);

  dialog.querySelector("[data-dialog-title]").textContent = title;
  dialog.querySelector("[data-dialog-message]").textContent = message;
  dialog.querySelector("[data-dialog-cancel]").textContent = cancelLabel;
  const confirmButton = dialog.querySelector("[data-dialog-confirm]");
  confirmButton.textContent = confirmLabel;
  confirmButton.className = danger ? "danger-button" : "primary-button";

  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"), { once: true });
  });
}
