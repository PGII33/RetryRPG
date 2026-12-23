import { expect, test } from "@playwright/test";
import { endLife, getSave, openPanel, patchSave, startNewRun } from "../helpers/test-utils.js";

/** Remplace les quêtes de la partie par des fiches connues. */
const setQuests = (page, { active = [], offers = [] }, extra = {}) => patchSave(page, (save, arg) => {
  const complete = (quest, i) => ({ uid: i + 1, need: 1, progress: 0, gold: 0, item: null, giver: "Test", deadline: null, ...quest });
  save.run.quests = {
    active: arg.active.map(complete),
    offers: arg.offers.map((quest, i) => complete(quest, i + 10)),
    nextUid: 100,
    completed: 0
  };
  Object.assign(save.run, arg.extra);
}, { active, offers, extra });

const freezeRandom = page => page.evaluate(() => {
  Math.random = () => 0.99;
});

export function registerQuestTests() {
  test.describe("Quêtes", () => {
    test("offers feasible quests at birth and renews them every three years", async ({ page }) => {
      await startNewRun(page);
      const { run } = await getSave(page);
      expect(run.quests.offers).toHaveLength(3);
      await expect(page.locator(".pane-quests .quest")).toHaveCount(3);

      const rolls = await page.evaluate(async () => {
        const { save } = await import("/src/state.js");
        const { refreshQuestOffers } = await import("/src/quests.js");
        const { isZoneLocked } = await import("/src/activities.js");
        const { zoneById, item } = await import("/src/catalog.js");
        const seen = [];
        for (let i = 0; i < 200; i++) {
          refreshQuestOffers();
          seen.push(...save.run.quests.offers);
        }
        return {
          types: [...new Set(seen.map(q => q.type))].sort(),
          locked: seen.filter(q => q.zone && isZoneLocked(zoneById(q.zone))).length,
          unpaid: seen.filter(q => !(q.gold > 0) && !item(q.item)).length,
          badTrades: seen.filter(q => q.type === "trade" && q.cost >= item(q.item).price).length
        };
      });
      expect(rolls).toEqual({ types: ["deliver", "explore", "hunt", "trade"], locked: 0, unpaid: 0, badTrades: 0 });

      await setQuests(page, {}, { age: 17 });
      await freezeRandom(page);
      await page.locator('[data-action="train:physical"]').click();
      expect((await getSave(page)).run.quests.offers.length).toBeGreaterThan(0); // 18 ans
    });

    test("accepts, abandons and limits the followed quests", async ({ page }) => {
      await startNewRun(page);
      const hunt = target => ({ type: "hunt", target, zone: "forest", need: 2, progress: 1, gold: 30 });
      await setQuests(page, {
        active: [hunt("ancient-wolf"), hunt("goblin-prowler"), hunt("cave-bat")],
        offers: [{ type: "explore", target: "forest", zone: "forest", gold: 20 }, { type: "explore", target: "ruins", zone: "ruins", gold: 20 }]
      });
      await page.locator('[data-quest-accept="11"]').click();
      await page.locator('[data-quest-accept="12"]').click();
      await expect(page.locator("#toast")).toContainText("Vous suivez déjà 4 quêtes");
      expect((await getSave(page)).run.quests.active).toHaveLength(4);

      await page.locator('[data-quest-drop="1"]').click();
      const { quests } = (await getSave(page)).run;
      expect(quests.active.map(q => q.uid)).toEqual([2, 3, 11]);
      expect(quests.offers.find(q => q.uid === 1).progress).toBe(0);
    });

    test("a hunt counts each defeated monster and pays its gold", async ({ page }) => {
      await startNewRun(page);
      await setQuests(page, { active: [{ type: "hunt", target: "goblin-prowler", zone: "forest", gold: 50 }] }, { gold: 10 });
      await page.evaluate(async () => {
        const { save } = await import("/src/state.js");
        save.run.stats.strength = 200;
        Math.random = () => 0.5; // Second groupe de la forêt : un gobelin
      });
      await expect(page.locator('.zone-tile', { hasText: "Forêt ancienne" })).toContainText("Quête 0/1");
      await page.locator('[data-combat-zone="forest"]').click();
      await page.locator('[data-full-auto="on"]').click();
      await page.locator('[data-quest-claim="1"]').click();
      const { run, legacy } = await getSave(page);
      expect(run.gold).toBe(60);
      expect(legacy.goldEarned).toBe(50);
      expect(run.quests).toMatchObject({ active: [], completed: 1 });
    });

    test("an exploration quest advances with repeated explorations and gives its item", async ({ page }) => {
      await startNewRun(page);
      await setQuests(page, { active: [{ type: "explore", target: "forest", zone: "forest", need: 3, item: "lucky-coin" }] });
      await freezeRandom(page);
      await page.locator('[data-repeat="5"]').click();
      await page.locator('[data-explore-zone="forest"]').click();
      await expect(page.locator("#event-log")).toContainText("Quête prête à rendre : Explorer Forêt ancienne ×3");
      await page.locator('[data-quest-claim="1"]').click();
      expect((await getSave(page)).run.inventory["lucky-coin"]).toBe(1);
    });

    test("a delivery follows the bag and takes the items when it is handed in", async ({ page }) => {
      await startNewRun(page);
      await setQuests(page, { active: [{ type: "deliver", target: "ore", need: 3, gold: 40, item: "health-potion" }] }, { gold: 0, inventory: { ore: 2 } });
      await expect(page.locator(".quest")).toContainText("2 / 3");
      await expect(page.locator("[data-quest-claim]")).toHaveCount(0);
      await patchSave(page, save => {
        save.run.inventory.ore = 4;
      });
      await page.locator('[data-quest-claim="1"]').click();
      const { run } = await getSave(page);
      expect(run.inventory).toEqual({ ore: 1, "health-potion": 1 });
      expect(run.gold).toBe(40);
    });

    test("a trade spends gold at once and requires enough of it", async ({ page }) => {
      await startNewRun(page);
      const offers = [{ type: "trade", target: "wisdom-ring", item: "wisdom-ring", cost: 90 }];
      await setQuests(page, { offers }, { gold: 80 });
      await expect(page.locator('[data-quest-accept="11"]')).toBeDisabled();
      await setQuests(page, { offers }, { gold: 100, goldSpent: 0 });
      await page.locator('[data-quest-accept="11"]').click();
      const { run } = await getSave(page);
      expect(run).toMatchObject({ gold: 10, goldSpent: 90 });
      expect(run.inventory["wisdom-ring"]).toBe(1);
      expect(run.quests.offers).toEqual([]);
    });

    test("unfinished quests expire after their deadline, finished ones wait", async ({ page }) => {
      await startNewRun(page);
      const quest = { type: "explore", zone: "forest", gold: 20, deadline: 19 };
      await setQuests(page, { active: [{ ...quest, target: "forest" }, { ...quest, target: "ruins", progress: 1 }] }, { age: 19 });
      await freezeRandom(page);
      await page.locator('[data-action="train:physical"]').click();
      expect((await getSave(page)).run.quests.active.map(q => q.target)).toEqual(["ruins"]);
      await expect(page.locator("#event-log")).toContainText("Quête expirée : Explorer Forêt ancienne");
    });

    test("quests are lost on death and older or damaged saves are repaired", async ({ page }) => {
      await startNewRun(page);
      await setQuests(page, { active: [{ type: "explore", target: "forest", zone: "forest", gold: 777 }] });
      await endLife(page);
      await page.getByRole("button", { name: "Passer à la vie suivante" }).click();
      await startNewRun(page);
      expect((await getSave(page)).run.quests).toMatchObject({ active: [], completed: 0 });

      await patchSave(page, save => {
        save.run.quests = { active: [{ uid: 1, type: "hunt", target: "inconnu", need: 1, gold: 5 }, null], offers: "x" };
      });
      await expect(page.locator(".pane-quests")).toContainText("Aucune quête proposée");
      await patchSave(page, save => {
        delete save.run.quests;
      });
      await expect(page.locator(".families")).toBeVisible();
    });

    test("quests have their own menu on a phone and their own journal filter", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 760 });
      await startNewRun(page);
      await setQuests(page, { active: [{ type: "explore", target: "forest", zone: "forest", progress: 1, gold: 20 }] });
      await expect(page.locator('[data-panel="quests"] .dot')).toHaveText("1");
      await openPanel(page, "quests");
      await page.locator('#side-panel [data-quest-claim="1"]').click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.locator("[data-close-panel]").click();
      await openPanel(page, "journal");
      await page.locator('[data-journal-kind="quest"]').click();
      await expect(page.locator("#side-panel .log li")).toHaveText([/Quête terminée/]);
    });
  });
}
