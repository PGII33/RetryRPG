import { expect, test } from "@playwright/test";
import { endLife, getSave, openPanel, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerCodexTests() {
  test.describe("Codex", () => {
    const shelf = (page, id) => page.locator(`[data-codex-shelf="${id}"]`);
    const sheet = page => page.locator(".codex-sheet");

    test("records what the run shows and keeps it for the next life", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.inventory = { "old-gem": 1 };
        save.run.learned = ["punch", "fire"];
        save.run.unlockedCompanions = ["lyra"];
        save.run.stats.strength = 200;
      });
      await page.evaluate(() => {
        Math.random = () => 0.5; // Second groupe de la forêt : un gobelin
      });
      await page.locator('[data-combat-zone="forest"]').click();
      await page.locator('[data-full-auto="on"]').click();
      await expect(page.locator(".families")).toBeVisible();
      await endLife(page);
      await page.getByRole("button", { name: "Passer à la vie suivante" }).click();
      await startNewRun(page);

      const { codex } = (await getSave(page)).legacy;
      expect(codex.creatures).toEqual({ "goblin-prowler": 1 });
      expect(codex.items).toContain("old-gem");
      expect(codex.allies).toEqual(["lyra"]);
      expect(codex.attacks).toEqual(expect.arrayContaining(["punch", "fire", "heal"])); // Soin vient de Lyra

      await openPanel(page, "codex");
      await expect(shelf(page, "creatures")).toHaveText("Monstres 1/44");
      await expect(sheet(page)).toContainText("Vaincu 1 fois");
      await expect(sheet(page)).toContainText("Forêt ancienne");
      await expect(sheet(page).locator(".trait.weak").first()).toContainText("Contondant -15 %");
    });

    test("never names what is still undiscovered", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.discoveries = [];
        save.run.inventory = { "health-potion": 1 };
      });
      await page.keyboard.press(";");
      const panel = page.locator("#side-panel");
      await expect(panel).toContainText("Rien à consulter ici");
      await expect(panel).toContainText("44 à découvrir");
      await shelf(page, "items").click();
      await expect(sheet(page)).toContainText("Potion de soin");
      await expect(sheet(page)).toContainText("Marché, 1 zone(s) inconnue(s)");
      await expect(panel).not.toContainText("Forêt ancienne");
    });

    test("hides the enemies and resources of a zone until they are met (#92)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.discoveries = ["forest"];
        save.legacy.codex.creatures = { "ancient-wolf": 1 };
      });
      await page.keyboard.press(";");
      await shelf(page, "zones").click();
      await expect(sheet(page)).toContainText("Loup ancien, 1 ennemi(s) inconnu(s)");
      await expect(sheet(page)).toContainText("ressource(s) inconnue(s)");
      await expect(sheet(page)).not.toContainText("Gobelin");
    });

    test("every entry of every shelf has a readable sheet", async ({ page }) => {
      await startNewRun(page);
      const problems = await page.evaluate(async () => {
        const data = await import("/src/game-data.js");
        const { save } = await import("/src/state.js");
        const { uiState } = await import("/src/ui-state.js");
        const { codexPanelMarkup } = await import("/src/ui-codex.js");
        const ids = list => list.map(entry => entry.id);
        save.legacy.codex = {
          creatures: Object.fromEntries(Object.keys(data.CREATURES).map(id => [id, 1])),
          items: ids(data.ITEMS), allies: ids([...data.COMPANIONS, ...data.ELEMENTALS]), attacks: ids(data.ATTACKS), statuses: Object.keys(data.STATUS)
        };
        save.legacy.discoveries = ids(data.ZONES);
        save.legacy.unlockedClasses = Object.keys(data.CLASSES);
        save.legacy.unlockedJobs = Object.keys(data.JOBS);
        const found = [];
        const box = document.createElement("div");
        for (const id of ["creatures", "items", "allies", "zones", "attacks", "paths", "statuses"]) {
          uiState.codexShelf = id;
          uiState.codexEntry = null;
          box.innerHTML = codexPanelMarkup();
          if (!box.textContent.includes("Tout est découvert")) found.push(id);
          for (const entry of [...box.querySelectorAll("[data-codex-entry]")].map(el => el.dataset.codexEntry)) {
            uiState.codexEntry = entry;
            box.innerHTML = codexPanelMarkup();
            const text = box.querySelector(".codex-sheet").textContent;
            if (/undefined|null|NaN|\[object/.test(text) || !box.querySelector("dd")) found.push(`${id}:${entry}`);
          }
        }
        return found;
      });
      expect(problems).toEqual([]);
    });

    test("older saves recover the attacks of past lives", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        delete save.legacy.codex;
        save.legacy.characters = [{ name: "Oscar", age: 30, classId: "none", jobId: "none", achievements: ["punch", "slash"] }];
      });
      await page.locator('[data-goal="luck"]').click();
      const attacks = await page.evaluate(async () => (await import("/src/state.js")).save.legacy.codex.attacks);
      expect(attacks).toEqual(["punch", "slash"]);
    });
  });
}
