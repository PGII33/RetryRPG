import { expect, test } from "@playwright/test";
import { endLife, getSave, openPanel, patchSave, startNewRun } from "../helpers/test-utils.js";

const setRandom = (page, value) => page.evaluate(v => {
  Math.random = () => v;
}, value);

export function registerBoardTests() {
  test.describe("Plateau, répétition et panneaux", () => {
    test("repeats a yearly action the requested number of times, then again with Espace", async ({ page }) => {
      await startNewRun(page);
      await setRandom(page, 0.99);
      await page.locator('[data-repeat="5"]').click();
      await page.keyboard.press("q");
      expect((await getSave(page)).run.age).toBe(21);
      await page.locator('[data-repeat="1"]').click();
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("Space");
      expect((await getSave(page)).run.age).toBe(22);
    });

    test("stops repeating before the deadly age but still allows single years", async ({ page }) => {
      await startNewRun(page);
      await setRandom(page, 0.99);
      await page.locator('[data-repeat="Infinity"]').click();
      await page.locator('[data-action="train:physical"]').click();
      expect((await getSave(page)).run.age).toBe(26); // Espérance de 30 ans : âge mortel à 27 ans
      await expect(page.locator("#tip")).toContainText("l'âge mortel commence à 27 ans");
      await page.locator('[data-action="train:physical"]').click();
      expect((await getSave(page)).run.age).toBe(27);
    });

    test("stops repeating as soon as a disease appears or worsens", async ({ page }) => {
      await startNewRun(page);
      const repeat = () => page.evaluate(async () => {
        const { save } = await import("/src/state.js");
        const { repeatAction } = await import("/src/repeat.js");
        const { completeAction } = await import("/src/actions.js");
        const result = repeatAction(() => completeAction("Année"), 10);
        return { ...result, diseases: save.run.diseases };
      });
      await setRandom(page, 0.05);
      const caught = await repeat();
      expect(caught).toMatchObject({ done: 1, reason: "Rhume contracté(e) (légère)" });

      await patchSave(page, save => {
        save.run.diseases = [{ name: "Rhume", severity: "Légère", progression: 3 }];
      });
      await setRandom(page, 0.3);
      expect(await repeat()).toMatchObject({ done: 1, reason: "Rhume aggravé(e) (modérée)" });
    });

    test("cures a disease from the status bar", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.diseases = [{ name: "Rhume", severity: "Légère", progression: 1 }];
      });
      await setRandom(page, 0.99);
      await page.locator("[data-cure]").click();
      await expect(page.locator("[data-cure]")).toHaveCount(0);
      expect((await getSave(page)).run).toMatchObject({ diseases: [], gold: 15 });
    });

    test("an overflowing family keeps its size and its pinned actions", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.jobId = "blacksmith";
        save.run.gold = 1000;
        ["iron-sword", "oak-staff", "war-hammer", "leather-hood", "guardian-mail", "traveler-boots", "wisdom-ring", "iron-helm",
          "scale-cuirass", "iron-greaves", "iron-buckler", "wind-feather"].forEach(id => (save.run.inventory[id] = 1));
        save.run.inventory.ore = 5;
      });
      const work = page.locator(".work");
      await expect(work.locator("[data-action]")).toHaveCount(9);
      await expect(work.locator(".more")).toHaveText("Tout voir : 5 de plus");
      const hidden = 'work:blacksmith:upgrade:wind-feather';
      await expect(work.locator(`[data-action="${hidden}"]`)).toHaveCount(0);

      await work.locator(".more").click();
      await expect(page.locator("#side-panel .action-card")).toHaveCount(14);
      await page.locator(`[data-pin="${hidden}"]`).click();
      await expect(work.locator(`[data-action="${hidden}"]`)).toBeVisible();
      expect((await getSave(page)).legacy.pinnedActions).toEqual([hidden]);
    });

    test("the board keeps its layout and unique shortcuts in a crowded late game", async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 });
      await startNewRun(page);
      const heights = [];
      for (const job of ["none", "farmer", "merchant", "gambler", "scholar", "blacksmith", "alchemist"]) {
        await page.evaluate(async jobId => {
          const { save, persist } = await import("/src/state.js");
          const { ITEMS, COMPANIONS, ELEMENTALS } = await import("/src/game-data.js");
          const r = save.run;
          Object.keys(r.stats).forEach(id => (r.stats[id] = 30));
          Object.values(r.elementMastery).forEach(mastery => (mastery.xp = 500));
          Object.assign(r, { jobId, classId: "mage", classHistory: ["mage"], gold: 5000 });
          r.diseases = [{ name: "Fièvre des marais", severity: "Modérée", progression: 1 }];
          r.inventory = Object.fromEntries(ITEMS.map(item => [item.id, 3]));
          r.unlockedCompanions = r.selectedCompanions = COMPANIONS.map(c => c.id);
          r.unlockedElementals = r.selectedElementals = ELEMENTALS.map(e => e.id);
          persist();
        }, job);
        await page.reload();
        const layout = await page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect();
          const keys = [...document.querySelectorAll("#game-screen [data-key]")].map(el => el.dataset.key);
          const menus = document.querySelector(".menus");
          return {
            families: Math.round(box(".families").height),
            low: box(".low").height,
            foot: box("#foot").bottom <= window.innerHeight,
            pageScroll: document.documentElement.scrollHeight - window.innerHeight,
            // Les menus s'alignent à droite : un débordement les coupe à gauche, hors de scrollWidth.
            menuOverflow: menus.getBoundingClientRect().left - menus.querySelector(".menu:not(.phone-only)").getBoundingClientRect().left,
            duplicateKeys: keys.filter((key, i) => keys.indexOf(key) !== i)
          };
        });
        expect(layout, job).toMatchObject({ foot: true, pageScroll: 0, duplicateKeys: [] });
        expect(layout.menuOverflow, job).toBeLessThanOrEqual(0);
        expect(layout.low, job).toBeGreaterThan(200);
        heights.push(layout.families);
      }
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(4);
    });

    test("highlights the actions that raise a statistic", async ({ page }) => {
      await startNewRun(page);
      await page.locator('[data-goal="agility"]').click();
      await expect(page.locator(".tile", { has: page.locator('[data-action="train:physical"]') })).toHaveClass(/hit/);
      await expect(page.locator(".tile", { has: page.locator('[data-action="study:general"]') })).toHaveClass(/miss/);
    });

    test("compares and equips items slot by slot, from the bag or the market", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.gold = 100;
        save.run.stats.strength = 6;
        save.run.inventory = { "iron-sword": 1, "wood-axe": 1 };
        save.run.equipment = { main: "wood-axe" };
        save.run.shopStock = [{ id: "iron-buckler", sold: false }];
      });
      await openPanel(page, "equipment");
      const options = page.locator(".gear-option");
      await expect(options.first()).toContainText("Épée de fer");
      await expect(options.first()).toContainText("+2 Précision");
      await expect(options.first()).toContainText("-1 Dégâts");
      await options.first().getByRole("button", { name: "Équiper" }).click();

      await page.locator('[data-slot="off"]').click();
      await page.locator("[data-buy-equip]").click();
      const { run } = await getSave(page);
      expect(run.equipment).toEqual({ main: "iron-sword", off: "iron-buckler" });
      expect(run.gold).toBe(42);
    });

    test("the journal can be filtered, searched and opened on a past life", async ({ page }) => {
      await startNewRun(page, { name: "Aïeule" });
      await endLife(page);
      await page.getByRole("button", { name: "Passer à la vie suivante" }).click();
      await startNewRun(page, { name: "Nora" });
      await patchSave(page, save => {
        save.run.log = ["18 ans : Achat : Pain x1.", "17 ans : Combat remporté dans Forêt ancienne.", "16 ans : Naissance."];
      });
      await openPanel(page, "journal");
      const entries = page.locator("#side-panel .log li");
      await expect(entries).toHaveCount(3);
      await page.locator('[data-journal-kind="trade"]').click();
      await expect(entries).toHaveText(/Achat/);
      await page.locator('[data-journal-kind="all"]').click();
      await page.locator("#journal-search").pressSequentially("forêt");
      await expect(entries).toHaveCount(1);
      await expect(page.locator("#journal-search")).toBeFocused();
      await page.locator("#journal-search").fill("");
      await page.locator("#journal-life").selectOption({ label: "Aïeule, 16 ans" });
      await expect(entries.first()).toContainText("volontairement");
    });

    test("combat shows who acted, on whom and with what effect", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.agility = 20;
        save.run.stats.strength = 6;
      });
      await setRandom(page, 0.5);
      await page.locator('[data-combat-zone="forest"]').click();
      await expect(page.locator(".forecast")).toContainText("≈");
      await page.locator('[data-attack="punch"]').click();
      const steps = page.locator(".round li");
      await expect(steps.filter({ hasText: "Coup de poing" })).toContainText(/→ .+−\d+/);
      await expect(page.locator(".unit.foe .delta")).toHaveText(/−\d+/);
    });

    test("full auto plays the whole fight and returns to the board", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.strength = 60;
      });
      await page.locator('[data-combat-zone="forest"]').click();
      await page.locator('[data-full-auto="on"]').click();
      await expect(page.locator(".families")).toBeVisible();
      const { run } = await getSave(page);
      expect(run.allyAutoModes.player).toBe(true);
      expect(run.clearedZones).toEqual(["forest"]);
    });

    test("an exploration can turn into an ambush where the enemy strikes first (#93)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.stats.agility = 30;
      });
      await setRandom(page, 0);
      await page.locator('[data-repeat="5"]').click();
      await page.locator('[data-explore-zone="forest"]').click();
      await expect(page.locator("#game-screen")).toContainText("Embuscade dans Forêt ancienne");
      const combat = await page.evaluate(async () => {
        const state = await import("/src/state.js");
        return { first: state.combat.turnQueue[0].side, explorations: state.save.run.explorations, age: state.save.run.age };
      });
      expect(combat).toEqual({ first: "enemy", explorations: 0, age: 16 });
    });

    test("a consumable used in combat takes the turn (#49)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.hp = 40;
        save.run.stats.agility = 20;
      });
      await setRandom(page, 0.5);
      await page.locator('[data-combat-zone="forest"]').click();
      await page.locator(".combat-items summary").click();
      await page.locator('[data-combat-use="health-potion"]').click();
      await expect(page.locator(".battle-log")).toContainText("Utilisation : Potion de soin");
      await expect(page.locator(".battle-log")).toContainText("inflige");
      const { run } = await getSave(page);
      expect(run.inventory["health-potion"]).toBeUndefined();
      expect(run.hp).toBeGreaterThan(40);
    });

    test("the death recap lists what this life brought to the lineage (#71)", async ({ page }) => {
      await startNewRun(page);
      await patchSave(page, save => {
        save.run.inventory["old-gem"] = 1;
        save.run.weaponMastery.sword.xp = 25;
        save.run.discoveredZones = ["forest"];
        save.legacy.discoveries = ["forest"];
      });
      await endLife(page);
      const recap = page.locator(".novelties");
      await expect(recap).toContainText("Zones découvertes (1) : Forêt ancienne");
      await expect(recap).toContainText("Objets obtenus");
      await expect(recap).toContainText("Niveaux jamais atteints");
    });

    test("the help lists every statistic with ways to raise it", async ({ page }) => {
      await startNewRun(page);
      await openPanel(page, "help");
      await expect(page.locator(".help-stat")).toHaveCount(6);
      await expect(page.locator('.help-stat[data-goal="agility"]')).toContainText("Explorer une zone +0.2");
    });
  });
}
