import { expect, test } from "@playwright/test";
import { getSave, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerCombatStatusesTests() {
  test.describe("Combat & Altérations d'état", () => {
    test("Rayon des origines applies all elemental status effects (#24)", async ({ page }) => {
      await startNewRun(page);
      const result = await page.evaluate(async () => {
        const data = await import("/src/game-data.js");
        const ray = data.ATTACKS.find(a => a.id === "origin-ray");
        return ray?.status;
      });
      expect(result).toEqual(["burn", "slow", "defenseDown"]);
    });

    test("elementals unlock with mana, persist across affinity upgrades, and scale power and combat mana cost (#42)", async ({ page }) => {
      await patchSave(page, save => {
        save.legacy.unlockedClasses = ["none", "mage"];
      });
      await startNewRun(page, { classId: "mage" });
      await patchSave(page, save => {
        save.run.stats.magic = 10;
        save.run.mana = 60;
        save.run.elementMastery.fire.xp = 5; // Rang 1 (Apprenti)
      });

      await page.getByRole("button", { name: "Commerce" }).click();
      const fireElemBtn = page.locator('[data-unlock-elemental="elem-fire"]');
      await expect(fireElemBtn).toBeEnabled();
      await fireElemBtn.click();

      const saved = await getSave(page);
      expect(saved.run.unlockedElementals).toContain("elem-fire");
      expect(saved.run.mana).toBe(35);

      await patchSave(page, save => {
        save.run.elementMastery.fire.xp = 45; // Rang 3 (Adepte)
        save.run.selectedElementals = ["elem-fire"];
        save.run.mana = 50;
      });

      const scaled = await page.evaluate(async () => {
        const data = await import("/src/game-data.js");
        const prog = await import("/src/progression.js");
        const state = await import("/src/state.js");
        const fireEl = data.ELEMENTALS.find(e => e.id === "elem-fire");
        return prog.elementalStats(fireEl, state.save.run);
      });

      expect(scaled.affinityLevel).toBe(3);
      expect(scaled.combatManaCost).toBeGreaterThan(8);
      expect(scaled.magicPower).toBeGreaterThan(15);

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const liveMana = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return state.save.run.mana;
      });
      expect(liveMana).toBe(50 - scaled.combatManaCost);
    });
    
    test("can remove the only equipped punch and still use punch in combat", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.equippedAttacks = ["punch", null, null, null];
      });
      await page.getByRole("button", { name: "Stats combat" }).click();
      await page.locator('[data-remove-attack-slot="0"]').click();
      expect((await getSave(page)).run.equippedAttacks.every(value => value === null)).toBe(true);

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();
      await expect(page.locator('[data-attack="punch"]')).toBeVisible();
    });

    test("supports four attack slots with drag and drop removal", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.learned = ["punch", "mana-sphere", "fire"];
        save.run.equippedAttacks = ["punch", null, null, null];
      });
      await page.getByRole("button", { name: "Stats combat" }).click();
      await page.evaluate(() => {
        const move = (attack, slot) => {
          const transfer = new DataTransfer();
          const source = document.querySelector(`[data-drag-attack="${attack}"]`);
          const target = document.querySelector(`[data-attack-slot="${slot}"]`);
          source.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }));
          target.dispatchEvent(new DragEvent("dragover", { bubbles: true, dataTransfer: transfer }));
          target.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: transfer }));
        };
        move("mana-sphere", 1);
        move("fire", 2);
      });
      const equipped = (await getSave(page)).run.equippedAttacks;

      expect(equipped).toEqual(["punch", "mana-sphere", "fire", null]);
      await page.locator('[data-remove-attack-slot="1"]').click();
      await expect(page.locator('[data-attack-slot="1"]')).toContainText("Emplacement vide");
    });

    test("launches combat from the Combat menu instead of exploration", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();

      await expect(page.locator("[data-combat-zone]")).toHaveCount(21);
      await page.locator("[data-combat-zone]").first().click();
      await expect(page.locator("#tab-content")).toContainText("Choisir une attaque");
      await expect(page.locator("#tab-content")).toContainText("Coup de poing");
    });

    test("combat only shows learned attacks (#50)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.run.classHistory = ["mage"];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      await expect(page.locator("#tab-content .attack-card strong")).toHaveText([/^Coup de poing/, /^Sphère de mana/]);
      await expect(page.locator("#tab-content")).not.toContainText("Attaques verrouillées");
    });

    test("enemy status application assigns status without duplicates and respects chance", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.learned = ["punch", "ice"];
        save.run.equippedAttacks = ["punch", "ice", null, null];
        save.run.mana = 100;
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.evaluate(() => {
        Math.random = () => 0.5;
      });
      await page.locator("[data-combat-zone]").first().click();

      await page.locator('[data-attack="ice"]').click();
      await expect(page.locator(".enemy-statuses")).toContainText("Ralentissement");
      await expect(page.locator(".battle-log")).toContainText("Effet appliqué : Ralentissement (2 tours)");

      const afterFirst = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return state.combat.enemy.statuses.map(s => ({ ...s }));
      });
      expect(afterFirst).toEqual([{ id: "slow", duration: 1 }]);

      await page.locator('[data-attack="ice"]').click();
      await expect(page.locator(".battle-log")).toContainText("Effet prolongé : Ralentissement (2 tours)");

      const chanceCheck = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const e = state.combat.enemy;
        const beforeLen = e.statuses.length;

        Math.random = () => 0.9;
        combatMod.applyEnemyStatuses(e, [{ id: "burn", chance: 0.25 }]);
        const afterMiss = e.statuses.map(s => ({ ...s }));

        Math.random = () => 0.1;
        combatMod.applyEnemyStatuses(e, ["burn", "burn"]);
        const afterHit = e.statuses.map(s => ({ ...s }));

        return { beforeLen, afterMiss, afterHit };
      });
      expect(chanceCheck.afterMiss.length).toBe(chanceCheck.beforeLen);
      expect(chanceCheck.afterHit.filter(s => s.id === "burn")).toHaveLength(1);
    });

    test("enemy damage-over-time statuses burn and poison deal expected HP damage", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const result = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        r.hp = 500;
        r.maxHp = 500;
        r.mana = 100;

        const e = state.combat.enemy;
        e.maxHp = 60;
        e.hp = 60;

        combatMod.applyEnemyStatuses(e, ["burn"]);
        combatMod.resolveRound({ id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 });
        const hpAfterBurn = e.hp;
        const burnLog = state.combat.log.find(l => l.includes("Brûlure)"));

        e.statuses = [];
        e.hp = 60;
        combatMod.applyEnemyStatuses(e, ["poison"]);
        combatMod.resolveRound({ id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 });
        const hpAfterPoison = e.hp;
        const poisonLog = state.combat.log.find(l => l.includes("Poison)"));

        return { hpAfterBurn, burnLog, hpAfterPoison, poisonLog };
      });

      expect(result.hpAfterBurn).toBe(55);
      expect(result.burnLog).toContain("subit 5 dégâts (Brûlure)");
      expect(result.hpAfterPoison).toBe(56);
      expect(result.poisonLog).toContain("subit 4 dégâts (Poison)");
    });

    test("enemy status duration decreases each round and removes the status on expiration", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const rounds = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        r.hp = 500;
        r.maxHp = 500;
        r.mana = 100;

        const e = state.combat.enemy;
        e.maxHp = 60;
        e.hp = 60;
        combatMod.applyEnemyStatuses(e, ["burn"]);

        const snapshots = [];
        const healAction = { id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 };
        for (let i = 0; i < 3; i++) {
          combatMod.resolveRound(healAction);
          snapshots.push({
            hp: e.hp,
            statuses: e.statuses.map(s => ({ ...s })),
            topLogs: state.combat.log.slice(0, 4)
          });
        }
        return snapshots;
      });

      expect(rounds[0].hp).toBe(55);
      expect(rounds[0].statuses).toEqual([{ id: "burn", duration: 2 }]);
      expect(rounds[1].hp).toBe(50);
      expect(rounds[1].statuses).toEqual([{ id: "burn", duration: 1 }]);
      expect(rounds[2].hp).toBe(45);
      expect(rounds[2].statuses).toEqual([]);
      expect(rounds[2].topLogs.some(l => l.includes("Effet expiré") && l.includes("Brûlure"))).toBe(true);
    });

    test("stun prevents enemy action for its duration then allows enemy to act again", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        r.hp = 100;
        r.maxHp = 100;
        r.mana = 100;

        const e = state.combat.enemy;
        e.maxHp = 100;
        e.hp = 100;

        combatMod.resolveRound({ id: "stun-hit", name: "Coup étourdissant", type: "physical", damage: "blunt", power: 1, accuracy: 100, mana: 0, status: ["stun"] });
        const hpAfterStunRound = r.hp;
        const stunStatusesAfterR1 = e.statuses.map(s => ({ ...s }));
        const stunLog = state.combat.log.find(l => l.includes("étourdi"));

        combatMod.resolveRound({ id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 });
        const hpAfterNormalRound = r.hp;
        const attackLog = state.combat.log[0];

        return { hpAfterStunRound, stunStatusesAfterR1, stunLog, hpAfterNormalRound, attackLog };
      });

      expect(res.hpAfterStunRound).toBe(100);
      expect(res.stunStatusesAfterR1).toEqual([]);
      expect(res.stunLog).toContain("est étourdi et ne peut pas agir ce tour");
      expect(res.hpAfterNormalRound).toBeLessThan(100);
      expect(res.attackLog).toContain("inflige");
    });

    test("expired statuses no longer deal damage, slow enemy attacks, or boost player damage", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        r.stats.strength = 10;
        r.stats.constitution = 3;
        r.hp = 500;
        r.maxHp = 500;

        const e = state.combat.enemy;
        e.maxHp = 200;
        e.hp = 200;
        e.res.blunt = 0;

        const punch = { id: "punch", name: "Coup de poing", type: "physical", damage: "blunt", power: 5, accuracy: 100, mana: 0 };
        const heal = { id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 };

        combatMod.applyEnemyStatuses(e, [
          { id: "burn", duration: 1 },
          { id: "slow", duration: 1 }
        ]);
        combatMod.resolveRound({ ...punch, status: [{ id: "defenseDown", duration: 1 }] });
        const burnExpiredAfterR1 = !e.statuses.some(s => s.id === "burn");
        const slowExpiredAfterR1 = !e.statuses.some(s => s.id === "slow");
        const defDownActiveAfterR1 = e.statuses.find(s => s.id === "defenseDown");
        const slowedEnemyDmg = 500 - r.hp;

        const enemyHpBeforeR2 = e.hp;
        r.hp = 500;
        combatMod.resolveRound(punch);
        const boostedPlayerDmg = enemyHpBeforeR2 - e.hp;
        const normalEnemyDmg = 500 - r.hp;
        const defDownExpiredAfterR2 = !e.statuses.some(s => s.id === "defenseDown");

        const enemyHpBeforeR3 = e.hp;
        combatMod.resolveRound(punch);
        const normalPlayerDmg = enemyHpBeforeR3 - e.hp;

        const enemyHpBeforeR4 = e.hp;
        combatMod.resolveRound(heal);
        const enemyHpAfterHealR4 = e.hp;

        return {
          burnExpiredAfterR1,
          slowExpiredAfterR1,
          defDownActiveAfterR1,
          slowedEnemyDmg,
          normalEnemyDmg,
          boostedPlayerDmg,
          normalPlayerDmg,
          defDownExpiredAfterR2,
          enemyHpBeforeR4,
          enemyHpAfterHealR4
        };
      });

      expect(res.burnExpiredAfterR1).toBe(true);
      expect(res.slowExpiredAfterR1).toBe(true);
      expect(res.defDownActiveAfterR1).toEqual({ id: "defenseDown", duration: 1 });
      expect(res.slowedEnemyDmg).toBeLessThan(res.normalEnemyDmg);
      expect(res.boostedPlayerDmg).toBeGreaterThan(res.normalPlayerDmg);
      expect(res.defDownExpiredAfterR2).toBe(true);
      expect(res.enemyHpAfterHealR4).toBe(res.enemyHpBeforeR4);
    });

    test("enemy death from status damage terminates combat once without enemy acting", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        r.hp = 80;
        r.maxHp = 100;
        const startAge = r.age;
        const startItemsFound = r.itemsFound;

        const combatRef = state.combat;
        const e = combatRef.enemy;
        e.maxHp = 60;
        e.hp = 4;
        combatMod.applyEnemyStatuses(e, ["burn"]);

        combatMod.resolveRound({ id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 });
        combatMod.finishCombat(true);

        return {
          combatAfter: state.combat,
          combatFinished: combatRef.finished,
          enemyHp: e.hp,
          enemyStatusesAfter: e.statuses,
          playerHp: r.hp,
          ageDelta: r.age - startAge,
          itemsFoundDelta: r.itemsFound - startItemsFound,
          combatLog: combatRef.log,
          runLog: r.log
        };
      });

      expect(res.combatAfter).toBeNull();
      expect(res.combatFinished).toBe(true);
      expect(res.enemyHp).toBe(0);
      expect(res.enemyStatusesAfter).toEqual([]);
      expect(res.playerHp).toBeGreaterThanOrEqual(96);
      expect(res.ageDelta).toBe(1);
      expect(res.itemsFoundDelta).toBe(1);
      expect(res.combatLog.some(l => l.includes("succombe à ses effets de statut"))).toBe(true);
      expect(res.combatLog.filter(l => l.includes("Victoire dans"))).toHaveLength(1);
      expect(res.combatLog.some(l => l.includes("inflige"))).toBe(false);
    });

    test("multiple enemy statuses process together without interfering", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        r.hp = 200;
        r.maxHp = 200;

        const e = state.combat.enemy;
        e.maxHp = 60;
        e.hp = 60;
        combatMod.applyEnemyStatuses(e, ["burn", "poison", "stun"]);

        const heal = { id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 };
        combatMod.resolveRound(heal);
        const afterR1 = {
          enemyHp: e.hp,
          playerHp: r.hp,
          statuses: e.statuses.map(s => ({ ...s }))
        };

        combatMod.resolveRound(heal);
        const afterR2 = {
          enemyHp: e.hp,
          playerHp: r.hp,
          statuses: e.statuses.map(s => ({ ...s }))
        };

        return { afterR1, afterR2 };
      });

      expect(res.afterR1.enemyHp).toBe(51);
      expect(res.afterR1.playerHp).toBe(200);
      expect(res.afterR1.statuses).toEqual([
        { id: "burn", duration: 2 },
        { id: "poison", duration: 3 }
      ]);

      expect(res.afterR2.enemyHp).toBe(42);
      expect(res.afterR2.playerHp).toBeLessThan(200);
      expect(res.afterR2.statuses).toEqual([
        { id: "burn", duration: 1 },
        { id: "poison", duration: 2 }
      ]);
    });

    test("normal combat without enemy statuses and player guard behave without regression", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.learned = ["punch", "guard"];
        save.run.equippedAttacks = ["punch", "guard", null, null];
        save.run.stats.strength = 8;
        save.run.stats.constitution = 3;
        save.run.hp = 100;
        save.run.maxHp = 100;
        save.run.mana = 30;
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.evaluate(() => {
        Math.random = () => 0.5;
      });
      await page.locator("[data-combat-zone]").first().click();

      await expect(page.locator(".enemy-statuses")).toContainText("Statuts : Aucun");

      await page.locator('[data-attack="punch"]').click();
      const afterPunch = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return {
          enemyHp: state.combat.enemy.hp,
          enemyMaxHp: state.combat.enemy.maxHp,
          enemyStatuses: state.combat.enemy.statuses,
          playerHp: state.save.run.hp
        };
      });
      expect(afterPunch.enemyStatuses).toEqual([]);
      expect(afterPunch.enemyHp).toBeLessThan(afterPunch.enemyMaxHp);
      const unguardedDamage = 100 - afterPunch.playerHp;
      expect(unguardedDamage).toBeGreaterThan(0);

      await page.locator('[data-attack="guard"]').click();
      const afterGuard = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return {
          playerStatuses: state.save.run.statuses,
          playerHp: state.save.run.hp
        };
      });
      expect(afterGuard.playerStatuses).toEqual([{ id: "guard", duration: 1 }]);
      const guardedDamage = afterPunch.playerHp - afterGuard.playerHp;
      expect(guardedDamage).toBeLessThan(unguardedDamage);
    });

    test("centralized enemy status configuration exposes expected defaults and supports configurable damage, duration, and multipliers", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator("[data-combat-zone]").first().click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const cfg = await import("/src/status-config.js");
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");

        const defaultsSnapshot = {
          BURN_DURATION: cfg.BURN_DURATION,
          BURN_DMG_PERCENT: cfg.BURN_DMG_PERCENT,
          BURN_MIN_DMG: cfg.BURN_MIN_DMG,
          BURN_DMG: cfg.BURN_DMG,
          POISON_DURATION: cfg.POISON_DURATION,
          POISON_DMG_PERCENT: cfg.POISON_DMG_PERCENT,
          POISON_MIN_DMG: cfg.POISON_MIN_DMG,
          POISON_DMG: cfg.POISON_DMG,
          STUN_DURATION: cfg.STUN_DURATION,
          SLOW_DURATION: cfg.SLOW_DURATION,
          SLOW_DAMAGE_MULTIPLIER: cfg.SLOW_DAMAGE_MULTIPLIER,
          DEFENSE_DOWN_DURATION: cfg.DEFENSE_DOWN_DURATION,
          DEFENSE_DOWN_DAMAGE_MULTIPLIER: cfg.DEFENSE_DOWN_DAMAGE_MULTIPLIER
        };

        const r = state.save.run;
        r.stats.strength = 10;
        r.stats.constitution = 3;
        r.hp = 500;
        r.maxHp = 500;

        const e = state.combat.enemy;
        e.maxHp = 100;
        e.hp = 100;
        e.res.blunt = 0;

        const heal = { id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 0 };
        const punch = { id: "punch", name: "Coup de poing", type: "physical", damage: "blunt", power: 5, accuracy: 100, mana: 0 };

        const origBurn = { ...cfg.ENEMY_STATUS_EFFECTS.burn };
        const origPoison = { ...cfg.ENEMY_STATUS_EFFECTS.poison };
        const origStun = { ...cfg.ENEMY_STATUS_EFFECTS.stun };
        const origSlow = { ...cfg.ENEMY_STATUS_EFFECTS.slow };
        const origDefDown = { ...cfg.ENEMY_STATUS_EFFECTS.defenseDown };

        try {
          const defaultPoisonDmg = combatMod.calculateStatusDotDamage(e, cfg.ENEMY_STATUS_EFFECTS.poison);

          cfg.ENEMY_STATUS_EFFECTS.poison.damage = 14;
          e.statuses = [];
          e.hp = 100;
          combatMod.applyEnemyStatuses(e, ["poison"]);
          combatMod.resolveRound(heal);
          const hpAfterStaticPoison = e.hp;

          cfg.ENEMY_STATUS_EFFECTS.poison.damage = null;
          cfg.ENEMY_STATUS_EFFECTS.poison.damagePercent = 0.01;
          cfg.ENEMY_STATUS_EFFECTS.poison.minDamage = 9;
          e.statuses = [];
          e.hp = 100;
          combatMod.applyEnemyStatuses(e, ["poison"]);
          combatMod.resolveRound(heal);
          const hpAfterMinPoison = e.hp;

          cfg.ENEMY_STATUS_EFFECTS.stun.duration = 2;
          e.statuses = [];
          r.hp = 500;
          combatMod.applyEnemyStatuses(e, ["stun"]);
          combatMod.resolveRound(heal);
          const hpAfterStunR1 = r.hp;
          const stunRemAfterR1 = e.statuses.find(s => s.id === "stun")?.duration;
          combatMod.resolveRound(heal);
          const hpAfterStunR2 = r.hp;
          const stunRemAfterR2 = e.statuses.find(s => s.id === "stun");

          e.statuses = [];
          r.hp = 500;
          combatMod.resolveRound(heal);
          const baselineEnemyDmg = 500 - r.hp;

          cfg.ENEMY_STATUS_EFFECTS.slow.damageMultiplier = 0.5;
          r.hp = 500;
          combatMod.applyEnemyStatuses(e, ["slow"]);
          combatMod.resolveRound(heal);
          const halvedSlowEnemyDmg = 500 - r.hp;

          e.statuses = [];
          e.hp = 100;
          combatMod.resolveRound(punch);
          const baselinePunchDmg = 100 - e.hp;

          cfg.ENEMY_STATUS_EFFECTS.defenseDown.damageMultiplier = 2.0;
          e.hp = 100;
          e.statuses = [{ id: "defenseDown", duration: 1 }];
          combatMod.resolveRound(punch);
          const doubledPunchDmg = 100 - e.hp;

          return {
            defaultsSnapshot,
            defaultPoisonDmg,
            hpAfterStaticPoison,
            hpAfterMinPoison,
            hpAfterStunR1,
            stunRemAfterR1,
            hpAfterStunR2,
            stunRemAfterR2,
            baselineEnemyDmg,
            halvedSlowEnemyDmg,
            baselinePunchDmg,
            doubledPunchDmg
          };
        } finally {
          Object.assign(cfg.ENEMY_STATUS_EFFECTS.burn, origBurn);
          Object.assign(cfg.ENEMY_STATUS_EFFECTS.poison, origPoison);
          Object.assign(cfg.ENEMY_STATUS_EFFECTS.stun, origStun);
          Object.assign(cfg.ENEMY_STATUS_EFFECTS.slow, origSlow);
          Object.assign(cfg.ENEMY_STATUS_EFFECTS.defenseDown, origDefDown);
        }
      });

      expect(res.defaultsSnapshot).toEqual({
        BURN_DURATION: 3,
        BURN_DMG_PERCENT: 0.08,
        BURN_MIN_DMG: 3,
        BURN_DMG: null,
        POISON_DURATION: 4,
        POISON_DMG_PERCENT: 0.06,
        POISON_MIN_DMG: 2,
        POISON_DMG: null,
        STUN_DURATION: 1,
        SLOW_DURATION: 2,
        SLOW_DAMAGE_MULTIPLIER: 0.75,
        DEFENSE_DOWN_DURATION: 2,
        DEFENSE_DOWN_DAMAGE_MULTIPLIER: 1.25
      });
      expect(res.defaultPoisonDmg).toBe(6);
      expect(res.hpAfterStaticPoison).toBe(86);
      expect(res.hpAfterMinPoison).toBe(91);
      expect(res.hpAfterStunR1).toBe(500);
      expect(res.stunRemAfterR1).toBe(1);
      expect(res.hpAfterStunR2).toBe(500);
      expect(res.stunRemAfterR2).toBeUndefined();
      expect(res.halvedSlowEnemyDmg).toBe(Math.max(1, Math.round(res.baselineEnemyDmg * 0.5)));
      expect(res.doubledPunchDmg).toBe(res.baselinePunchDmg * 2);
    });

    test("guard has finite duration, refreshes predictably without stacking, expires cleanly, and clears on combat end", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.learned = ["punch", "guard"];
        save.run.equippedAttacks = ["punch", "guard", null, null];
        save.run.stats.strength = 4;
        save.run.stats.constitution = 3;
        save.run.hp = 200;
        save.run.maxHp = 200;
        save.run.mana = 50;
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.evaluate(() => {
        Math.random = () => 0.5;
      });
      await page.locator("[data-combat-zone]").first().click();

      await page.locator('[data-attack="guard"]').click();
      await expect(page.locator(".player-statuses")).toContainText("Protection (1 t.)");

      const r1 = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        state.combat.enemy.hp = 200;
        state.combat.enemy.maxHp = 200;
        return {
          hp: state.save.run.hp,
          statuses: state.save.run.statuses.map(s => ({ ...s }))
        };
      });
      expect(r1.statuses).toEqual([{ id: "guard", duration: 1 }]);
      const dmgTurn1 = 200 - r1.hp;

      await page.locator('[data-attack="guard"]').click();
      const afterRefresh = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return state.save.run.statuses.map(s => ({ ...s }));
      });
      expect(afterRefresh).toEqual([{ id: "guard", duration: 1 }]);

      await page.locator('[data-attack="punch"]').click();
      await expect(page.locator(".player-statuses")).toContainText("Statuts : Aucun");
      await expect(page.locator(".battle-log")).toContainText("Effet expiré");

      const hpBeforeUnguarded = await page.evaluate(async () => (await import("/src/state.js")).save.run.hp);
      await page.locator('[data-attack="punch"]').click();
      const hpAfterUnguarded = await page.evaluate(async () => (await import("/src/state.js")).save.run.hp);
      const unguardedDmg = hpBeforeUnguarded - hpAfterUnguarded;
      expect(unguardedDmg).toBeGreaterThan(dmgTurn1);

      await page.locator('[data-attack="guard"]').click();
      await page.evaluate(async () => {
        const state = await import("/src/state.js");
        state.combat.enemy.hp = 1;
      });
      await page.locator('[data-attack="punch"]').click();
      const afterCombat = await page.evaluate(async () => (await import("/src/state.js")).save.run.statuses);
      expect(afterCombat).toEqual([]);
    });

    test("weapon attacks require an equipped compatible weapon, block inventory-only usage, and consume neither mana nor turn", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "knight";
        save.run.classHistory = ["warrior", "knight"];
        save.run.stats.strength = 8;
        save.run.mana = 25;
        save.run.inventory["iron-sword"] = 1;
        save.run.equipment = {};
        save.run.learned = ["punch", "slash", "knight-slash"];
        save.run.equippedAttacks = ["punch", "slash", "knight-slash", null];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.evaluate(() => {
        Math.random = () => 0.5;
      });
      await page.locator("[data-combat-zone]").first().click();

      await expect(page.locator('[data-attack-card="knight-slash"]')).toContainText("Arme requise : Épées");
      await expect(page.locator('[data-attack="knight-slash"]')).toBeDisabled();
      await expect(page.locator('[data-attack="slash"]')).toBeDisabled();
      await expect(page.locator('[data-attack="punch"]')).toBeEnabled();

      const blockedCheck = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        const beforeMana = state.save.run.mana;
        const beforeTurn = state.combat.turn;
        const beforeEnemyHp = state.combat.enemy.hp;
        const beforePlayerHp = state.save.run.hp;

        combatMod.chooseAttack("knight-slash");

        return {
          manaUnchanged: state.save.run.mana === beforeMana,
          turnUnchanged: state.combat.turn === beforeTurn,
          enemyHpUnchanged: state.combat.enemy.hp === beforeEnemyHp,
          playerHpUnchanged: state.save.run.hp === beforePlayerHp,
          toastText: document.querySelector("#toast").textContent
        };
      });

      expect(blockedCheck.manaUnchanged).toBe(true);
      expect(blockedCheck.turnUnchanged).toBe(true);
      expect(blockedCheck.enemyHpUnchanged).toBe(true);
      expect(blockedCheck.playerHpUnchanged).toBe(true);
      expect(blockedCheck.toastText).toContain("Arme requise : Épées");

      await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const ui = await import("/src/ui.js");
        state.save.run.equipment.main = "iron-sword";
        ui.renderGame();
      });
      await expect(page.locator('[data-attack="knight-slash"]')).toBeEnabled();
      await page.locator('[data-attack="knight-slash"]').click();

      const afterSwordAttack = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return {
          mana: state.save.run.mana,
          turn: state.combat.turn,
          enemyHp: state.combat.enemy.hp,
          enemyMaxHp: state.combat.enemy.maxHp
        };
      });
      expect(afterSwordAttack.mana).toBe(22);
      expect(afterSwordAttack.turn).toBe(2);
      expect(afterSwordAttack.enemyHp).toBeLessThan(afterSwordAttack.enemyMaxHp);
    });

    test("scales victory class XP with zone difficulty", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "warrior";
        save.run.classXP = 0;
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");
        state.combat.enemy.hp = 1;
        combatMod.resolveRound({ id: "punch", name: "Coup de poing", type: "physical", damage: "blunt", power: 10, accuracy: 100, mana: 0 });
      });

      const saved = await getSave(page);
      expect(saved.run.classXP).toBe(0.75);
    });

    test("creature resistances and vulnerabilities apply to slash, pierce, blunt, and elemental damage", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.strength = 10;
        save.run.stats.magic = 10;
        save.run.mana = 100;
        save.run.learned = ["punch", "slash", "pierce", "fire", "ice", "wind", "earth", "mana-sphere"];
        save.run.equippedAttacks = ["punch", "slash", "pierce", "fire"];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const data = await import("/src/game-data.js");
        const state = await import("/src/state.js");
        const combatMod = await import("/src/combat.js");

        // Verify all 8 resistance keys exist and vary across creatures
        const resKeys = ["slash", "pierce", "blunt", "fire", "ice", "wind", "earth", "magic"];
        const allHaveKeys = Object.values(data.CREATURES).every(c => resKeys.every(k => typeof c.res[k] === "number"));

        // Fight cursed-skeleton: resistant to pierce (65) & ice (55), vulnerable to blunt (-40) & fire (-30)
        const skel = combatMod.instantiateCreature("cursed-skeleton", 0);
        skel.hp = 500;
        skel.maxHp = 500;
        state.combat.enemies = [skel];
        state.combat.stepDelayMs = 0;
        combatMod.buildTurnQueue(state.combat);

        const hpBeforePierce = skel.hp;
        combatMod.resolveRound({ id: "t-pierce", name: "Estoc", type: "physical", damage: "pierce", power: 20, accuracy: 100, mana: 0 });
        const pierceDmg = hpBeforePierce - skel.hp;

        const hpBeforeBlunt = skel.hp;
        combatMod.resolveRound({ id: "t-blunt", name: "Marteau", type: "physical", damage: "blunt", power: 20, accuracy: 100, mana: 0 });
        const bluntDmg = hpBeforeBlunt - skel.hp;

        const hpBeforeIce = skel.hp;
        combatMod.resolveRound({ id: "t-ice", name: "Glace", type: "magic", damage: "ice", power: 20, accuracy: 100, mana: 0 });
        const iceDmg = hpBeforeIce - skel.hp;

        const hpBeforeFire = skel.hp;
        combatMod.resolveRound({ id: "t-fire", name: "Feu", type: "magic", damage: "fire", power: 20, accuracy: 100, mana: 0 });
        const fireDmg = hpBeforeFire - skel.hp;

        // Check iron-golem slash resistance vs magic vulnerability
        const golem = combatMod.instantiateCreature("iron-golem", 0);
        golem.hp = 500;
        golem.maxHp = 500;
        state.combat.enemies = [golem];
        combatMod.buildTurnQueue(state.combat);

        const hpBeforeSlash = golem.hp;
        combatMod.resolveRound({ id: "t-slash", name: "Entaille", type: "physical", damage: "slash", power: 20, accuracy: 100, mana: 0 });
        const slashDmg = hpBeforeSlash - golem.hp;

        const hpBeforeMagic = golem.hp;
        combatMod.resolveRound({ id: "t-magic", name: "Arcane", type: "magic", damage: "magic", power: 20, accuracy: 100, mana: 0 });
        const magicDmg = hpBeforeMagic - golem.hp;

        return { allHaveKeys, pierceDmg, bluntDmg, iceDmg, fireDmg, slashDmg, magicDmg };
      });

      expect(res.allHaveKeys).toBe(true);
      expect(res.bluntDmg).toBeGreaterThan(res.pierceDmg);
      expect(res.fireDmg).toBeGreaterThan(res.iceDmg);
      expect(res.magicDmg).toBeGreaterThan(res.slashDmg);
    });

