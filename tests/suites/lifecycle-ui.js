import { expect, test } from "@playwright/test";
import { endLife, getSave, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerLifecycleUiTests() {
  test.describe("Cycle de vie & Interface", () => {
    test("loads the creation screen without runtime errors", async ({ page }) => {
      const pageErrors = [];
      page.on("pageerror", error => pageErrors.push(error.message));

      await page.reload();

      await expect(page.locator("#create-screen")).toBeVisible();
      await expect(page.locator("#class-options input")).toHaveCount(7);
      await expect(page.locator("#job-options input")).toHaveCount(7);
      expect(pageErrors).toEqual([]);
    });

    test("creates a life and persists the selected character", async ({ page }) => {
      await startNewRun(page, { name: "Mira", classId: "none", jobId: "none" });

      await expect(page.locator("#game-screen")).toBeVisible();
      await expect(page.locator("#tab-content")).toContainText("Mira");

      const saved = await getSave(page);
      expect(saved.run).toMatchObject({ name: "Mira", age: 16, classId: "none", jobId: "none" });
    });

test("turns Terminer sa vie into a voluntary death and shows life summary screen", async ({ page }) => {
      await startNewRun(page, { name: "Mira" });
      await endLife(page);

      await expect(page.locator("#death-screen")).toBeVisible();
      await expect(page.locator("#death-screen")).toContainText("Suicide");
      await expect(page.locator("#death-screen")).toContainText("Mira");

      await page.getByRole("button", { name: "Passer à la vie suivante" }).click();
      await expect(page.locator("#create-screen")).toBeVisible();

      const saved = await getSave(page);
      expect(saved.run).toBeNull();
      expect(saved.legacy.deaths).toBe(1);
      expect(saved.legacy.characters[0]).toMatchObject({
        name: "Mira",
        causeCategory: "Suicide",
        reason: "Personnage tué volontairement pour commencer une nouvelle vie."
      });
    });

    test("counts voluntary deaths as abandoned lives, including those of older saves (#64)", async ({ page }) => {
      const history = page.locator("#legacy-preview");
      await startNewRun(page, { name: "Mira" });
      await endLife(page);
      await page.getByRole("button", { name: "Passer à la vie suivante" }).click();
      await expect(history).toContainText("1 mort(s), 1 vie(s) abandonnée(s)");

      await patchSave(page, save => {
        const [mira] = save.legacy.characters;
        const { causeCategory, ...older } = mira; // Fiches antérieures à la catégorie de décès
        const fallen = { ...mira, causeCategory: "Combat", reason: "Vos blessures de combat sont mortelles." };
        save.legacy.characters = [mira, older, fallen];
        save.legacy.deaths = 3;
        save.legacy.abandoned = 0;
      });
      await expect(history).toContainText("3 mort(s), 2 vie(s) abandonnée(s)");
    });

    test("rounds displayed floating-point values to two decimals", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.magic = 3.125;
        save.run.jobXP = 2.345;
      });

      await expect(page.locator("#tab-content")).toContainText("3.13");
      await expect(page.locator("#tab-content")).toContainText("2.35 XP");
      await expect(page.locator("#tab-content")).not.toContainText("3.125");
    });

    test("uses a random name when the name is empty and shows the complete summary", async ({ page }) => {
      await startNewRun(page);

      const saved = await getSave(page);
      expect(saved.run.name).toMatch(/^[A-Za-zÀ-ÿ-]+$/);
      await expect(page.locator("#tab-content")).toContainText("Classe : Sans classe");
      await expect(page.locator("#tab-content")).toContainText("Métier : Sans métier");
      await expect(page.locator("#tab-content")).toContainText("PV");
      await expect(page.locator("#tab-content")).toContainText("Mana");
      await expect(page.locator("#event-log")).toContainText("Naissance");
    });

    test("shows equipment stat contributions separately in the summary", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.luck = 3;
        save.run.equipment.accessory1 = "luck-charm";
      });

      await expect(page.locator("#tab-content")).toContainText("Chance 5 (2)");
    });

    test("initializes mana at maximum and allows stats above twenty", async ({ page }) => {
      await startNewRun(page);
      const initial = (await getSave(page)).run;
      expect(initial.mana).toBe(25 + initial.stats.magic * 4 + initial.stats.knowledge * 2);

      await patchSave(page, save => {
        save.run.stats.strength = 20;
      });
      await page.evaluate(() => {
        Math.random = () => 0.99;
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Entraînement" }).click();
      await page.locator('[data-action="train:physical"]').click();

      const after = (await getSave(page)).run;
      expect(after.stats.strength).toBeGreaterThan(20);
    });

    test("shows the life journal in summary instead of inherited passives", async ({ page }) => {
      await startNewRun(page);
      await expect(page.locator("#tab-content")).not.toContainText("Passifs hérités");
      await expect(page.locator("#tab-content")).toContainText("Journal de vie");
      await expect(page.locator("#summary-event-log")).toContainText("Naissance");
    });

    test("an action advances the age and writes to the life log", async ({ page }) => {
      await startNewRun(page, { name: "Nora" });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.locator('[data-action="study:general"]').click();

      await expect(page.locator("#event-log")).toContainText("Étude accomplie");
      const saved = await getSave(page);
      expect(saved.run.age).toBe(17);
    });

    test("restores an existing life after a reload", async ({ page }) => {
      await startNewRun(page, { name: "Iris" });
      await page.reload();

      await expect(page.locator("#game-screen")).toBeVisible();
      await expect(page.locator("#tab-content")).toContainText("Iris");
      await expect(page.locator("#event-log")).toContainText("Naissance");
    });
  });

  test("spawns a new character with current mana equal to effective maxMana", async ({ page }) => {
      await page.evaluate(async () => {
        const state = await import("/src/state.js");
        state.save.legacy.unlockedClasses = ["none", "mage"];
        state.save.legacy.heritageDomains.manaExpansion.lastLevel = 2; // +20 maxMana permanent
        state.persist();
      });
      await page.reload();

      await startNewRun(page, { classId: "mage" });

      const spawnState = await page.evaluate(async () => {
        const formulas = await import("/src/formulas.js");
        const state = await import("/src/state.js");
        return {
          mana: state.save.run.mana,
          maxMana: formulas.totals().maxMana
        };
      });

      expect(spawnState.mana).toBe(spawnState.maxMana);
    });

    test("formats large gold amounts readably across summary, market and death screen", async ({ page }) => {
  await startNewRun(page, { name: "Cresus" });
  await patchSave(page, save => {
    save.run.gold = 1250000;
    save.run.goldSpent = 45800;
  });

  await expect(page.locator("#tab-content")).toContainText("Or en poche : 1.25 M po");
  await expect(page.locator("#tab-content")).toContainText("Or dépensé/perdu : 45 800 po");

  await page.getByRole("button", { name: "Commerce" }).click();
  await expect(page.locator("#tab-content")).toContainText("Or en poche : 1.25 M po");

  await endLife(page);
  await expect(page.locator("#death-screen")).toContainText("1.25 M po en poche");
  await expect(page.locator("#death-screen")).toContainText("45 800 po dépensées ou perdues");
});

test("shows equipped item stat bonuses on death screen and legacy character history", async ({ page }) => {
  await startNewRun(page, { name: "Valen" });
  await patchSave(page, save => {
    save.run.stats.luck = 3;
    save.run.stats.strength = 4;
    save.run.inventory["luck-charm"] = 1;
    save.run.equipment.accessory1 = "luck-charm";
  });

  await endLife(page);

  await expect(page.locator("#death-screen")).toContainText("Chance");
  await expect(page.locator("#death-screen")).toContainText("5 (2)");

  await page.getByRole("button", { name: "Passer à la vie suivante" }).click();
  await expect(page.locator("#legacy-preview")).toContainText("Valen");
  await expect(page.locator("#legacy-preview")).toContainText("Chance 5 (2)");
});
}
