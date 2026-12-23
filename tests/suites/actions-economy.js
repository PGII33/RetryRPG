import { expect, test } from "@playwright/test";
import { disableRandomEvents, endLife, getSave, patchSave, startNewRun } from "../helpers/test-utils.js";

export function registerActionsEconomyTests() {
    test.describe("Actions, Entraînements, Forgeron & Inventaire", () => {
      test("selling a material removes it from available blacksmith upgrade materials", async ({ page }) => {
        await startNewRun(page, { name: "VenteMateriaux" });
        await patchSave(page, save => {
          save.legacy.unlockedJobs.push("blacksmith");
          save.run.jobId = "blacksmith";
          save.run.gold = 100;
          save.run.inventory["iron-sword"] = 1;
          save.run.inventory.ore = 1;
          save.run.materials = 10;
        });

        await page.getByRole("button", { name: "Actions" }).click();
        await page.getByRole("button", { name: "Travailler" }).click();
        await expect(page.locator("#tab-content")).toContainText("Stock : 1");
        await expect(page.locator('[data-action="work:blacksmith:upgrade:iron-sword"]')).toBeEnabled();

        await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
        await page.locator('[data-sell="ore"]').click();

        await page.getByRole("button", { name: "Actions" }).click();
        await page.getByRole("button", { name: "Travailler" }).click();
        await expect(page.locator("#tab-content")).toContainText("Stock : 0");
        await expect(page.locator('[data-action="work:blacksmith:upgrade:iron-sword"]')).toBeDisabled();
      });
    test("allows any class to train with an owned weapon once equip requirements are met without unlocking warrior evolutions", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "mage";
        save.run.stats.strength = 3;
        save.run.inventory["iron-sword"] = 1; // req: strength 4
      });

      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Entraînement" }).click();
      await expect(page.locator("#tab-content")).not.toContainText("S'entraîner : Épées");

      await patchSave(page, save => {
        save.run.stats.strength = 4;
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Entraînement" }).click();
      await expect(page.locator("#tab-content")).toContainText("S'entraîner : Épées");

      await patchSave(page, save => {
        save.run.weaponMastery.sword.xp = 19.5;
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Entraînement" }).click();
      await page.locator('[data-action="train:weapon-sword"]').click();

      const saved = await getSave(page);
      expect(saved.run.weaponMastery.sword.xp).toBeGreaterThanOrEqual(20);
      expect(saved.legacy.unlockedClasses).not.toContain("knight");
    });

    test("shows elemental studies only to a mage and starts combat stats with Coup de poing", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "warrior";
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Études" }).click();
      await expect(page.locator("#tab-content")).not.toContainText("Étude élémentaire : Feu");

      await patchSave(page, save => {
        save.run.classId = "mage";
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Études" }).click();
      await expect(page.locator("#tab-content")).toContainText("Étude élémentaire : Feu");
      await page.getByRole("button", { name: "Stats combat" }).click();
      await expect(page.locator("#tab-content")).toContainText("Coup de poing");
      await expect(page.locator("#tab-content")).toContainText("Attaques apprises");
      await expect(page.locator("#tab-content")).toContainText("Statistiques détaillées");
      await expect(page.locator("#tab-content")).not.toContainText("Talents conditionnels");
    });

    test("lets specialized mages study every element with a linked affinity bonus", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "fireMage";
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Études" }).click();
      await expect(page.locator("#tab-content")).toContainText("Étude élémentaire : Feu");
      await expect(page.locator("#tab-content")).toContainText("Étude élémentaire : Terre");

      await page.getByRole("button", { name: /Étude élémentaire : Feu/ }).click();
      const saved = await getSave(page);
      expect(saved.run.elementMastery.fire.xp).toBe(1);
    });

    test("blacksmith permanently upgrades equipment by itemId across lives without level cap", async ({ page }) => {
      await startNewRun(page, { name: "ForgeronTest" });

      await patchSave(page, save => {
        save.legacy.unlockedJobs.push("blacksmith");
        save.run.jobId = "blacksmith";
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await expect(page.locator("#tab-content")).toContainText("Aucun équipement équipé ou dans l'inventaire à améliorer.");
      await expect(page.locator('[data-action="work:blacksmith:upgrade:none"]')).toBeDisabled();

      await patchSave(page, save => {
        save.run.stats.strength = 5;
        save.run.gold = 100;
        save.run.goldSpent = 0;
        save.run.inventory["iron-sword"] = 1;
        save.run.inventory.ore = 2;
        save.run.inventory.ember = 2;
        save.run.materials = 2;
      });

      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await expect(page.locator('[data-action="work:blacksmith:upgrade:iron-sword"]')).toBeEnabled();
      await page.locator('[data-action="work:blacksmith:upgrade:iron-sword"]').click();

      let saved = await getSave(page);
      expect(saved.legacy.itemUpgrades["iron-sword"]).toBe(1);
      expect(saved.run.equipmentRefinement).toBeUndefined();
      expect(saved.run.inventory.ore).toBe(1);
      expect(saved.run.inventory.ember).toBe(2);
      expect(saved.run.materials).toBe(2);
      expect(saved.run.gold).toBe(90);
      expect(saved.run.goldSpent).toBe(10);
      await expect(page.locator("#event-log")).toContainText("Épée de fer +1");
      await expect(page.locator("#tab-content")).toContainText("Améliorer : Épée de fer +1");

      await page.locator('[data-action="work:blacksmith:upgrade:iron-sword"]').click();
      saved = await getSave(page);
      expect(saved.legacy.itemUpgrades["iron-sword"]).toBe(2);
      expect(saved.run.inventory.ore).toBeUndefined();
      expect(saved.run.inventory.ember).toBe(1);
      expect(saved.run.materials).toBe(2);
      expect(saved.run.gold).toBe(70);
      expect(saved.run.goldSpent).toBe(30);

      await patchSave(page, save => { 
        save.run.shopStock = [{ id: "iron-sword", sold: false }];
      });
      await page.getByRole("button", { name: "Commerce" }).click();
      await expect(page.locator("#tab-content")).toContainText("Épée de fer +2");
      await expect(page.locator("#tab-content")).toContainText("+1.2 Force, +2.4 Précision");

      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
      await page.locator('[data-equip="iron-sword"]').click();
      await expect(page.locator("#tab-content")).toContainText("Épée de fer +2");
      await expect(page.locator("#tab-content")).toContainText("+1.2 Force, +2.4 Précision");
      await expect(page.locator("#event-log")).toContainText("Équipement : Épée de fer +2.");

      await endLife(page);
      await page.locator("#death-screen button").click();
      await startNewRun(page, { name: "Heritier", jobId: "blacksmith" });

      await patchSave(page, save => {
        save.run.stats.strength = 5;
        save.run.inventory["iron-sword"] = 1;
        save.run.equipment.main = "iron-sword";
      });

      const inheritedBonuses = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return state.equippedBonuses();
      });
      expect(inheritedBonuses.strength).toBe(1.2);
      expect(inheritedBonuses.accuracy).toBe(2.4);

      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
      await expect(page.locator("#tab-content")).toContainText("Épée de fer +2");
      await expect(page.locator("#tab-content")).toContainText("+1.2 Force, +2.4 Précision");

      await patchSave(page, save => {
        save.legacy.itemUpgrades["iron-sword"] = 11;
        save.run.inventory.ore = 12;
        save.run.gold = 120;
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await page.locator('[data-action="work:blacksmith:upgrade:iron-sword"]').click();

      const afterUncapped = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return {
          save: JSON.parse(localStorage.getItem("retry-rpg-save-v2")),
          bonuses: state.equippedBonuses()
        };
      });
      expect(afterUncapped.save.legacy.itemUpgrades["iron-sword"]).toBe(12);
      expect(afterUncapped.save.run.inventory.ore).toBeUndefined();
      expect(afterUncapped.save.run.gold).toBe(0);
      expect(afterUncapped.bonuses.strength).toBe(2.2);
      expect(afterUncapped.bonuses.accuracy).toBe(4.4);
      await expect(page.locator("#event-log")).toContainText("Épée de fer +12");
    });

    test("unequips an equipped item when its last copy is removed or sold", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.inventory["iron-sword"] = 2;
        save.run.equipment.main = "iron-sword";
      });

      await page.getByRole("button", { name: "Équipement & Inventaire" }).click();

      const sellOneBtn = page.locator('[data-sell="iron-sword"]:not([data-sell-qty="all"])');

      await sellOneBtn.click();
      let saved = await getSave(page);
      expect(saved.run.inventory["iron-sword"]).toBe(1);
      expect(saved.run.equipment.main).toBe("iron-sword");

      await sellOneBtn.click();
      saved = await getSave(page);
      expect(saved.run.inventory["iron-sword"]).toBeUndefined();
      expect(saved.run.equipment.main).toBeUndefined();
      await expect(page.locator("#tab-content")).not.toContainText("Épée de fer");
    });
  });

  test("displays equipment prerequisites even when the character already meets them", async ({ page }) => {
  await startNewRun(page);
  await patchSave(page, save => {
    save.run.stats.strength = 6;
    save.run.stats.constitution = 7;
    save.run.inventory["iron-sword"] = 1;
    save.run.inventory["guardian-mail"] = 1;
    save.run.inventory["wooden-spear"] = 1;
  });

  await page.getByRole("button", { name: "Équipement & Inventaire" }).click();
  const swordCard = page.locator(".item-card", { hasText: "Épée de fer" });
  await expect(swordCard).toContainText("Prérequis : Force 4");
  await expect(swordCard).not.toContainText("Prérequis : aucun");
  await expect(swordCard.locator('[data-equip="iron-sword"]')).toBeEnabled();

  const mailCard = page.locator(".item-card", { hasText: "Cotte du gardien" });
  await expect(mailCard).toContainText("Prérequis : Force 5, Constitution 6");

  const spearCard = page.locator(".item-card", { hasText: "Lance en frêne" });
  await expect(spearCard).toContainText("Prérequis : aucun");
});

    test("limits each market slot to 1 purchase while allowing repeated items", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.gold = 200;
        save.run.shopStock = [
          { id: "health-potion", sold: false },
          { id: "health-potion", sold: false }
        ];
      });

      await page.getByRole("button", { name: "Commerce" }).click();
      const firstBtn = page.locator('[data-buy="0"]');
      const secondBtn = page.locator('[data-buy="1"]');

      await expect(firstBtn).toBeEnabled();
      await expect(secondBtn).toBeEnabled();

      await firstBtn.click();
      await expect(firstBtn).toHaveCount(0);
      await expect(page.locator("#tab-content")).not.toContainText("Acheté");
      await expect(secondBtn).toBeEnabled();

      await secondBtn.click();
      await expect(secondBtn).toHaveCount(0);

      const saved = await getSave(page);
      expect(saved.run.inventory["health-potion"]).toBe(3); // 1 initiale + 2 achetées
      expect(saved.run.shopStock).toEqual([
        { id: "health-potion", sold: true },
        { id: "health-potion", sold: true }
      ]);
    });

    test("discovering a new zone appends 1 market item without resetting existing stock", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.gold = 200;
        save.run.shopStock = [
          { id: "iron-sword", sold: true },
          { id: "leather-hood", sold: false },
          { id: "health-potion", sold: false },
          { id: "old-gem", sold: false }
        ];
      });

      await page.getByRole("button", { name: "Combat", exact: true }).click();
      await page.locator('[data-explore-zone="forest"]').click();

      const saved = await getSave(page);
      expect(saved.run.discoveredZones).toContain("forest");
      expect(saved.run.shopStock).toHaveLength(5);
      expect(saved.run.shopStock.slice(0, 4)).toEqual([
        { id: "iron-sword", sold: true },
        { id: "leather-hood", sold: false },
        { id: "health-potion", sold: false },
        { id: "old-gem", sold: false }
      ]);
      expect(saved.run.shopStock[4].sold).toBe(false);
    });

    test("the primordial heart is only offered by the Donjon des origines (#76)", async ({ page }) => {
      const sources = await page.evaluate(async () => {
        const { ZONES, COOP_ENCOUNTERS } = await import("/src/game-data.js");
        return [...ZONES, ...COOP_ENCOUNTERS].filter(place => place.reward.includes("primal-heart")).map(place => place.name);
      });
      expect(sources).toEqual(["Donjon des origines"]);
    });

    test("every zone and coop reward is an existing item (#77)", async ({ page }) => {
      const unknown = await page.evaluate(async () => {
        const { ZONES, COOP_ENCOUNTERS, ITEMS } = await import("/src/game-data.js");
        const known = new Set(ITEMS.map(entry => entry.id));
        return [...ZONES, ...COOP_ENCOUNTERS]
          .flatMap(place => place.reward.filter(id => !known.has(id)).map(id => `${place.id}: ${id}`));
      });
      expect(unknown).toEqual([]);
    });

    test("a merchant can spend one year to renew the whole shop stock (#74)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.jobId = "merchant";
        save.run.age = 21;
        save.run.gold = 50;
        save.run.discoveredZones = ["forest"];
        save.run.shopStock = Array.from({ length: 5 }, () => ({ id: "bread", sold: true }));
        save.run.companionShopStock = ["lyra"];
      });
      await disableRandomEvents(page);

      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await page.locator('[data-action="work:merchant:restock"]').click();

      const { run } = await getSave(page);
      expect(run.age).toBe(22);
      expect(run.gold).toBe(50);
      expect(run.workActions).toBe(1);
      expect(run.jobXP).toBeGreaterThan(0);
      expect(run.shopStock).toHaveLength(5);
      expect(run.shopStock.every(entry => !entry.sold)).toBe(true);
      expect(run.companionShopStock).toEqual(["lyra"]);
      expect(run.log[0]).toContain("Réassort de Marchand");
    });

    test("a merchant cannot restock when the shop renews by itself that year (#74)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.jobId = "merchant";
        save.run.age = 24;
      });
      const before = (await getSave(page)).run;

      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      const restock = page.locator('[data-action="work:merchant:restock"]');
      await expect(restock).toBeDisabled();
      await expect(page.locator("#tab-content")).toContainText("Renouvellement gratuit dès l'an prochain");

      await page.evaluate(async () => (await import("/src/actions.js")).doAction("work:merchant:restock"));
      const { run } = await getSave(page);
      expect(run.age).toBe(24);
      expect(run.shopStock).toEqual(before.shopStock);

      await patchSave(page, save => { save.run.age = 25; });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await expect(restock).toBeEnabled();
    });

    test("only a merchant can renew the shop stock (#74)", async ({ page }) => {
      await startNewRun(page);
      const before = (await getSave(page)).run;
      await page.evaluate(async () => (await import("/src/actions.js")).doAction("work:merchant:restock"));

      const { run } = await getSave(page);
      expect(run.age).toBe(before.age);
      expect(run.shopStock).toEqual(before.shopStock);
      await expect(page.locator("body")).toContainText("Cette activité est réservée aux marchands.");
    });

    test("charges gold for all studies (10 po general, 15 po elemental, 20 po mana) and disables unaffordable ones", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.classId = "fireMage";
        save.run.gold = 35;
        save.run.goldSpent = 0;
        save.run.stats.knowledge = 3;
        save.run.stats.magic = 3;
      });

      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Études" }).click();

      // 1. Étude élémentaire : Feu (15 po, +0.3 Magie et aucun Savoir (#79), +1 XP Feu)
      await expect(page.locator(".action-card", { has: page.locator('[data-action="study:element-fire"]') })).toContainText("+0.3 Magie");
      await page.locator('[data-action="study:element-fire"]').click();
      let saved = await getSave(page);
      expect(saved.run.elementMastery.fire.xp).toBe(1);
      expect(saved.run.stats.magic).toBeCloseTo(3.3);
      expect(saved.run.stats.knowledge).toBe(3);
      expect(saved.run.gold).toBe(20);
      expect(saved.run.goldSpent).toBe(15);

      // 2. Étude sur le mana (20 po, +0.5 Magie, +0.15 Savoir)
      await page.locator('[data-action="study:mana"]').click();
      saved = await getSave(page);
      expect(saved.run.stats.magic).toBeCloseTo(3.8);
      expect(saved.run.stats.knowledge).toBeCloseTo(3.15);
      expect(saved.run.gold).toBe(0);
      expect(saved.run.goldSpent).toBe(35);

      // 3. À 0 po, toutes les études sont désactivées
      await expect(page.locator('[data-action="study:general"]')).toBeDisabled();
      await expect(page.locator('[data-action="study:element-fire"]')).toBeDisabled();
      await expect(page.locator('[data-action="study:mana"]')).toBeDisabled();
      await expect(page.locator("#tab-content")).toContainText("Or insuffisant");

      // 4. Avec 10 po, seules les Études générales (10 po) sont accessibles
      await patchSave(page, save => {
        save.run.gold = 10;
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Études" }).click();

      await expect(page.locator('[data-action="study:general"]')).toBeEnabled();
      await expect(page.locator('[data-action="study:element-fire"]')).toBeDisabled();
      await expect(page.locator('[data-action="study:mana"]')).toBeDisabled();

      await page.locator('[data-action="study:general"]').click();
      saved = await getSave(page);
      expect(saved.run.gold).toBe(0);
      expect(saved.run.goldSpent).toBe(45);
      expect(saved.run.stats.knowledge).toBeCloseTo(3.4);
      expect(saved.run.stats.magic).toBeCloseTo(4.05);
      expect(saved.run.studyActions).toBe(3);
    });

    test("scholar can read all four archives with expected gold costs and mastery gains", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.jobId = "scholar";
        save.run.gold = 95;
      });

      const beforeAge = (await getSave(page)).run.age;
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();

      await page.locator('[data-action="work:scholar:mana-heart"]').click();
      await page.locator('[data-action="work:scholar:arcane-resonance"]').click();
      await page.locator('[data-action="work:scholar:time-mastery"]').click();

      const after = (await getSave(page)).run;
      expect(after.age).toBe(beforeAge);
      expect(after.gold).toBe(5); // 95 - (20 + 30 + 40)
      expect(after.techniqueMastery.manaHeart.xp).toBe(2);
      expect(after.techniqueMastery.arcaneResonance.xp).toBe(2);
      expect(after.techniqueMastery.timeMastery.xp).toBe(2);
    });

    test("Max repeats instant crafts and readings until resources run out (#86)", async ({ page }) => {
      await startNewRun(page);
      const openWork = async (jobId, resources) => {
        await patchSave(page, (save, arg) => {
          Object.assign(save.run, { jobId: arg.jobId, jobXP: 0, workActions: 0, gold: arg.gold, goldSpent: 0, inventory: arg.inventory });
          save.run.stats.knowledge = 3;
        }, { jobId, gold: 0, inventory: {}, ...resources });
        await page.getByRole("button", { name: "Actions" }).click();
        await page.getByRole("button", { name: "Travailler" }).click();
      };
      const max = action => page.locator(`[data-action-max="${action}"]`);
      const age = (await getSave(page)).run.age;

      // Alchimiste : 7 ingrédients, 2 par élixir
      await openWork("alchemist", { inventory: { "medicinal-herb": 7 } });
      await expect(max("work:alchemist:gather")).toHaveCount(0);
      await expect(max("work:alchemist:potion:hp")).toHaveText("Max (×3)");
      await max("work:alchemist:potion:hp").click();
      let { run, legacy } = await getSave(page);
      expect(run.inventory).toEqual({ "medicinal-herb": 1, "greater-health-potion": 3 });
      expect(run.jobXP).toBe(1.5);
      expect(run.workActions).toBe(3);
      expect(run.stats.knowledge).toBeCloseTo(3.6);
      await expect(max("work:alchemist:potion:hp")).toHaveCount(0);

      // Érudit : 95 po, 20 po par lecture ; gains 2 + 2 + 2 puis 2,5 dès le rang Apprenti
      await openWork("scholar", { gold: 95 });
      await max("work:scholar:mana-heart").click();
      ({ run } = await getSave(page));
      expect(run.gold).toBe(15);
      expect(run.goldSpent).toBe(80);
      expect(run.techniqueMastery.manaHeart.xp).toBe(8.5);
      expect(run.stats.knowledge).toBeCloseTo(4);

      // Forgeron : 1 + 2 + 3 matériaux et 10 + 20 + 30 po ; le 4e rang est hors de portée
      await openWork("blacksmith", { gold: 1000, inventory: { "iron-sword": 1, ore: 5, ember: 4 } });
      await max("work:blacksmith:upgrade:iron-sword").click();
      ({ run, legacy } = await getSave(page));
      expect(legacy.itemUpgrades["iron-sword"]).toBe(3);
      expect(run.inventory).toEqual({ "iron-sword": 1, ember: 3 });
      expect(run.gold).toBe(940);
      expect(run.goldSpent).toBe(60);

      expect(run.age).toBe(age);
    });

    test("the farmer chooses between two harvests that never supply the alchemist (#75)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.legacy.unlockedJobs = ["none", "farmer"];
        save.run.jobId = "farmer";
        save.run.stats.constitution = 7;
        save.run.stats.luck = 5;
      });
      await disableRandomEvents(page);
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await expect(page.locator('[data-action="work:bread"]')).toHaveCount(0);

      // Constitution 7 + Chance 5 : 4 ingrédients par an ; le tirage 0,99 donne toujours le second produit
      await page.locator('[data-action="work:farmer:gather:fields"]').click();
      await page.locator('[data-action="work:farmer:gather:animals"]').click();
      const { run, legacy } = await getSave(page);
      expect(run.inventory).toEqual({ "health-potion": 1, sugar: 4, milk: 4 });
      expect(run.age).toBe(18);
      expect(run.stats.constitution).toBeCloseTo(7.4);
      expect(run.ingredients).toBe(0);
      expect(legacy.unlockedJobs).not.toContain("alchemist");

      await page.getByRole("button", { name: "Inventaire" }).click();
      await expect(page.locator("#tab-content")).toContainText("Sucre");
    });

    test("the farmer cooks instantly from exact ingredients, with recipes tied to job rank (#75)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.jobId = "farmer";
        save.run.jobXP = 0;
        save.run.inventory = { flour: 5, egg: 1, milk: 9, sugar: 9, "medicinal-herb": 9 };
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      const cook = id => page.locator(`[data-action="work:farmer:cook:${id}"]`);
      const card = id => page.locator(".action-card", { has: cook(id) });

      await expect(cook("omelette")).toBeDisabled(); // 1 œuf sur 2
      for (const [id, rank] of [["pancakes", "Apprenti"], ["cake", "Initié"], ["feast", "Adepte"]]) {
        await expect(cook(id)).toBeDisabled();
        await expect(card(id)).toContainText(`Rang ${rank} requis`);
      }
      await page.evaluate(async () => (await import("/src/actions.js")).doAction("work:farmer:cook:cake"));
      expect((await getSave(page)).run.inventory.cake).toBeUndefined();

      const { age } = (await getSave(page)).run;
      await page.locator('[data-action-max="work:farmer:cook:bread"]').click();
      let { run } = await getSave(page);
      expect(run.inventory).toEqual({ flour: 1, egg: 1, milk: 9, sugar: 9, "medicinal-herb": 9, bread: 2 });
      expect(run.age).toBe(age);
      expect(run.jobXP).toBeGreaterThan(0);

      await patchSave(page, save => {
        save.run.jobXP = 45; // Adepte
        save.run.inventory = { flour: 4, egg: 4, milk: 4, sugar: 3 };
      });
      await page.getByRole("button", { name: "Actions" }).click();
      await page.getByRole("button", { name: "Travailler" }).click();
      await cook("feast").click();
      await cook("cake").click();
      await cook("pancakes").click();
      ({ run } = await getSave(page));
      expect(run.inventory).toEqual({ feast: 1, cake: 1, pancakes: 1 });
    });

    test("farm dishes heal, restore mana and the feast raises constitution (#75)", async ({ page }) => {
      await startNewRun(page);
      const results = {};
      for (const id of ["omelette", "pancakes", "cake", "feast"]) {
        await patchSave(page, (save, dish) => {
          save.run.hp = 10;
          save.run.mana = 0;
          save.run.stats.constitution = 4;
          save.run.inventory = { [dish]: 1 };
        }, id);
        await page.getByRole("button", { name: "Inventaire" }).click();
        await page.locator(`[data-use="${id}"]`).click();
        const { run } = await getSave(page);
        results[id] = [run.hp - 10, run.mana, run.stats.constitution - 4];
        expect(run.inventory).toEqual({});
      }
      expect(results).toEqual({ omelette: [30, 0, 0], pancakes: [35, 10, 0], cake: [60, 25, 0], feast: [0, 0, 0.5] });
    });

    test("allows curing diseases and restoring HP or mana in rest tab regardless of chosen class", async ({ page }) => {
      await startNewRun(page);

      for (const classId of ["none", "warrior", "mage"]) {
        await patchSave(page, (save, currentClassId) => {
          save.legacy.unlockedClasses = ["none", "warrior", "mage"];
          save.run.classId = currentClassId;
          save.run.jobId = "none";
          save.run.gold = 200;
          save.run.hp = 10;
          save.run.maxHp = 200;
          save.run.mana = 5;
          save.run.stats.magic = 50; // maxMana élevé (231) et manaRegen = 12
          save.run.stats.constitution = 0; // lifeRegen = 0
          save.run.diseases = [{ name: "Rhume", severity: "Légère", progression: 1 }];
        }, classId);

        await page.evaluate(() => {
          Math.random = () => 0.99;
        });

        await page.getByRole("button", { name: "Actions" }).click();
        await page.getByRole("button", { name: "Se reposer" }).click();

        // 1. Soin des maladies (25 or)
        await page.locator('[data-action="rest:cure"]').click();
        let saved = await getSave(page);
        expect(saved.run.diseases).toHaveLength(0);
        expect(saved.run.gold).toBe(175);
        await expect(page.locator('[data-action="rest:cure"]')).toBeDisabled();

        // 2. Soins revitalisants : +70 PV uniquement (35 or)
        const hpBeforeHpRest = saved.run.hp;
        const manaBeforeHpRest = saved.run.mana;
        await page.locator('[data-action="rest:hp"]').click();
        saved = await getSave(page);
        expect(saved.run.hp).toBe(hpBeforeHpRest + 70);
        expect(saved.run.mana).toBe(manaBeforeHpRest + 12); // régénération annuelle uniquement
        expect(saved.run.gold).toBe(140);

        // 3. Méditation arcanique : +80 mana uniquement (45 or)
        const hpBeforeManaRest = saved.run.hp;
        const manaBeforeManaRest = saved.run.mana;
        await page.locator('[data-action="rest:mana"]').click();
        saved = await getSave(page);
        expect(saved.run.hp).toBe(hpBeforeManaRest);
        expect(saved.run.mana).toBe(manaBeforeManaRest + 80 + 12);
        expect(saved.run.gold).toBe(95);

        // 4. Cure régénérante : +50 PV et +60 mana (55 or)
        const hpBeforeBoth = saved.run.hp;
        const manaBeforeBoth = saved.run.mana;
        await page.locator('[data-action="rest:both"]').click();
        saved = await getSave(page);
        expect(saved.run.hp).toBe(hpBeforeBoth + 50);
        expect(saved.run.mana).toBe(manaBeforeBoth + 60 + 12);
        expect(saved.run.gold).toBe(40);
      }
    });



