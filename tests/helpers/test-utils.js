export const SAVE_KEY = "retry-rpg-save-v2";

export async function resetBrowserSave(page) {
  await page.goto("/index.html");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

export async function startNewRun(page, { name = "", classId = null, jobId = null } = {}) {
  if (name) await page.locator("#name-input").fill(name);
  if (classId) await page.locator(`input[name="class"][value="${classId}"]`).check();
  if (jobId) await page.locator(`input[name="job"][value="${jobId}"]`).check();
  await page.getByRole("button", { name: "Commencer à 16 ans" }).click();
}

export async function getSave(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
}

export async function patchSave(page, updater, arg = null, reload = true) {
  await page.evaluate(
    ({ key, fnStr, arg }) => {
      const save = JSON.parse(localStorage.getItem(key));
      const fn = new Function("save", "arg", `return (${fnStr})(save, arg);`);
      fn(save, arg);
      localStorage.setItem(key, JSON.stringify(save));
    },
    { key: SAVE_KEY, fnStr: updater.toString(), arg }
  );
  if (reload) await page.reload();
}

export async function disableRandomEvents(page, value = 0.99) {
  await page.evaluate(v => {
    Math.random = () => v;
  }, value);
}

/** Met fin à la vie en cours en validant la fenêtre de confirmation. */
export async function endLife(page) {
  await openPanel(page, "game");
  await page.getByRole("button", { name: "Terminer sa vie" }).click();
  await page.locator("#confirm-dialog [data-dialog-confirm]").click();
}

/** Ouvre un panneau du plateau s'il ne l'est pas déjà : `equipment`, `character`, `journal`, `legacy`… */
export async function openPanel(page, id) {
  const button = page.locator(`[data-panel="${id}"]:visible`).first();
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
}
