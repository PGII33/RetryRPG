import { expect, test } from "@playwright/test";
import { getSave, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerProgressionLegacyTests() {
  test.describe("Héritage & Progression historique", () => {
    test("only displays inherited domains above beginner with their best character and effect", async ({ page }) => {
      await startNewRun(page, { name: "Nora" });
      await patchSave(page, save => {
        save.legacy.heritageDomains.sword.lastLevel = 0;
        save.legacy.heritageDomains.mage.lastLevel = 1;
        save.legacy.heritageDomains.mage.lastCharacter = "Mira";
        save.legacy.heritageDomains.mage.permanent = { lifeExpectancy: 1 };
      });
      await page.getByRole("button", { name: "Héritage" }).click();

      await expect(page.locator("#tab-content")).toContainText("Mage");
      await expect(page.locator("#tab-content")).toContainText("Meilleur rang atteint : Apprenti · par Mira");
      await expect(page.locator("#tab-content")).toContainText("Effets : +0.5 ans d'espérance de vie");
      await expect(page.locator("#tab-content")).not.toContainText("Épées");
    });

    test("uses previous best levels for growth experience and life expectancy", async ({ page }) => {
      await startNewRun(page, { name: "Iris" });
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.run.jobId = "farmer";
        save.run.classXP = 0;
        save.run.jobXP = 0;
        save.legacy.heritageDomains.warrior.lastLevel = 1;
        save.legacy.heritageDomains.mage.lastLevel = 2;
        save.legacy.heritageDomains.farmer.lastLevel = 1;
        save.legacy.heritageDomains.merchant.lastLevel = 3;
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await page.locator('[data-action="work"]').click();
      const after = (await getSave(page)).run;

      expect(after.jobXP).toBe(1);
      expect(after.classXP).toBe(0);
      await page.locator('[data-tab="summary"]').click();
      await expect(page.locator("#tab-content")).toContainText("Espérance de vie : 33.5 ans");
      await expect(page.locator("#tab-content")).not.toContainText("Potentiel de classe");
    });

    test("uses the historical class level when gaining class experience", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.run.classXP = 0;
        save.run.learned = ["punch", "mana-sphere"];
        save.run.equippedAttacks = ["punch", "mana-sphere", null, null];
        save.legacy.heritageDomains.mage.lastLevel = 2;
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();
      await page.locator('[data-attack="mana-sphere"]').click();

      const saved = await getSave(page);
      expect(saved.run.classXP).toBe(1.25);
    });

    test("includes primary stats and class/job levels in character history", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.characters = [
          {
            name: "Mira",
            stats: { strength: 7, magic: 4, agility: 5, constitution: 6, knowledge: 3, luck: 2 },
            classId: "warrior",
            jobId: "farmer",
            age: 24,
            classLevel: "Apprenti (8 XP)",
            jobLevel: "Initié (24 XP)"
          }
        ];
      });
      await page.getByRole("button", { name: "Héritage" }).click();
      await expect(page.locator("#tab-content")).toContainText("Mira");
      await expect(page.locator("#tab-content")).toContainText("Force 7");
      await expect(page.locator("#tab-content")).toContainText("Classe : Guerrier (Apprenti (8 XP))");
      await expect(page.locator("#tab-content")).toContainText("Métier : Fermier (Initié (24 XP))");
    });

    test("legacy saves without classHistory remain compatible and preserve existing gear and attacks", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        delete save.run.classHistory;
        save.run.classId = "knight";
        save.run.classXPById = { warrior: 10, knight: 4 };
        save.run.learned = ["punch", "warrior-strike", "knight-slash"];
        save.run.equippedAttacks = ["punch", "warrior-strike", "knight-slash", null];
        save.run.equipment = { main: "warrior-blade" };
        save.run.inventory = { "warrior-blade": 1, "health-potion": 1 };
        save.run.statuses = ["guard"];
      });

      const migrated = (await getSave(page)).run;
      expect(migrated.classHistory).toEqual(expect.arrayContaining(["warrior", "knight"]));
      expect(migrated.equipment.main).toBe("warrior-blade");
      expect(migrated.learned).toEqual(["punch", "warrior-strike", "knight-slash"]);
      expect(migrated.inventory["warrior-blade"]).toBe(1);
    });

    test("grants natural stat bonuses from weapon and affinity skill levels only (#43)", async ({ page }) => {
      await startNewRun(page);
      const diff = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const formulas = await import("/src/formulas.js");
        const before = formulas.totals();

        state.save.run.weaponMastery.sword.xp = 20;
        state.save.run.elementMastery.fire.xp = 20;
        state.save.run.jobId = "farmer";
        state.save.run.jobXP = 20;
        const after = formulas.totals();

        return {
          damageDelta: +(after.damage - before.damage).toFixed(2),
          accuracyDelta: +(after.accuracy - before.accuracy).toFixed(2),
          magicPowerDelta: +(after.magicPower - before.magicPower).toFixed(2),
          fireResDelta: +(after.fireRes - before.fireRes).toFixed(2),
          lifeRegenDelta: +(after.lifeRegen - before.lifeRegen).toFixed(2)
        };
      });

      expect(diff).toEqual({
        damageDelta: 2.4,
        accuracyDelta: 1,
        magicPowerDelta: 3,
        fireResDelta: 3,
        lifeRegenDelta: 0
      });
    });

    test("starts new runs at max(0, bestRank - 3) for weapons and affinities", async ({ page }) => {
      await page.evaluate(async () => {
        const state = await import("/src/state.js");
        state.save.legacy.heritageDomains.sword.lastLevel = 5;
        state.save.legacy.heritageDomains.fire.lastLevel = 4;
        state.save.legacy.heritageDomains.ice.lastLevel = 3;
        state.persist();
      });
      await page.reload();

      await startNewRun(page, { name: "HeritierMaitrise" });

      const run = (await getSave(page)).run;
      expect(run.weaponMastery.sword.xp).toBe(20);
      expect(run.learned).toContain("slash");
      expect(run.elementMastery.fire.xp).toBe(5);
      expect(run.elementMastery.ice.xp).toBe(0);
    });

    test("poison mastery starts at max(0, bestRank - 3) and only counts through its level (#80)", async ({ page }) => {
      const startWithBestRank = async rank => {
        await page.evaluate(async lastLevel => {
          const state = await import("/src/state.js");
          state.setSaveRun(null);
          state.save.legacy.heritageDomains.poisonResistance.lastLevel = lastLevel;
          state.persist();
        }, rank);
        await page.reload();
        await startNewRun(page, { name: "Venimeux" });
        return page.evaluate(async () => {
          const state = await import("/src/state.js");
          const formulas = await import("/src/formulas.js");
          return { xp: state.save.run.techniqueMastery.poisonResistance.xp, poisonRes: formulas.totals().poisonRes };
        });
      };

      expect(await startWithBestRank(3)).toEqual({ xp: 0, poisonRes: 0 });
      expect(await startWithBestRank(5)).toEqual({ xp: 20, poisonRes: 2 }); // Initié

      await page.getByRole("button", { name: "Héritage" }).click();
      const card = page.locator("#tab-content .mastery-card", { hasText: "Maîtrise du poison" });
      await expect(card).toContainText("Niveau de départ : Initié");
    });
  });

  test("applies inherited bonuses from manaHeart, arcaneResonance and timeMastery", async ({ page }) => {
    await page.evaluate(async () => {
      const state = await import("/src/state.js");
      state.save.legacy.heritageDomains.manaHeart.lastLevel = 2;       // +10 PV max
      state.save.legacy.heritageDomains.arcaneResonance.lastLevel = 3; // +3 Puissance magique
      state.save.legacy.heritageDomains.timeMastery.lastLevel = 4;     // +2 ans espérance de vie
      state.persist();
    });
    await page.reload();

    await startNewRun(page, { name: "Archiviste" });

    const metrics = await page.evaluate(async () => {
      const state = await import("/src/state.js");
      const formulas = await import("/src/formulas.js");
      const r = state.save.run;
      const baseMagic = r.stats.magic * 2 + r.stats.knowledge;
      return {
        maxHp: r.maxHp,
        hp: r.hp,
        magicBonus: formulas.totals().magicPower - baseMagic,
        lifeExpectancy: formulas.lifeExpectancy()
      };
    });

    expect(metrics).toEqual({
      maxHp: 110,
      hp: 110,
      magicBonus: 3,
      lifeExpectancy: 32
    });
  });
}
