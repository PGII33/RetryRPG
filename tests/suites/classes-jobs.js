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
      test.slow(); // Recharge la page pour chaque classe : trop long pour le délai standard sur une machine chargée.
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

    test("destiny-coin is shop-only, requires luckyman, flips 50/50 between fortuneOracle and chaosHarlequin, and triggers their combat mechanics", async ({ page }) => {
      await startNewRun(page);

      const shopCheck = await page.evaluate(async () => {
        const data = await import("/src/game-data.js");
        const econ = await import("/src/economy.js");
        const inShop = econ.eligibleShopItems().some(i => i.id === "destiny-coin");
        const inZones = data.ZONES.some(z => (z.reward || []).includes("destiny-coin"));
        return { inShop, inZones };
      });
      expect(shopCheck.inShop).toBe(true);
      expect(shopCheck.inZones).toBe(false);

      await patchSave(page, save => {
        save.run.classId = "warrior";
        save.run.inventory["destiny-coin"] = 1;
      });
      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
      await expect(page.getByRole("button", { name: "Prérequis : Fortuneur" })).toBeDisabled();

      // Heads -> fortuneOracle
      await patchSave(page, save => {
        save.run.classId = "luckyman";
        save.run.stats.luck = 10;
        save.run.inventory["destiny-coin"] = 1;
      });
      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
      await page.evaluate(() => { Math.random = () => 0.1; });
      await page.locator('[data-use="destiny-coin"]').click();

      let saved = await getSave(page);
      expect(saved.run.classId).toBe("fortuneOracle");
      expect(saved.run.inventory["destiny-coin"]).toBeUndefined();
      expect(saved.legacy.unlockedClasses).toContain("fortuneOracle");
      expect(saved.run.log.some(l => l.includes("Lancer de la Pièce du Destin : PILE ! La fortune vous sourit."))).toBe(true);

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();
      const goldBefore = (await getSave(page)).run.gold;
      await page.evaluate(async () => {
        Math.random = () => 0.1;
        const state = await import("/src/state.js");
        state.combat.stepDelayMs = 0;
        state.combat.enemies[0].hp = 400;
        state.combat.enemies[0].maxHp = 400;
      });
      await page.locator('[data-attack="golden-verdict"]').click();
      const goldAfter = (await getSave(page)).run.gold;
      expect(goldAfter).toBeGreaterThan(goldBefore);

      // Tails -> chaosHarlequin
      await patchSave(page, save => {
        save.run = null;
      });
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "luckyman";
        save.run.stats.luck = 10;
        save.run.inventory["destiny-coin"] = 1;
      });
      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
      await page.evaluate(() => { Math.random = () => 0.9; });
      await page.locator('[data-use="destiny-coin"]').click();

      saved = await getSave(page);
      expect(saved.run.classId).toBe("chaosHarlequin");
      expect(saved.legacy.unlockedClasses).toContain("chaosHarlequin");
      expect(saved.run.log.some(l => l.includes("Lancer de la Pièce du Destin : FACE ! Le chaos s'empare de votre destin."))).toBe(true);

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();
      const chaosResult = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const data = await import("/src/game-data.js");
        const combatMod = await import("/src/combat.js");
        state.combat.stepDelayMs = 0;
        const e = state.combat.enemies[0];
        e.hp = 500;
        e.maxHp = 500;
        const ally = state.combat.allies[0];
        const toss = data.ATTACKS.find(a => a.id === "chaos-toss");
        const ctx = combatMod.computeAttackStatsForAlly(ally, toss);

        Math.random = () => 0.0;
        const lowHit = combatMod.calculateAllyDamage(ally, e, toss, ctx, state.save.run);
        Math.random = () => 0.99;
        const highHit = combatMod.calculateAllyDamage(ally, e, toss, ctx, state.save.run);
        Math.random = () => 0.5;
        combatMod.executeAllyAttack(0, toss, 0);
        return {
          lowNotes: lowHit.notes,
          highNotes: highHit.notes,
          lowDmg: lowHit.damage,
          highDmg: highHit.damage,
          statuses: e.statuses.map(s => s.id),
          allowedStatuses: toss.randomStatus
        };
      });
      expect(chaosResult.highDmg).toBeGreaterThan(chaosResult.lowDmg);
      expect(chaosResult.statuses.length).toBeGreaterThanOrEqual(1);
      expect(chaosResult.allowedStatuses).toContain(chaosResult.statuses[0]);
    });

  async function runUnlockChecksAndPersist(page) {
  await page.evaluate(async () => {
    const { unlockChecks } = await import("/src/actions.js");
    const { persist } = await import("/src/state.js");
    unlockChecks();
    persist();
  });
}

