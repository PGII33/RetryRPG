import { expect, test } from "@playwright/test";
import { disableRandomEvents, getSave, openPanel, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerAllUnlocksTests() {
  test.describe("Déblocage de toutes les classes et métiers", () => {
    test("unlocks gambler after 20 explorations and luckyman at 6 live luck via UI", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.strength = 500;
        save.run.stats.luck = 3;
        save.legacy.heritageDomains.warrior.lastLevel = 20;
      });
      await disableRandomEvents(page);

      let saved = await getSave(page);
      expect(saved.run.explorations).toBe(0);

      for (let i = 0; i < 20; i++) {
        await page.locator("[data-explore-zone]").first().click();
      }

      saved = await getSave(page);
      expect(saved.run.explorations).toBe(20);
      expect(saved.legacy.unlockedJobs).toContain("gambler");
      expect(saved.run.stats.luck).toBeGreaterThanOrEqual(6);
      expect(saved.legacy.unlockedClasses).toContain("luckyman");

      await openPanel(page, "character");
      await expect(page.locator('[data-select-class="luckyman"]')).toBeVisible();
      await expect(page.locator('[data-select-job="gambler"]')).toBeVisible();
    });

test("verifies unlock conditions for all base and hidden classes", async ({ page }) => {
      await startNewRun(page);

      const results = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const actions = await import("/src/actions.js");
        const data = await import("/src/game-data.js");

        const origRandom = Math.random;
        const baseState = () => {
          Math.random = origRandom;
          state.save.legacy.unlockedClasses = ["none"];
          state.save.legacy.primalHeart = false;
          state.save.run.classId = "none";
          state.save.run.classHistory = [];
          state.save.run.inventory = { "health-potion": 1 };
          state.save.run.stats = { strength: 3, magic: 3, agility: 3, constitution: 3, knowledge: 3, luck: 3 };
          state.save.run.maxStats = { ...state.save.run.stats };
          state.save.run.explorations = 0;
          state.save.run.goldSpent = 0;
          state.save.run.discoveredZones = [];
          state.save.run.clearedZones = [];
          state.save.run.itemsFound = 0;
          state.save.run.maxAlliesInWonCombat = 0;
          Object.keys(state.save.run.weaponMastery).forEach(k => (state.save.run.weaponMastery[k].xp = 0));
          Object.keys(state.save.run.elementMastery).forEach(k => (state.save.run.elementMastery[k].xp = 0));
          Object.keys(state.save.run.techniqueMastery).forEach(k => (state.save.run.techniqueMastery[k].xp = 0));
        };

        const cfg = data.GAME_CONFIG;
        const scenarios = [
          { id: "warrior", setup: () => { state.save.run.stats.strength = cfg.STAT_UNLOCK; state.save.run.maxStats.strength = cfg.STAT_UNLOCK; } },
          { id: "guardian", setup: () => { state.save.run.stats.constitution = cfg.STAT_UNLOCK; state.save.run.maxStats.constitution = cfg.STAT_UNLOCK; } },
          { id: "mage", setup: () => { state.save.run.stats.magic = cfg.STAT_UNLOCK; state.save.run.maxStats.magic = cfg.STAT_UNLOCK; } },
          { id: "savant", setup: () => { state.save.run.stats.knowledge = cfg.STAT_UNLOCK; state.save.run.maxStats.knowledge = cfg.STAT_UNLOCK; } },
          { id: "ranger", setup: () => { state.save.run.stats.agility = cfg.STAT_UNLOCK; state.save.run.maxStats.agility = cfg.STAT_UNLOCK; } },
          {
            id: "luckyman",
            setupBefore: () => { state.save.run.maxStats.luck = cfg.STAT_UNLOCK; state.save.run.stats.luck = 3; },
            setup: () => { state.save.run.stats.luck = cfg.STAT_UNLOCK; }
          },
          { id: "knight", wrongClass: "mage", setup: () => { state.save.run.classId = "warrior"; state.save.run.weaponMastery.sword.xp = cfg.EXP_UNLOCK; } },
          { id: "lancer", wrongClass: "mage", setup: () => { state.save.run.classId = "warrior"; state.save.run.weaponMastery.spear.xp = cfg.EXP_UNLOCK; } },
          { id: "hammerer", wrongClass: "mage", setup: () => { state.save.run.classId = "warrior"; state.save.run.weaponMastery.hammer.xp = cfg.EXP_UNLOCK; } },
          { id: "reaver", wrongClass: "mage", setup: () => { state.save.run.classId = "warrior"; state.save.run.weaponMastery.axe.xp = cfg.EXP_UNLOCK; } },
          {
            id: "bloodBerserker",
            wrongClass: "mage",
            setup: () => {
              state.save.run.classId = "warrior";
              state.save.run.inventory["blood-chalice"] = 1;
            },
            trigger: () => {
              actions.useItem("blood-chalice");
            }
          },
          {
            id: "dragonSlayer",
            wrongClass: "mage",
            setup: () => {
              state.save.run.classId = "warrior";
              state.save.run.inventory["dragon-scale"] = 1;
            },
            trigger: () => {
              actions.useItem("dragon-scale");
            }
          },
          { id: "colossus", wrongClass: "mage", setup: () => { state.save.run.classId = "guardian"; state.save.run.weaponMastery.unarmed.xp = cfg.EXP_UNLOCK; } },
          {
            id: "citadel",
            wrongClass: "mage",
            setup: () => {
              state.save.run.classId = "guardian";
              state.save.run.inventory["golem-core"] = 1;
            },
            trigger: () => {
              actions.useItem("golem-core");
            }
          },
          { id: "monk", wrongClass: "mage", setup: () => { state.save.run.classId = "guardian"; state.save.run.techniqueMastery.concentration = { xp: data.MASTERY_XP[2] }; } },
          { id: "fireMage", wrongClass: "warrior", setup: () => { state.save.run.classId = "mage"; state.save.run.elementMastery.fire.xp = cfg.EXP_UNLOCK; } },
          { id: "iceMage", wrongClass: "warrior", setup: () => { state.save.run.classId = "mage"; state.save.run.elementMastery.ice.xp = cfg.EXP_UNLOCK; } },
          { id: "windMage", wrongClass: "warrior", setup: () => { state.save.run.classId = "mage"; state.save.run.elementMastery.wind.xp = cfg.EXP_UNLOCK; } },
          { id: "earthMage", wrongClass: "warrior", setup: () => { state.save.run.classId = "mage"; state.save.run.elementMastery.earth.xp = cfg.EXP_UNLOCK; } },
          { id: "darkMage", wrongClass: "warrior", setup: () => { state.save.run.classId = "mage"; state.save.run.elementMastery.darkness.xp = cfg.EXP_UNLOCK; } },
          {
            id: "chronomancer",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "mage";
              state.save.run.inventory["hourglass-eternity"] = 1;
            },
            trigger: () => {
              actions.useItem("hourglass-eternity");
            }
          },
          { id: "evoker", wrongClass: "warrior", setup: () => { state.save.run.classId = "mage"; state.save.run.weaponMastery.catalyst.xp = cfg.EXP_UNLOCK; } },
          {
            id: "primordial",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "mage";
              state.save.run.inventory["primal-heart"] = 1;
            },
            trigger: () => {
              actions.useItem("primal-heart");
            }
          },
          {
            id: "archivist",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "savant";
              state.save.run.techniqueMastery.manaExpansion.xp = data.MASTERY_XP[2];
            }
          },
          {
            id: "strategist",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "savant";
              state.save.run.maxAlliesInWonCombat = 2;
            }
          },
          { id: "engineer", wrongClass: "warrior", setup: () => { state.save.run.classId = "savant"; state.save.run.materials = cfg.JOB_RESOURCE_UNLOCK; } },
          { id: "archer", wrongClass: "warrior", setup: () => { state.save.run.classId = "ranger"; state.save.run.weaponMastery.bow.xp = cfg.EXP_UNLOCK; } },
          { id: "rogue", wrongClass: "warrior", setup: () => { state.save.run.classId = "ranger"; state.save.run.weaponMastery.dagger.xp = cfg.EXP_UNLOCK; } },
          {
            id: "relicHunter",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "ranger";
              state.save.run.discoveredZones = ["forest", "ruins", "canyon", "crypt", "catacombs"];
              state.save.run.itemsFound = 8;
            }
          },
          {
            id: "venomancer",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "ranger";
              state.save.run.techniqueMastery.poisonResistance.xp = data.MASTERY_XP[1];
            }
          },
          { id: "richman", wrongClass: "warrior", setup: () => { state.save.run.classId = "luckyman"; state.save.run.goldSpent = cfg.GOLD_SPENT_UNLOCK; } },
          { id: "fateProdigy", wrongClass: "warrior", setup: () => { state.save.run.classId = "luckyman"; state.save.run.clearedZones = ["catacombs"]; } },
          {
            id: "fortuneOracle",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "luckyman";
              state.save.run.inventory["destiny-coin"] = 1;
              Math.random = () => 0.1;
            },
            trigger: () => {
              actions.useItem("destiny-coin");
            }
          },
          {
            id: "chaosHarlequin",
            wrongClass: "warrior",
            setup: () => {
              state.save.run.classId = "luckyman";
              state.save.run.inventory["destiny-coin"] = 1;
              Math.random = () => 0.9;
            },
            trigger: () => {
              actions.useItem("destiny-coin");
            }
          }
        ];

        const allClassIds = Object.keys(data.CLASSES).filter(id => id !== "none");
        const report = [];

        try {
        for (const sc of scenarios) {
          baseState();
          if (sc.setupBefore) sc.setupBefore();
          actions.unlockChecks();
          const unlockedBefore = state.save.legacy.unlockedClasses.includes(sc.id);

          let unlockedBeforeTrigger = false;
          if (sc.trigger) {
            baseState();
            sc.setup();
            actions.unlockChecks();
            unlockedBeforeTrigger = state.save.legacy.unlockedClasses.includes(sc.id);
          }

          let blockedWithWrongParent = true;
          if (sc.wrongClass) {
            baseState();
            sc.setup();
            state.save.run.classId = sc.wrongClass;
            if (sc.trigger) sc.trigger();
            actions.unlockChecks();
            blockedWithWrongParent = !state.save.legacy.unlockedClasses.includes(sc.id);
          }

          baseState();
          sc.setup();
          if (sc.trigger) sc.trigger();
          actions.unlockChecks();
          const unlockedAfter = state.save.legacy.unlockedClasses.includes(sc.id);

          report.push({
            id: sc.id,
            unlockedBefore: unlockedBefore || unlockedBeforeTrigger,
            blockedWithWrongParent,
            unlockedAfter,
            unlockFn: data.CLASSES[sc.id]?.unlock?.toString()
          });
        }
        } finally {
          Math.random = origRandom;
        }

        return {
          coveredCount: scenarios.length,
          totalCount: allClassIds.length,
          report
        };
      });

      expect(results.coveredCount).toBe(results.totalCount);
      for (const entry of results.report) {
        expect(entry.unlockedBefore, `${entry.id} should stay locked until requirements are used/met (${entry.unlockFn})`).toBe(false);
        expect(entry.blockedWithWrongParent, `${entry.id} should require parent class (${entry.unlockFn})`).toBe(true);
        expect(entry.unlockedAfter, `${entry.id} should unlock when requirements are met (${entry.unlockFn})`).toBe(true);
      }
    });

    test("verifies unlock conditions for all jobs", async ({ page }) => {
      await startNewRun(page);

      const results = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const actions = await import("/src/actions.js");
        const data = await import("/src/game-data.js");

        const origRandom = Math.random;
        const baseState = () => {
          Math.random = origRandom;
          state.save.legacy.unlockedJobs = ["none"];
          state.save.legacy.goldEarned = 0;
          state.save.run.stats = { strength: 3, magic: 3, agility: 3, constitution: 3, knowledge: 3, luck: 3 };
          state.save.run.maxStats = { ...state.save.run.stats };
          state.save.run.explorations = 0;
          state.save.run.workActions = 0;
          state.save.run.studyActions = 0;
          state.save.run.materials = 0;
          state.save.run.ingredients = 0;
        };

        const cfg = data.GAME_CONFIG;
        const scenarios = [
          { id: "farmer", setup: () => { state.save.run.workActions = cfg.JOB_ACTION_UNLOCK; } },
          { id: "merchant", setup: () => { state.save.legacy.goldEarned = 200; } },
          { id: "gambler", setup: () => { state.save.run.explorations = cfg.EXPLORE_UNLOCK; } },
          { id: "scholar", setup: () => { state.save.run.studyActions = cfg.JOB_ACTION_UNLOCK; } },
          { id: "blacksmith", setup: () => { state.save.run.materials = cfg.JOB_RESOURCE_UNLOCK; } },
          { id: "alchemist", setup: () => { state.save.run.ingredients = cfg.JOB_RESOURCE_UNLOCK; } }
        ];

        const allJobIds = Object.keys(data.JOBS).filter(id => id !== "none");
        const report = [];

        for (const sc of scenarios) {
          baseState();
          actions.unlockChecks();
          const unlockedBefore = state.save.legacy.unlockedJobs.includes(sc.id);

          sc.setup();
          actions.unlockChecks();
          const unlockedAfter = state.save.legacy.unlockedJobs.includes(sc.id);
          report.push({
            id: sc.id,
            unlockedBefore,
            unlockedAfter,
            unlockFn: data.JOBS[sc.id]?.unlock?.toString()
          });
        }

        return {
          coveredCount: scenarios.length,
          totalCount: allJobIds.length,
          report
        };
      });

      expect(results.coveredCount).toBe(results.totalCount);
      for (const entry of results.report) {
        expect(entry.unlockedBefore, `${entry.id} should start locked`).toBe(false);
        expect(entry.unlockedAfter, `${entry.id} should unlock when requirements are met (${entry.unlockFn})`).toBe(true);
      }
    });
  });
}
