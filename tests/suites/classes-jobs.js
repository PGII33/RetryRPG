import { expect, test } from "@playwright/test";
import { getSave, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerClassesJobsTests() {
  test.describe("Classes, Évolutions & Métiers", () => {
    test("evolves a mage into an unlocked fire mage", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.run.elementMastery.fire.xp = 8;
        save.legacy.unlockedClasses.push("fireMage");
      });
      await page.getByRole("button", { name: "Classes / métiers" }).click();
      await page.locator('[data-select-class="fireMage"]').click();

      const saved = await getSave(page);
      expect(saved.run.classId).toBe("fireMage");
      expect(saved.run.learned).toContain("fire-sphere");
      expect(saved.run.equippedAttacks).toContain("fire-sphere");
    });

    test("keeps wind and earth mages as mage evolutions", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.legacy.unlockedClasses.push("mage", "windMage", "earthMage");
      });
      await page.getByRole("button", { name: "Classes / métiers" }).click();
      await page.locator('[data-select-class="windMage"]').click();
      await page.getByRole("button", { name: "Classes / métiers" }).click();

      await expect(page.locator('[data-select-class="earthMage"]')).toHaveCount(0);
    });

    test("enforces parent class prerequisites for classUnlock items and ignores classWeapon for evolution", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run = {
          ...save.run,
          classId: "none",
          stats: { ...save.run.stats, magic: 10 },
          inventory: {
            "primal-heart": 1,
            "flame-scepter": 1
          },
          equipment: {}
        };
      });

      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();

      const blockedBtn = page.getByRole("button", { name: "Prérequis : Mage" });
      await expect(blockedBtn).toBeVisible();
      await expect(blockedBtn).toBeDisabled();
      await expect(page.getByRole("button", { name: "Évoluer vers Mage de feu" })).toHaveCount(0);

      await patchSave(page, save => {
        save.run.classId = "mage";
      });
      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
      await page.getByRole("button", { name: "Utiliser" }).click();

      const saved = await getSave(page);
      expect(saved.run.classId).toBe("primordial");
    });

    test("shows unlocked jobs as selectable options during a run", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.unlockedJobs.push("farmer");
      });
      await page.getByRole("button", { name: "Classes / métiers" }).click();
      await expect(page.locator('[data-select-job="farmer"]')).toHaveCount(1);
      await page.locator('[data-select-job="farmer"]').click();

      const saved = await getSave(page);
      expect(saved.run.jobId).toBe("farmer");
    });

    test("each created class receives and auto-equips its starting equipment without duplicating on reload", async ({ page }) => {
      const withStarter = [
        { classId: "lancer", itemId: "wooden-spear", slot: "main" },
        { classId: "reaver", itemId: "wood-axe", slot: "main" },
        { classId: "hammerer", itemId: "mallet-hammer", slot: "main" },
        { classId: "archer", itemId: "short-bow", slot: "main" },
        { classId: "rogue", itemId: "iron-dagger", slot: "main" },
        { classId: "evoker", itemId: "oak-staff", slot: "main" }
      ];
      const withoutStarter = ["mage", "fireMage", "iceMage", "windMage", "earthMage", "primordial"];

      for (const c of withStarter) {
        await patchSave(
          page,
          (save, id) => {
            save.run = null;
            if (!save.legacy.unlockedClasses.includes(id)) save.legacy.unlockedClasses.push(id);
          },
          c.classId
        );
        await startNewRun(page, { classId: c.classId });

        const createdRun = (await getSave(page)).run;
        expect(createdRun.inventory[c.itemId]).toBe(1);
        expect(createdRun.equipment[c.slot]).toBe(c.itemId);

        await page.reload();
        const afterReload = (await getSave(page)).run;
        expect(afterReload.inventory[c.itemId]).toBe(1);
        expect(afterReload.equipment[c.slot]).toBe(c.itemId);
      }

      for (const classId of withoutStarter) {
        await patchSave(
          page,
          (save, id) => {
            save.run = null;
            if (!save.legacy.unlockedClasses.includes(id)) save.legacy.unlockedClasses.push(id);
          },
          classId
        );
        await startNewRun(page, { classId });

        const createdRun = (await getSave(page)).run;
        expect(createdRun.equipment.main).toBeUndefined();
        expect(Object.keys(createdRun.inventory)).toEqual(["health-potion"]);
      }
    });

    test("class evolution preserves parent attacks and direct advanced class creation inherit parent attacks", async ({ page }) => {
      await patchSave(page, save => {
        save.legacy.unlockedClasses.push("mage", "fireMage");
      });
      await startNewRun(page, { classId: "fireMage" });

      const directFireMage = (await getSave(page)).run;
      expect(directFireMage.classId).toBe("fireMage");
      expect(directFireMage.classHistory).toEqual(["mage", "fireMage"]);
      expect(directFireMage.learned).toContain("punch");
      expect(directFireMage.learned).toContain("fire-sphere");
      expect(directFireMage.learned).toContain("mana-sphere");

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();
      await expect(page.locator('[data-attack="mana-sphere"]')).toBeVisible();
      await expect(page.locator('[data-attack="fire-sphere"]')).toBeVisible();

      await patchSave(page, save => {
        save.run = null;
      });
      await startNewRun(page, { classId: "mage" });
      await page.getByRole("button", { name: "Classes / métiers" }).click();
      await page.locator('[data-select-class="fireMage"]').click();

      const evolvedFireMage = (await getSave(page)).run;
      expect(evolvedFireMage.classId).toBe("fireMage");
      expect(evolvedFireMage.classHistory).toEqual(["mage", "fireMage"]);
      expect(evolvedFireMage.learned).toContain("punch");
      expect(evolvedFireMage.learned).toContain("mana-sphere");
      expect(evolvedFireMage.learned).toContain("fire-sphere");
      expect(evolvedFireMage.equipment.main).toBeUndefined();
      expect(new Set(evolvedFireMage.learned).size).toBe(evolvedFireMage.learned.length);

      await page.reload();
      const afterReload = (await getSave(page)).run;
      expect(afterReload.classHistory).toEqual(["mage", "fireMage"]);
      expect(afterReload.learned).toEqual(evolvedFireMage.learned);
      expect(afterReload.equipment.main).toBeUndefined();
    });
  });
}