test("guardian unlocks at 6 constitution, unarmed training is always open, and punch uses unarmed mastery", async ({ page }) => {
  await startNewRun(page);
  await patchSave(page, save => {
    save.run.maxStats.constitution = 6;
    save.run.equipment = {};
    save.run.inventory = {};
    save.run.weaponMastery.unarmed.xp = 0;
  });
  await runUnlockChecksAndPersist(page);
  expect((await getSave(page)).legacy.unlockedClasses).toContain("guardian");

  const trainingCheck = await page.evaluate(async () => {
    const acts = await import("/src/activities.js");
    const data = await import("/src/game-data.js");
    return {
      hasUnarmedTrain: acts.availableTraining().some(t => t.weapon === "unarmed"),
      punchWeapon: data.ATTACKS.find(a => a.id === "punch")?.weapon
    };
  });
  expect(trainingCheck).toEqual({ hasUnarmedTrain: true, punchWeapon: "unarmed" });

  await page.getByRole("button", { name: "Combat", exact: true }).click();
  await page.evaluate(() => { Math.random = () => 0.5; });
  await page.locator("[data-combat-zone]").first().click();
  await expect(page.locator('[data-attack="punch"]')).toBeEnabled();
  await page.locator('[data-attack="punch"]').click();
  await expect.poll(async () => (await getSave(page)).run?.weaponMastery.unarmed.xp || 0).toBeGreaterThan(0);
});

test("colossus unlocks with 20 unarmed XP and adds bluntRes; citadel drops in mines/cavern and triggers guard-amplified thorns", async ({ page }) => {
  await startNewRun(page);
  await patchSave(page, save => {
    save.legacy.unlockedClasses = ["none", "guardian"];
    save.run.classId = "guardian";
    save.run.classHistory = ["guardian"];
    save.run.weaponMastery.unarmed.xp = 20;
    save.run.inventory["golem-core"] = 1;
  });
  await runUnlockChecksAndPersist(page);
  expect((await getSave(page)).legacy.unlockedClasses).toContain("colossus");

  const mechanics = await page.evaluate(async () => {
    const state = await import("/src/state.js");
    const data = await import("/src/game-data.js");
    const acts = await import("/src/activities.js");
    const formulas = await import("/src/formulas.js");
    const dmg = await import("/src/combat-damage.js");
    const baseBlunt = formulas.totals().bluntRes || 0;
    state.save.run.classHistory = ["guardian", "colossus"];
    const colossusBlunt = formulas.totals().bluntRes || 0;

    const core = data.ITEMS.find(i => i.id === "golem-core");
    const canUseCore = acts.canUseClassItem(core);
    const minesHasCore = data.ZONES.find(z => z.id === "mines")?.reward.includes("golem-core");
    const cavernHasCore = data.ZONES.find(z => z.id === "cavern")?.reward.includes("golem-core");

    state.save.run.classHistory = ["guardian", "citadel"];
    const ally = { isPlayer: true, statuses: [] };
    const normalThorns = dmg.calculateCitadelThorns(ally, false, state.save.run);
    const guardThorns = dmg.calculateCitadelThorns(ally, true, state.save.run);
    return { bluntDelta: colossusBlunt - baseBlunt, canUseCore, minesHasCore, cavernHasCore, normalThorns, guardThorns };
  });
  expect(mechanics.bluntDelta).toBe(10);
  expect(mechanics.canUseCore).toBe(true);
  expect(mechanics.minesHasCore).toBe(true);
  expect(mechanics.cavernHasCore).toBe(true);
  expect(mechanics.normalThorns).toBeGreaterThan(0);
  expect(mechanics.guardThorns).toBeGreaterThan(mechanics.normalThorns);
});

test("savant unlocks at 6 knowledge and gains access to mana study", async ({ page }) => {
  await startNewRun(page);
  await patchSave(page, save => {
    save.run.maxStats.knowledge = 6;
    save.run.classId = "savant";
    save.run.classHistory = ["savant"];
  });
  await runUnlockChecksAndPersist(page);
  expect((await getSave(page)).legacy.unlockedClasses).toContain("savant");

  const studyIds = await page.evaluate(async () =>
    (await import("/src/activities.js")).availableStudies().map(s => s.id)
  );
  expect(studyIds).toContain("mana");
  expect(studyIds).not.toContain("element-fire");
});

test("archivist unlocks at archive rank Initié and scales damage cumulatively with archive mastery levels", async ({ page }) => {
  await startNewRun(page);
  await patchSave(page, save => {
    save.legacy.unlockedClasses = ["none", "savant"];
    save.run.classId = "savant";
    save.run.classHistory = ["savant"];
    save.run.techniqueMastery.concentration.xp = 20;
  });
  await runUnlockChecksAndPersist(page);
  expect((await getSave(page)).legacy.unlockedClasses).not.toContain("archivist");

  await patchSave(page, save => {
    save.run.techniqueMastery.manaExpansion.xp = 20;
    save.run.techniqueMastery.manaHeart.xp = 5;
  });
  await runUnlockChecksAndPersist(page);
  expect((await getSave(page)).legacy.unlockedClasses).toContain("archivist");

  const scaling = await page.evaluate(async () => {
    const state = await import("/src/state.js");
    const prog = await import("/src/progression.js");
    const data = await import("/src/game-data.js");
    const atk = data.ATTACKS.find(a => a.id === "archivist-tome");
    const totalLvl = prog.archiveMasteryTotalLevel(state.save.run);
    const p1 = prog.effectiveAttackPower(state.save.run, atk, {}, 30);
    state.save.run.techniqueMastery.arcaneResonance.xp = 20;
    const p2 = prog.effectiveAttackPower(state.save.run, atk, {}, 30);
    return { totalLvl, delta: p2 - p1 };
  });
  expect(scaling.totalLvl).toBe(3);
  expect(scaling.delta).toBe(8);
});

