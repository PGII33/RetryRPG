import { expect, test } from "@playwright/test";
import { getSave, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerUiFeedbackTests() {
  test.describe("Navigation, confirmations & notifications", () => {
    test("cancelling the end-of-life dialog keeps the character alive", async ({ page }) => {
      await startNewRun(page, { name: "Mira" });
      const dialog = page.locator("#confirm-dialog");
      await page.getByRole("button", { name: "Terminer sa vie" }).click();
      await expect(dialog).toContainText("Mira");
      await dialog.locator("[data-dialog-cancel]").click();
      await expect(dialog).toBeHidden();

      await page.getByRole("button", { name: "Terminer sa vie" }).click();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(page.locator("#game-screen")).toBeVisible();
      expect((await getSave(page)).run.name).toBe("Mira");
    });

    test("stacks distinct notifications without duplicating identical ones", async ({ page }) => {
      await page.evaluate(async () => {
        const { notify, warn } = await import("/src/feedback.js");
        notify("Premier");
        warn("Second");
        notify("Premier");
      });
      await expect(page.locator("#toast .toast")).toHaveText(["Second", "Premier"]);
      await expect(page.locator("#toast .toast-warning")).toHaveText("Second");
    });

    test("asks for confirmation before an import replaces an existing lineage", async ({ page }) => {
      await startNewRun(page, { name: "Ancienne" });
      const incoming = await getSave(page);
      incoming.run.name = "Nouvelle";
      const file = { name: "save.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(incoming)) };
      const input = page.locator("[data-import-save-input]");

      await input.setInputFiles(file);
      await page.locator("#confirm-dialog [data-dialog-cancel]").click();
      expect((await getSave(page)).run.name).toBe("Ancienne");

      await input.setInputFiles(file);
      await page.locator("#confirm-dialog [data-dialog-confirm]").click();
      await expect(page.locator("#status-bar")).toContainText("Nouvelle");
      expect((await getSave(page)).run.name).toBe("Nouvelle");
    });

    test("keeps class and job choices when heritage filters change", async ({ page }) => {
      await patchSave(page, save => {
        save.legacy.unlockedClasses = ["none", "mage"];
        save.legacy.unlockedJobs = ["none", "farmer"];
      });
      await page.locator('input[name="class"][value="mage"]').check();
      await page.locator('input[name="job"][value="farmer"]').check();
      await page.locator('[data-legacy-filter="type"]').selectOption("weapon");
      const expectChoicesKept = async () => {
        await expect(page.locator('input[name="class"][value="mage"]')).toBeChecked();
        await expect(page.locator('input[name="job"][value="farmer"]')).toBeChecked();
      };
      await expectChoicesKept();
      await page.locator("[data-legacy-toggle-dir]").click();
      await expectChoicesKept();
      await page.locator("[data-legacy-reset]").click();
      await expectChoicesKept();
    });

    test("keeps keyboard focus after an action re-renders the screen", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Actions" }).click();
      await page.evaluate(() => {
        Math.random = () => 0.99;
      });
      const button = page.locator('[data-action="study:general"]');
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#event-log")).toContainText("Étude accomplie");
      await expect(button).toBeFocused();
    });

    test("no tab overflows horizontally on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 760 });
      await startNewRun(page);
      for (const id of ["summary", "classjob", "stats", "actions", "combat", "inventory", "market", "legacy"]) {
        await page.locator(`[data-tab="${id}"]`).click();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, id).toBeLessThanOrEqual(0);
      }
    });

    test("dying from a disease ends the year cleanly", async ({ page }) => {
      await startNewRun(page, { name: "Malade" });
      const result = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const { advanceYear } = await import("/src/actions.js");
        state.save.run.diseases = [{ name: "Peste grise", severity: "Critique", progression: 0 }];
        Math.random = () => 0;
        advanceYear();
        return { run: state.save.run, deaths: state.save.legacy.deaths };
      });
      expect(result).toEqual({ run: null, deaths: 1 });
      await expect(page.locator("#death-screen")).toContainText("Peste grise");
    });

    for (const action of ["rest:cure", "rest"]) {
      test(`a successful cure (${action}) takes effect before the disease can kill (#81)`, async ({ page }) => {
        await startNewRun(page, { name: "Soigné" });
        await patchSave(page, save => {
          save.run.gold = 100;
          save.run.diseases = [{ name: "Peste grise", severity: "Critique", progression: 0 }];
        });
        await page.getByRole("button", { name: "Actions" }).click();
        await page.getByRole("button", { name: "Se reposer" }).click();
        await page.evaluate(() => {
          Math.random = () => 0; // La maladie tuerait et une nouvelle serait contractée dans l'année
        });
        await page.locator(`[data-action="${action}"]`).click();

        await expect(page.locator("#game-screen")).toBeVisible();
        const { run } = await getSave(page);
        expect(run.age).toBe(17);
        expect(run.diseases).toEqual([]);
      });
    }

    test("the first click on an elemental's auto mode turns it off", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.elementMastery.fire.xp = 20;
        save.run.unlockedElementals = ["elem-fire"];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      const toggle = page.locator('[data-toggle-ally-auto="elem-fire"]');
      await expect(toggle).toHaveText("Auto : ON");
      await toggle.click();
      await expect(toggle).toHaveText("Auto : OFF");
    });
  });
}