test("speed-based turn order executes faster enemies sequentially before manual player and supports free multi-target selection", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.agility = 5;
        save.run.stats.knowledge = 6;
        save.run.hp = 200;
        save.run.maxHp = 200;
        save.run.mana = 50;
        save.run.gold = 200;
        save.run.discoveredZones = ["forest", "canyon"];
        save.run.unlockedCompanions = ["lyra", "kael", "sylva"];
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();

      // Select 2 companions and verify a 3rd ally remains selectable without cap
        await page.locator('[data-toggle-companion="lyra"]').click();
        await page.locator('[data-toggle-companion="kael"]').click();
        await expect(page.locator('[data-toggle-companion="sylva"]')).toBeEnabled();
        await page.locator('[data-toggle-companion="sylva"]').click();
        await expect(page.locator("#tab-content")).toContainText("Alliés et invocations (3)");
        await page.locator('[data-toggle-companion="sylva"]').click();

      // Canyon has cliff-harpy (speed 19) & breeze-spirit (speed 18) which outspeed player (agility 5) & companions
      await page.evaluate(() => {
        Math.random = () => 0.1;
      });
      await page.locator('[data-combat-zone="canyon"]').click();

      // Right after start, faster enemies are stepping sequentially before player
      const initialStepState = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return {
          isStepping: state.combat.isStepping,
          enemyCount: state.combat.enemies.length,
          allyCount: state.combat.allies.length,
          firstInQueueSide: state.combat.turnQueue[0]?.side
        };
      });
      expect(initialStepState.enemyCount).toBe(2);
      expect(initialStepState.allyCount).toBe(3);
      expect(initialStepState.firstInQueueSide).toBe("enemy");
      expect(initialStepState.isStepping).toBe(true);

      // Wait for sequential AI steps to finish and pause on manual player
      await expect(page.locator('[data-attack="punch"]')).toBeVisible({ timeout: 5000 });
      await expect(page.locator(".battle-log")).toContainText("inflige");

      // Freely target enemy index 1 and attack it
      await page.locator('[data-select-target="1"]').click();
      const targetBefore = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        state.combat.stepDelayMs = 0;
        return {
          selectedTarget: state.combat.selectedTarget,
          e0Hp: state.combat.enemies[0].hp,
          e1Hp: state.combat.enemies[1].hp
        };
      });
      expect(targetBefore.selectedTarget).toBe(1);

      await page.locator('[data-attack="punch"]').click();
      const afterHit = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return {
          e1Hp: state.combat.enemies[1].hp,
          lastLogHasTarget2: state.combat.log.some(l => l.includes(state.combat.enemies[1].name) && l.includes("subit"))
        };
      });
      expect(afterHit.e1Hp).toBeLessThan(targetBefore.e1Hp);
      expect(afterHit.lastLogHasTarget2).toBe(true);
    });

    test("individual ally auto mode toggles per ally and pauses only on manual allies", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.hp = 150;
        save.run.maxHp = 150;
        save.run.mana = 50;
      });

      await patchSave(page, (save) => {
        save.run.unlockedCompanions = ["lyra", "kael", "sylva"];
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-toggle-companion="sylva"]').click();

      // Toggle Sylva (speed 16, faster than player) to manual BEFORE combat
      await page.locator('[data-toggle-ally-auto="sylva"]').click();
      let saved = await getSave(page);
      expect(saved.run.allyAutoModes.sylva).toBe(false);
      expect(saved.run.allyAutoModes.player).toBe(false);

      await page.locator('[data-combat-zone="forest"]').click();
      // Sylva is faster than player and forest wolf, and is manual -> combat pauses on Sylva!
      await expect(page.locator("#tab-content")).toContainText("Tour de Sylva");
      await expect(page.locator('[data-attack="pierce"]')).toBeVisible();

      // Toggle Sylva back to Auto ON during combat -> resolves Sylva's turn automatically and hands control to player
      await page.evaluate(async () => {
        const state = await import("/src/state.js");
        state.combat.stepDelayMs = 0;
      });
      await page.locator('[data-toggle-ally-auto="sylva"]').click();
      await expect(page.locator("#tab-content")).toContainText("Tour de");
      await expect(page.locator('[data-attack="punch"]')).toBeVisible();
      saved = await getSave(page);
      expect(saved.run.allyAutoModes.sylva).toBe(true);
      expect(saved.run.allyAutoModes.player).toBe(false);
    });

    test("serverless 2v2 coop synchronizes offer/answer, combat state, guest actions, and rewards between Host and Guest", async ({ browser }) => {
      const ctx = await browser.newContext();
      const hostPage = await ctx.newPage();
      const guestPage = await ctx.newPage();

      await hostPage.goto("/");
      await guestPage.goto("/");
      await startNewRun(hostPage);
      await startNewRun(guestPage);

      await patchSave(hostPage, save => {
        save.run.name = "HoteAri";
        save.run.hp = 250;
        save.run.maxHp = 250;
        save.run.stats.strength = 12;
        save.run.stats.agility = 25;
      });
      await patchSave(guestPage, save => {
        save.run.name = "InviteMia";
        save.run.hp = 220;
        save.run.maxHp = 220;
        save.run.mana = 100;
        save.run.stats.magic = 12;
        save.run.stats.agility = 20;
        save.run.learned = ["punch", "fire"];
        save.run.equippedAttacks = ["punch", "fire", null, null];
      });

      await hostPage.getByRole("button", { name: "Combat", exact: true }).click();
      await guestPage.getByRole("button", { name: "Combat", exact: true }).click();

      // Open Coop panels
      await hostPage.locator(".coop-panel summary").click();
      await guestPage.locator(".coop-panel summary").click();

      // Host creates offer
      await hostPage.locator("[data-coop-create]").click();
      await expect(hostPage.locator("#coop-local-code")).toHaveValue(/.+/, { timeout: 5000 });
      const offerCode = await hostPage.locator("#coop-local-code").inputValue();

      // Guest joins with offer and generates answer
      await guestPage.locator("#coop-offer-input").fill(offerCode);
      await guestPage.locator("[data-coop-join]").click();
      await expect(guestPage.locator("#coop-local-code")).toHaveValue(/.+/, { timeout: 5000 });
      const answerCode = await guestPage.locator("#coop-local-code").inputValue();

      // Host accepts answer -> both pages connect via WebRTC DataChannel
      await hostPage.locator("#coop-answer-input").fill(answerCode);
      await hostPage.locator("[data-coop-accept]").click();

      await expect(hostPage.locator(".coop-panel")).toContainText("InviteMia", { timeout: 7000 });
      await expect(guestPage.locator(".coop-panel")).toContainText("HoteAri", { timeout: 7000 });

      // Host launches a 2v2 encounter
      await hostPage.locator('[data-coop-combat="frost-flame-lords"]').click();
      await expect(hostPage.locator("#tab-content")).toContainText("Coop 2v2");
      await expect(guestPage.locator("#tab-content")).toContainText("Coop 2v2", { timeout: 5000 });

      // Speed up stepping on Host and lower enemy HP so both players finish combat cleanly
      await hostPage.evaluate(async () => {
        const state = await import("/src/state.js");
        state.combat.stepDelayMs = 0;
        state.combat.enemies[0].hp = 5;
        state.combat.enemies[1].hp = 5;
      });

      // Host's manual turn (Host agility 25 > Guest agility 20 > bosses speed 15)
      await expect(hostPage.locator('[data-attack="punch"]')).toBeVisible({ timeout: 5000 });
      await hostPage.locator('[data-attack="punch"]').click();

      // After Host kills enemy 0, Guest (allies[1]) receives STATE and gets manual turn
      await expect(guestPage.locator('[data-attack="fire"]')).toBeVisible({ timeout: 5000 });
      await guestPage.locator('[data-attack="fire"]').click();

      // Both Host and Guest finish combat and return to Combat tab with rewards logged
      await expect(hostPage.locator("[data-combat-zone]").first()).toBeVisible({ timeout: 5000 });
      await expect(guestPage.locator("[data-combat-zone]").first()).toBeVisible({ timeout: 5000 });

      const guestSave = await getSave(guestPage);
      expect(guestSave.run.itemsFound).toBeGreaterThanOrEqual(1);
      expect(guestSave.run.log.some(l => l.includes("Coop 2v2 remportée"))).toBe(true);

      await ctx.close();
    });

    test("bloodBerserker hpCost deducts HP without killing, boosts damage, and dragonSlayer ignores part of enemy resistance", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.unlockedClasses.push("warrior", "bloodBerserker", "dragonSlayer");
        save.run.classId = "bloodBerserker";
        save.run.classHistory = ["warrior", "bloodBerserker"];
        save.run.learned = ["punch", "crimson-slash", "blood-frenzy"];
        save.run.equippedAttacks = ["crimson-slash", "blood-frenzy", "punch", null];
        save.run.stats.strength = 12;
        save.run.hp = 100;
        save.run.maxHp = 100;
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        state.combat.stepDelayMs = 0;
        state.combat.enemies[0].hp = 400;
        state.combat.enemies[0].maxHp = 400;
      });
      await expect(page.locator('[data-attack-card="crimson-slash"]')).toContainText("12 PV (12%)");
      await page.locator('[data-attack="crimson-slash"]').click();

      const afterSlash = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const data = await import("/src/game-data.js");
        const combatMod = await import("/src/combat.js");
        const r = state.save.run;
        const hpAfterSlash = r.hp;

        // Low HP check: 12 HP <= 12 hpCostAmount -> crimson-slash blocked
        r.hp = 12;
        state.combat.stepDelayMs = 0;
        combatMod.syncPlayerAllyFromRun(state.combat);
        const lowHpOk = combatMod.executeAllyAttack(0, data.ATTACKS.find(a => a.id === "crimson-slash"), 0);

        // Dragon Slayer ignores positive resistance on elder-dragon
        r.classId = "dragonSlayer";
        r.classHistory = ["warrior", "dragonSlayer"];
        r.hp = 200;
        r.maxHp = 200;
        r.mana = 50;
        const dragon = combatMod.instantiateCreature("elder-dragon", 0);
        dragon.hp = 500;
        dragon.maxHp = 500;
        state.combat.enemies = [dragon];
        combatMod.buildTurnQueue(state.combat);
        const ally = state.combat.allies[0];
        const ctxWyrm = combatMod.computeAttackStatsForAlly(ally, data.ATTACKS.find(a => a.id === "wyrm-cleaver"));
        const wyrmHit = combatMod.calculateAllyDamage(ally, dragon, data.ATTACKS.find(a => a.id === "wyrm-cleaver"), ctxWyrm, r);

        return { hpAfterSlash, lowHpOk, wyrmResLabel: wyrmHit.resLabel, wyrmDmg: wyrmHit.totalDamage };
      });

      expect(afterSlash.hpAfterSlash).toBeLessThan(100);
      expect(afterSlash.lowHpOk).toBe(false);
      expect(afterSlash.wyrmResLabel).toContain("perce-défense");
      expect(afterSlash.wyrmDmg).toBeGreaterThan(20);
    });

    test("blind debuff reduces accuracy by 25 for both allies and enemies, and darkMage applies blind", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.unlockedClasses.push("mage", "darkMage");
        save.run.classId = "darkMage";
        save.run.classHistory = ["mage", "darkMage"];
        save.run.learned = ["punch", "darkness", "abyssal-nova"];
        save.run.equippedAttacks = ["darkness", "abyssal-nova", "punch", null];
        save.run.mana = 80;
        save.run.hp = 200;
        save.run.maxHp = 200;
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.1;
        const state = await import("/src/state.js");
        const data = await import("/src/game-data.js");
        const combatMod = await import("/src/combat.js");

        state.combat.stepDelayMs = 0;
        const e = state.combat.enemies[0];
        e.hp = 300;
        e.maxHp = 300;
        const ally = state.combat.allies[0];
        const punch = data.ATTACKS.find(a => a.id === "punch");

        const baseAcc = combatMod.computeAttackStatsForAlly(ally, punch).stats.accuracy;
        combatMod.applyPlayerStatuses(ally, ["blind"]);
        const blindedAcc = combatMod.computeAttackStatsForAlly(ally, punch).stats.accuracy;

        const enemyAtk = data.ENEMY_ATTACKS["bite"];
        const baseEnemyAcc = combatMod.calculateEnemyDamage(e, ally, enemyAtk, 1).accuracy;

        combatMod.executeAllyAttack(0, data.ATTACKS.find(a => a.id === "darkness"), 0);
        const enemyHasBlind = combatMod.hasEnemyStatus(e, "blind");
        const blindedEnemyAcc = combatMod.calculateEnemyDamage(e, ally, enemyAtk, 1).accuracy;

        return { baseAcc, blindedAcc, baseEnemyAcc, enemyHasBlind, blindedEnemyAcc };
      });

      expect(res.baseAcc - res.blindedAcc).toBe(25);
      expect(res.enemyHasBlind).toBe(true);
      expect(res.baseEnemyAcc - res.blindedEnemyAcc).toBe(25);
    });

    test("chronomancer ageCost increases age, scales with lifeExpectancy, and can trigger aging death", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.unlockedClasses.push("mage", "chronomancer");
        save.run.classId = "chronomancer";
        save.run.classHistory = ["mage", "chronomancer"];
        save.run.learned = ["punch", "chrono-bolt", "temporal-collapse"];
        save.run.equippedAttacks = ["chrono-bolt", "temporal-collapse", "punch", null];
        save.run.mana = 80;
        save.run.age = 16;
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      await expect(page.locator('[data-attack-card="chrono-bolt"]')).toContainText("1 an");
      await expect(page.locator('[data-attack-card="temporal-collapse"]')).toContainText("2 ans");
      // Le coût se paie uniquement en années (#82)
      await expect(page.locator('[data-attack-card="chrono-bolt"]')).not.toContainText("mana");
      await expect(page.locator('[data-attack-card="temporal-collapse"]')).not.toContainText("mana");

      const res = await page.evaluate(async () => {
        Math.random = () => 0.01;
        const state = await import("/src/state.js");
        const data = await import("/src/game-data.js");
        const combatMod = await import("/src/combat.js");

        state.combat.stepDelayMs = 0;
        const e = state.combat.enemies[0];
        e.hp = 500;
        e.maxHp = 500;
        const ally = state.combat.allies[0];
        const bolt = data.ATTACKS.find(a => a.id === "chrono-bolt");
        const collapse = data.ATTACKS.find(a => a.id === "temporal-collapse");

        const ageBefore = state.save.run.age;
        const ctxBolt = combatMod.computeAttackStatsForAlly(ally, bolt);
        const dmgYoung = combatMod.calculateAllyDamage(ally, e, bolt, ctxBolt, state.save.run).totalDamage;

        combatMod.executeAllyAttack(0, bolt, 0);
        const ageAfterBolt = state.save.run.age;
        const manaAfterBolt = state.save.run.mana;
        const ctxCollapse = combatMod.computeAttackStatsForAlly(ally, collapse);
        const collapseGain = ctxCollapse.stats.power - ctxBolt.stats.power;

        state.save.run.age = 31;
        const dmgOld = combatMod.calculateAllyDamage(ally, e, bolt, ctxBolt, state.save.run).totalDamage;
        combatMod.executeAllyAttack(0, collapse, 0);

        return {
          ageBefore,
          ageAfterBolt,
          manaAfterBolt,
          collapseGain,
          dmgYoung,
          dmgOld,
          runAfterMortality: state.save.run,
          lastCause: state.save.legacy.lastDeathSummary?.causeCategory
        };
      });

      expect(res.ageAfterBolt).toBe(res.ageBefore + 1);
      expect(res.manaAfterBolt).toBe(80);
      expect(res.collapseGain).toBe(25);
      expect(res.dmgYoung).toBeGreaterThan(res.dmgOld);
      expect(res.runAfterMortality).toBeNull();
      expect(res.lastCause).toBe("Vieillesse");
    });

    test("auto mode never spends years once aging becomes deadly (#82)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "chronomancer";
        save.run.classHistory = ["mage", "chronomancer"];
        save.run.equippedAttacks = ["temporal-collapse", "chrono-bolt", "punch", null];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const picks = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const { chooseAutoAttackForAlly } = await import("/src/combat.js");
        const pickAt = age => {
          state.save.run.age = age;
          return chooseAutoAttackForAlly(0).attack.id;
        };
        return [16, 25, 26].map(pickAt); // Espérance de vie : 30 ans, mortalité dès 27 ans
      });
      expect(picks).toEqual(["temporal-collapse", "chrono-bolt", "mana-sphere"]);
    });

    test("poison levels 1-7 scale DoT damage, grant poisonResistance mastery XP on player ticks, and venomancer self-poisons", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.unlockedClasses.push("ranger", "venomancer");
        save.run.classId = "venomancer";
        save.run.classHistory = ["ranger", "venomancer"];
        save.run.learned = ["punch", "toxic-fang", "miasma-burst"];
        save.run.equippedAttacks = ["toxic-fang", "miasma-burst", "punch", null];
        save.run.techniqueMastery.poisonResistance.xp = 20; // Rank 2 (Initié) -> poisonLvl = 3
        save.run.hp = 500;
        save.run.maxHp = 500;
        save.run.mana = 80;
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const data = await import("/src/game-data.js");
        const cfg = await import("/src/status-config.js");
        const combatMod = await import("/src/combat.js");

        state.combat.stepDelayMs = 0;
        const e = state.combat.enemies[0];
        e.hp = 400;
        e.maxHp = 400;

        const dmgLvl1 = combatMod.calculateStatusDotDamage({ maxHp: 100, isPlayer: false }, cfg.ENEMY_STATUS_EFFECTS.poison, { id: "poison", level: 1 });
        const dmgLvl7 = combatMod.calculateStatusDotDamage({ maxHp: 100, isPlayer: false }, cfg.ENEMY_STATUS_EFFECTS.poison, { id: "poison", level: 7 });

        const xpBefore = state.save.run.techniqueMastery.poisonResistance.xp;
        const fang = data.ATTACKS.find(a => a.id === "toxic-fang");
        combatMod.resolveRound(fang);

        const enemyPoison = e.statuses.find(s => s.id === "poison");
        const playerPoison = state.save.run.statuses.find(s => s.id === "poison");
        const xpAfter = state.save.run.techniqueMastery.poisonResistance.xp;

        return { dmgLvl1, dmgLvl7, enemyPoison, playerPoison, xpBefore, xpAfter };
      });

      expect(res.dmgLvl7).toBeGreaterThan(res.dmgLvl1);
      expect(res.enemyPoison?.level).toBe(3);
      expect(res.playerPoison?.level).toBe(3);
      expect(res.xpAfter).toBeGreaterThan(res.xpBefore);
      await expect(page.locator(".enemy-statuses")).toContainText("Poison niv. 3");
      await expect(page.locator(".player-statuses")).toContainText("Poison niv. 3");
    });

    test("a poisoned ally does not train the player's poison mastery (#70)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.gold = 500;
        save.run.unlockedCompanions = ["lyra"];
        save.run.selectedCompanions = ["lyra"];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const res = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const { applyPlayerStatuses, processEnemyTurnStatuses } = await import("/src/combat.js");
        const poisonXp = () => state.save.run.techniqueMastery.poisonResistance.xp;
        const tick = unit => {
          const before = { hp: unit.hp, xp: poisonXp() };
          applyPlayerStatuses(unit, ["poison"]);
          processEnemyTurnStatuses(unit);
          return { hurt: unit.hp < before.hp, trained: poisonXp() > before.xp };
        };
        const [player, companion] = state.combat.allies;
        return { companion: tick(companion), player: tick(player) };
      });
      expect(res).toEqual({
        companion: { hurt: true, trained: false },
        player: { hurt: true, trained: true }
      });
    });

    test("the poison technique is displayed as Maîtrise du poison (#78)", async ({ page }) => {
      await startNewRun(page);
      await page.getByRole("button", { name: "Stats combat" }).click();
      const techniques = page.locator("section.category", { has: page.getByRole("heading", { name: "Techniques" }) });
      await expect(techniques).toContainText("Maîtrise du poison");
      await expect(techniques).not.toContainText("Résistance au poison");
    });

    test("evoker strengthens summoned elementals without raising their mana cost (#83)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.run.classHistory = ["mage"];
        save.run.elementMastery.fire.xp = 45; // Rang 3 (Adepte)
        save.run.unlockedElementals = ["elem-fire"];
        save.run.selectedElementals = ["elem-fire"];
        save.run.mana = 50;
      });
      const summonStats = () => page.evaluate(async () => {
        const state = await import("/src/state.js");
        const { attackById } = await import("/src/catalog.js");
        const { buildElementalAlly, computeAttackStatsForAlly } = await import("/src/combat.js");
        const ally = buildElementalAlly("elem-fire", 1, state.save.run);
        const { hp, power, magicPower, defense, speed } = ally;
        const techniquePower = computeAttackStatsForAlly(ally, attackById("fire-sphere")).stats.power;
        return { hp, power, magicPower, defense, speed, techniquePower };
      });
      expect(await summonStats()).toEqual({ hp: 131, power: 16, magicPower: 26, defense: 8, speed: 15, techniquePower: 25 });

      await patchSave(page, save => {
        save.run.classId = "evoker";
        save.run.classHistory = ["mage", "evoker"];
      });
      expect(await summonStats()).toEqual({ hp: 171, power: 20, magicPower: 34, defense: 10, speed: 15, techniquePower: 32 });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await expect(page.locator("#tab-content")).toContainText("Évocateur +30 %");
      await expect(page.locator("#tab-content")).toContainText("16 mana/combat");
    });

    test("darkMage keeps one class attack and Voile d'ombre becomes the darkness technique (#84)", async ({ page }) => {
      await startNewRun(page);
      // Ancienne sauvegarde : Voile d'ombre était une seconde attaque de classe
      await patchSave(page, save => {
        save.run.classId = "darkMage";
        save.run.classHistory = ["mage", "darkMage"];
        save.run.learned = ["punch", "mana-sphere", "shadow-veil", "abyssal-nova", "darkness"];
        save.run.equippedAttacks = ["shadow-veil", "abyssal-nova", "darkness", "punch"];
      });

      const run = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return state.save.run;
      });
      expect(run.learned).toEqual(["punch", "mana-sphere", "darkness", "abyssal-nova"]);
      expect(run.equippedAttacks).toEqual(["darkness", "abyssal-nova", null, "punch"]);

      await page.getByRole("button", { name: "Stats combat" }).click();
      const learned = page.locator("[data-drag-attack]");
      await expect(learned.filter({ hasText: "Classe : Sorcier des Ténèbres" })).toHaveCount(1);
      await expect(page.locator('[data-drag-attack="darkness"]')).toContainText("Voile d'ombre");
    });

    /** Combat en forêt avec un élémentaire au rang voulu, face à `enemies` ennemis de 1000 PV sans résistance. */
    async function startElementalCombat(page, element, xp, enemies = 2) {
      await startNewRun(page);
      await patchSave(page, (save, arg) => {
        save.run.elementMastery[arg.element].xp = arg.xp;
        save.run.unlockedElementals = [`elem-${arg.element}`];
        save.run.selectedElementals = [`elem-${arg.element}`];
        save.run.allyAutoModes = { player: false, [`elem-${arg.element}`]: false };
        save.run.mana = 80;
      }, { element, xp });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();
      await page.evaluate(async count => {
        Math.random = () => 0.5;
        const { combat } = await import("/src/state.js");
        const [first] = combat.enemies;
        combat.enemies = Array.from({ length: count }, (_, i) => ({ ...first, uid: `enemy-${i}`, name: `Cible ${i}`, hp: 1000, maxHp: 1000, res: {}, statuses: [] }));
      }, enemies);
    }

    test("elementals learn attacks by affinity rank, two of them out of the player's reach (#62)", async ({ page }) => {
      await startNewRun(page);
      const res = await page.evaluate(async () => {
        const { save } = await import("/src/state.js");
        const { ELEMENTALS, MASTERY_XP } = await import("/src/game-data.js");
        const { buildElementalAlly } = await import("/src/combat.js");
        const { attackById } = await import("/src/catalog.js");
        const { MASTERY_TECHNIQUES } = await import("/src/progression.js");
        const learnable = id => Boolean(attackById(id).classId) || Object.values(MASTERY_TECHNIQUES).includes(id);
        return ELEMENTALS.map(({ id, element }) => {
          const at = rank => {
            save.run.elementMastery[element].xp = MASTERY_XP[rank];
            return buildElementalAlly(id, 1, save.run).attacks;
          };
          const all = at(7);
          return {
            counts: [1, 2, 3, 4, 5, 6, 7].map(rank => at(rank).length),
            freePunch: attackById(all[0]).mana === 0 && all[0] === `${element}-punch`,
            learnable: all.map(learnable)
          };
        });
      });
      expect(res).toHaveLength(5);
      for (const elemental of res) {
        expect(elemental).toEqual({
          counts: [2, 3, 4, 4, 4, 5, 5],
          freePunch: true,
          learnable: [false, true, true, false, false]
        });
      }

      await patchSave(page, save => {
        save.run.elementMastery.fire.xp = 45; // Adepte
        save.run.unlockedElementals = ["elem-fire"];
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      const card = page.locator(".zone-card", { hasText: "Élémentaire de feu" }).last();
      await expect(card).toContainText("Pluie de braises");
      await expect(card).toContainText("Prochaine attaque : Supernova (Maître)");
    });

    test("elemental exclusive attacks hit all enemies, strike twice, drain life and shield the team (#62)", async ({ page }) => {
      const useAttack = id => page.evaluate(async attackId => {
        const { combat, save } = await import("/src/state.js");
        const { attackById } = await import("/src/catalog.js");
        const { executeAllyAttack } = await import("/src/combat.js");
        const [player, elemental] = combat.allies;
        save.run.hp = player.hp = 20;
        const used = executeAllyAttack(1, attackById(attackId), 0);
        const statusIds = unit => unit.statuses.map(s => s.id);
        return {
          used,
          lost: combat.enemies.map(e => 1000 - e.hp),
          enemyStatuses: combat.enemies.map(statusIds),
          healed: save.run.hp - 20,
          elementalLost: elemental.maxHp - elemental.hp,
          elementalMaxHp: elemental.maxHp,
          guards: [save.run, player, elemental].map(u => statusIds(u).includes("guard")),
          log: combat.log[0]
        };
      }, id);
      const restart = async (element, count) => {
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await startElementalCombat(page, element, 180, count);
      };

      await startElementalCombat(page, "ice", 180);
      const frost = await useAttack("absolute-zero");
      expect(Math.min(...frost.lost)).toBeGreaterThan(0);
      expect(frost.enemyStatuses).toEqual([["slow"], ["slow"]]);

      await restart("wind", 2);
      const gusts = await useAttack("twin-gusts");
      expect(gusts.lost[1]).toBe(0);
      expect(gusts.log.match(/Cible 0 subit/g)).toHaveLength(2);

      await restart("darkness", 1);
      const drain = await useAttack("soul-drain");
      expect(Math.abs(drain.healed - drain.lost[0] / 2)).toBeLessThanOrEqual(1);

      await restart("earth", 1);
      expect((await useAttack("stone-carapace")).guards).toEqual([true, true, true]);

      await restart("fire", 1);
      const nova = await useAttack("supernova");
      expect(nova.elementalLost).toBe(Math.round(nova.elementalMaxHp * 0.15));
    });

    test("wind attacks throw the target off balance: easier to hit and to crit, unlike blindness (#57)", async ({ page }) => {
      await startElementalCombat(page, "wind", 5, 1);
      const res = await page.evaluate(async () => {
        const { combat } = await import("/src/state.js");
        const { attackById } = await import("/src/catalog.js");
        const { executeAllyAttack } = await import("/src/combat.js");
        const [target] = combat.enemies;
        const strike = (roll, statuses) => {
          target.hp = 1000;
          target.statuses = statuses;
          Math.random = () => roll;
          executeAllyAttack(1, attackById("wind-punch"), 0);
          return { hit: target.hp < 1000, critical: combat.log[0].includes("critiques") };
        };
        const offBalance = () => [{ id: "offBalance", duration: 2 }];
        Math.random = () => 0.5;
        executeAllyAttack(1, attackById("wind"), 0);
        const applied = target.statuses.map(s => s.id);
        // Critique de base 5 %, porté à 30 % ; précision de base 98 + 5
        const plain = strike(0.2, []);
        const exposed = strike(0.2, offBalance());
        combat.allies[1].statuses = [{ id: "blind", duration: 2 }]; // 98 - 25 + 5 = 78 %
        const blindMiss = strike(0.9, []);
        const blindOnExposed = strike(0.9, offBalance());
        return { applied, plain, exposed, blindMiss: blindMiss.hit, blindOnExposed: blindOnExposed.hit };
      });
      expect(res).toEqual({
        applied: ["offBalance"],
        plain: { hit: true, critical: false },
        exposed: { hit: true, critical: true },
        blindMiss: false,
        blindOnExposed: true
      });
    });

    test("auto mode adapts attacks to the situation (#62)", async ({ page }) => {
      await startElementalCombat(page, "fire", 180, 3);
      const pick = setup => page.evaluate(async state => {
        const { combat, save } = await import("/src/state.js");
        const { chooseAutoAttackForAlly } = await import("/src/combat.js");
        combat.enemies.forEach((e, i) => {
          e.hp = state.enemies[i] ?? 0;
          e.statuses = [];
        });
        save.run.hp = combat.allies[0].hp = state.playerHp ?? 100;
        combat.allies.forEach(a => (a.statuses = state.guarded ? [{ id: "guard", duration: 1 }] : []));
        const { attack, targetIndex } = chooseAutoAttackForAlly(1);
        return [attack.id, targetIndex];
      }, setup);

      expect((await pick({ enemies: [1000, 1000, 1000] }))[0]).toBe("ember-rain");
      expect((await pick({ enemies: [1000] }))[0]).toBe("supernova");
      expect((await pick({ enemies: [5] }))[0]).toBe("fire-punch"); // gratuit et suffisant

      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await startElementalCombat(page, "earth", 45, 1);
      expect((await pick({ enemies: [1000] }))[0]).not.toBe("stone-carapace");
      expect((await pick({ enemies: [1000], playerHp: 20 }))[0]).toBe("stone-carapace");
      expect((await pick({ enemies: [1000], playerHp: 20, guarded: true }))[0]).not.toBe("stone-carapace");

      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await startElementalCombat(page, "darkness", 45, 1);
      expect((await pick({ enemies: [1000] }))[0]).toBe("abyssal-nova");
      expect((await pick({ enemies: [1000], playerHp: 20 }))[0]).toBe("soul-drain");
    });

    test("an elemental's attack grants XP in its element only (#85)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.elementMastery.fire.xp = 5; // Rang 1 (Apprenti)
        save.run.unlockedElementals = ["elem-fire"];
        save.run.selectedElementals = ["elem-fire"];
        save.run.mana = 50;
      });
      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-combat-zone="forest"]').click();

      const res = await page.evaluate(async () => {
        Math.random = () => 0.5;
        const state = await import("/src/state.js");
        const { attackById } = await import("/src/catalog.js");
        const { executeAllyAttack } = await import("/src/combat.js");
        const c = state.combat;
        c.enemies.forEach(e => (e.hp = e.maxHp = 500));
        const xp = () => Object.fromEntries(Object.entries(state.save.run.elementMastery).map(([id, m]) => [id, m.xp]));
        const before = xp();
        executeAllyAttack(c.allies.findIndex(a => a.isElemental), attackById("fire-punch"), 0);
        const afterElemental = xp();
        executeAllyAttack(0, attackById("punch"), 0);
        return { before, afterElemental, afterPlayer: xp(), log: c.log.join("\n") };
      });

      // 0,5 XP de base + 0,5 par rang déjà atteint
      expect(res.afterElemental).toEqual({ ...res.before, fire: res.before.fire + 1 });
      expect(res.afterPlayer).toEqual(res.afterElemental);
      expect(res.log).toContain("+1 XP de Feu");
    });
  });
}