test("strategist unlocks only after winning with >= 2 active non-player allies and discounts costs consistently", async ({ page }) => {
  await startNewRun(page);

  const setupAllies = () =>
    page.evaluate(async () => {
      const data = await import("/src/game-data.js");
      const state = await import("/src/state.js");
      const ui = await import("/src/ui.js");
      const compId = data.COMPANIONS[0]?.id;
      const elem = data.ELEMENTALS[0];
      if (!compId || !elem) throw new Error("Compagnon ou élémentaire manquant dans game-data.js");
      state.save.legacy.unlockedClasses = ["none", "savant"];
      state.save.run.classId = "savant";
      state.save.run.classHistory = ["savant"];
      state.save.run.unlockedCompanions = [compId];
      state.save.run.selectedCompanions = [compId];
      state.save.run.unlockedElementals = [elem.id];
      state.save.run.selectedElementals = [elem.id];
      state.save.run.elementMastery[elem.element].xp = 5;
      state.save.run.allyAutoModes = { player: false, [compId]: false, [elem.id]: false };
      state.save.run.gold = 200;
      state.save.run.mana = 100;
      state.persist();
      ui.renderGame();
      return { compId, elemId: elem.id };
    });

  await setupAllies();
  await page.getByRole("button", { name: "Combat", exact: true }).click();
  await page.locator('[data-combat-zone="forest"]').click();
  expect((await getSave(page)).legacy.unlockedClasses).not.toContain("strategist");

  // Défaite : la run est terminée (run === null) et Stratège reste verrouillé
  await page.evaluate(async () => {
    const combatMod = await import("/src/combat.js");
    combatMod.finishCombat(false);
  });
  const afterDefeat = await getSave(page);
  expect(afterDefeat.run).toBeNull();
  expect(afterDefeat.legacy.unlockedClasses).not.toContain("strategist");

  // Nouvelle run pour tester la victoire avec >= 2 alliés actifs
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  await startNewRun(page);
  const { compId, elemId } = await setupAllies();
  await page.getByRole("button", { name: "Combat", exact: true }).click();
  await page.locator('[data-combat-zone="forest"]').click();
  await page.evaluate(async () => {
    const combatMod = await import("/src/combat.js");
    combatMod.finishCombat(true);
  });
  const afterWin = await getSave(page);
  expect(afterWin.run.maxAlliesInWonCombat).toBeGreaterThanOrEqual(2);
  expect(afterWin.legacy.unlockedClasses).toContain("strategist");

  await patchSave(page, save => {
    save.run.classId = "strategist";
    save.run.classHistory = ["savant", "strategist"];
    save.run.gold = 200;
    save.run.mana = 100;
  });
  const check = await page.evaluate(async ({ cId, eId }) => {
    const data = await import("/src/game-data.js");
    const prog = await import("/src/progression.js");
    const state = await import("/src/state.js");
    const dmg = await import("/src/combat-damage.js");
    const comp = data.COMPANIONS.find(c => c.id === cId);
    const elem = data.ELEMENTALS.find(e => e.id === eId);
    const expectedMerc = prog.scaledAllyCost(comp.combatCost || 0, state.save.run);
    const elemCost = prog.elementalStats(elem, state.save.run).combatManaCost;
    const allyCost = dmg.computeAttackStatsForAlly(
      { isCompanion: true, mana: 50, maxHp: 50, hp: 50 },
      { id: "t", mana: 8, power: 10, type: "magic" },
      state.save.run
    ).cost;
    return { expectedMerc, elemCost, allyCost, mult: prog.allyCostMultiplier(state.save.run) };
  }, { cId: compId, eId: elemId });
  expect(check.mult).toBe(0.75);
  expect(check.allyCost).toBe(6);

  await page.getByRole("button", { name: "Combat", exact: true }).click();
  await expect(page.locator("#tab-content")).toContainText("Stratège -25 %");
  await page.locator('[data-combat-zone="forest"]').click();
  await expect.poll(async () => (await getSave(page)).run.gold).toBe(200 - check.expectedMerc);
  await expect.poll(async () => (await getSave(page)).run.mana).toBe(100 - check.elemCost);
});
  });
}