test("rotates mercenary shop up to 3 unlocked companions every 10 years (#67)", async ({ page }) => {
      await startNewRun(page);

      // Début : au plus 3 mercenaires distincts proposés
      await page.getByRole("button", { name: "Commerce" }).click();
      await expect(page.locator("[data-buy-companion]")).toHaveCount(3);
      let saved = await getSave(page);
      expect(saved.run.companionShopStock).toHaveLength(3);
      expect(new Set(saved.run.companionShopStock).size).toBe(3);

      // À 19 ans -> action -> 20 ans : renouvellement sans mercenaires déjà débloqués
      await patchSave(page, save => {
        save.run.age = 19;
        save.run.unlockedCompanions = ["lyra", "kael"];
        save.run.companionShopStock = [];
      });

      await page.getByRole("button", { name: "Actions" }).click();
      await page.locator('[data-action="study:general"]').click();

      saved = await getSave(page);
      expect(saved.run.age).toBe(20);
      expect(saved.run.companionShopStock).toHaveLength(2);
      expect(saved.run.companionShopStock).toEqual(expect.arrayContaining(["sylva", "ignis"]));

      await page.getByRole("button", { name: "Commerce" }).click();
      await expect(page.locator("[data-buy-companion]")).toHaveCount(2);

      // Si tous les mercenaires sont débloqués -> 0 affiché
      await patchSave(page, save => {
        save.legacy.heritageDomains ||= {};
        save.legacy.heritageDomains.timeMastery = {
          currentLevel: 0,
          lastLevel: 20,
          lastXp: 0,
          lastAcquired: {},
          lastCharacter: "",
          permanent: {}
        };
        save.run.age = 29;
        save.run.diseases = [];
        save.run.unlockedCompanions = ["lyra", "kael", "sylva", "ignis"];
      });

      await page.getByRole("button", { name: "Actions" }).click();
      await page.locator('[data-action="study:general"]').click();

      saved = await getSave(page);
      expect(saved.run.companionShopStock).toEqual([]);
      await page.getByRole("button", { name: "Commerce" }).click();
      await expect(page.locator("[data-buy-companion]")).toHaveCount(0);
    });

    test("removes hired mercenaries and bound elementals from market display (#69)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.gold = 500;
        save.run.mana = 100;
        save.run.elementMastery.fire.xp = 5; // rang Apprenti
        save.run.companionShopStock = ["lyra", "kael", "sylva"];
      });

      await page.getByRole("button", { name: "Commerce" }).click();

      const lyraBtn = page.locator('[data-buy-companion="lyra"]');
      await expect(lyraBtn).toBeEnabled();
      await lyraBtn.click();
      await expect(lyraBtn).toHaveCount(0);
      await expect(page.locator("#tab-content")).not.toContainText("Engagé pour la vie");

      const fireElemBtn = page.locator('[data-unlock-elemental="elem-fire"]');
      await expect(fireElemBtn).toBeEnabled();
      await fireElemBtn.click();
      await expect(fireElemBtn).toHaveCount(0);
      await expect(page.locator("#tab-content")).not.toContainText("Invoqué pour la vie");

      const saved = await getSave(page);
      expect(saved.run.unlockedCompanions).toContain("lyra");
      expect(saved.run.companionShopStock).toEqual(["kael", "sylva"]);
      expect(saved.run.unlockedElementals).toContain("elem-fire");
    });

    test("randomizes initial shop items and mercenaries from existing catalogs", async ({ page }) => {
      await startNewRun(page);

      const check = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        const data = await import("/src/game-data.js");

        const stock = await import("/src/stock.js");
        const eligibleIds = stock.eligibleShopItems().map(i => i.id);
        const companionIds = data.COMPANIONS.map(c => c.id);
        const initialRun = state.save.run;

        const origRandom = Math.random;
        let firstRoll;
        let secondRoll;
        try {
          Math.random = () => 0;
          firstRoll = state.newRun();
          Math.random = () => 0.99;
          secondRoll = state.newRun();
        } finally {
          Math.random = origRandom;
        }

        return {
          expectedShopCount: data.GAME_CONFIG.BASE_SHOP_SLOTS,
          expectedCompanionCount: Math.min(data.GAME_CONFIG.COMPANION_SHOP_SLOTS, companionIds.length),
          eligibleIds,
          companionIds,
          initialShop: initialRun.shopStock,
          initialCompanions: initialRun.companionShopStock,
          firstShopIds: firstRoll.shopStock.map(e => e.id),
          secondShopIds: secondRoll.shopStock.map(e => e.id),
          firstCompanionIds: firstRoll.companionShopStock,
          secondCompanionIds: secondRoll.companionShopStock
        };
      });

      expect(check.initialShop).toHaveLength(check.expectedShopCount);
      check.initialShop.forEach(entry => {
        expect(check.eligibleIds).toContain(entry.id);
        expect(entry.sold).toBe(false);
      });

      expect(check.initialCompanions).toHaveLength(check.expectedCompanionCount);
      expect(new Set(check.initialCompanions).size).toBe(check.expectedCompanionCount);
      check.initialCompanions.forEach(id => {
        expect(check.companionIds).toContain(id);
      });

      expect(check.firstShopIds).not.toEqual(check.secondShopIds);
      expect(check.firstCompanionIds).not.toEqual(check.secondCompanionIds);
    });
}
