import { expect, test } from "@playwright/test";
import { getSave, openPanel, patchSave, startNewRun } from "../helpers/test-utils.js";

const confirm = page => page.locator("#confirm-dialog [data-dialog-confirm]").click();

/** Ouvre deux joueurs reliés par WebRTC, chacun avec la partie préparée par `setup`. */
async function connectPlayers(browser, hostSetup, guestSetup) {
  const context = await browser.newContext();
  const pages = [await context.newPage(), await context.newPage()];
  const [host, guest] = pages;
  // Les deux pages partagent le même stockage : chacune garde sa partie sous sa propre clé.
  await guest.addInitScript(() => {
    const key = name => `guest:${name}`;
    const { getItem, setItem } = Storage.prototype;
    Storage.prototype.getItem = function (name) { return getItem.call(this, key(name)); };
    Storage.prototype.setItem = function (name, value) { setItem.call(this, key(name), value); };
  });
  for (const [page, name, setup] of [[host, "Ari", hostSetup], [guest, "Mia", guestSetup]]) {
    await page.goto("/");
    await startNewRun(page, { name });
    if (setup) await page.evaluate(setup);
    await openPanel(page, "duo");
  }
  await host.locator("[data-coop-create]").click();
  await expect(host.locator("#coop-local-code")).toHaveValue(/.+/);
  await guest.locator("#coop-offer-input").fill(await host.locator("#coop-local-code").inputValue());
  await guest.locator("[data-coop-join]").click();
  await expect(guest.locator("#coop-local-code")).toHaveValue(/.+/);
  await host.locator("#coop-answer-input").fill(await guest.locator("#coop-local-code").inputValue());
  await host.locator("[data-coop-accept]").click();
  await expect(host.locator(".coop-panel")).toContainText("Mia", { timeout: 7000 });
  await expect(guest.locator(".coop-panel")).toContainText("Ari", { timeout: 7000 });
  return { context, host, guest };
}

/** État de la partie en mémoire : les deux pages partagent le stockage du navigateur. */
const runOf = page => page.evaluate(async () => (await import("/src/state.js")).save.run);

export function registerDuoTests() {
  test.describe("Jeu à deux", () => {
    test("a boss grows with the number of players and strikes allies before players", async ({ page }) => {
      await startNewRun(page);
      const result = await page.evaluate(async () => {
        const { buildBoss, createCombat, executeEnemyTurn, buildPlayerAlly, buildCompanionAlly } = await import("/src/combat.js");
        const { save, setCombat } = await import("/src/state.js");
        const solo = buildBoss("frost-colossus-hunt", 1);
        const duo = buildBoss("frost-colossus-hunt", 2);
        const allies = [buildPlayerAlly(save.run), buildCompanionAlly("sylva", 1, save.run)];
        const boss = { ...duo, attacks: ["titan-fist"] };
        setCombat(createCombat({ zone: { difficulty: 8 }, coopEncounterId: "test", allies, enemies: [boss], log: [] }));
        const targets = new Set();
        for (let i = 0; i < 30; i++) {
          allies.forEach(ally => (ally.hp = 9999));
          save.run.hp = 9999;
          executeEnemyTurn(0);
          targets.add((await import("/src/state.js")).combat.lastTargetId);
        }
        setCombat(null);
        return { hp: [solo.maxHp, duo.maxHp], power: [solo.power, duo.power], targets: [...targets] };
      });
      expect(result).toEqual({ hp: [320, 640], power: [14, 18], targets: ["ally-1"] });
    });

    test("a refused duel changes nothing", async ({ browser }) => {
      const { context, host, guest } = await connectPlayers(browser);
      await host.locator("[data-coop-duel]").click();
      await confirm(host);
      await guest.locator("#confirm-dialog [data-dialog-cancel]").click();
      await expect(host.locator("[data-coop-duel]")).toBeVisible();
      expect((await runOf(host)).age).toBe(16);
      expect((await runOf(guest)).age).toBe(16);
      await context.close();
    });

    for (const loser of ["guest", "host"]) {
      test(`a duel kills the ${loser} and hands the belongings to the winner`, async ({ browser }) => {
        const rich = async () => {
          const { save, persist } = await import("/src/state.js");
          Object.assign(save.run, { gold: 500, inventory: { "iron-sword": 1 } });
          save.legacy.itemUpgrades["iron-sword"] = 2;
          persist();
        };
        const strong = async () => {
          const { save, persist } = await import("/src/state.js");
          Object.assign(save.run, { gold: 10, inventory: {} });
          save.run.stats.strength = 400;
          save.run.stats.agility = 40;
          persist();
        };
        const { context, host, guest } = await connectPlayers(browser, loser === "host" ? rich : strong, loser === "guest" ? rich : strong);
        await host.evaluate(() => { Math.random = () => 0.5; });
        await host.locator("[data-coop-duel]").click();
        await confirm(host);
        await confirm(guest);
        const [winnerPage, loserPage] = loser === "guest" ? [host, guest] : [guest, host];
        await expect(winnerPage.locator("#game-screen")).toContainText("Duel à mort");
        await winnerPage.locator('[data-attack="punch"]').click();

        await expect(loserPage.locator("#death-screen")).toContainText("Vaincu en duel");
        await expect.poll(async () => (await runOf(winnerPage)).gold).toBe(510);
        const winner = await runOf(winnerPage);
        expect(winner.inventory["iron-sword"]).toBe(1);
        expect(winner.age).toBe(17);
        expect(await winnerPage.evaluate(async () => (await import("/src/state.js")).save.legacy.itemUpgrades)).toEqual({});
        await context.close();
      });
    }
  });
}
