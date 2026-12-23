import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const STORAGE_KEY = "retry-rpg-save-v2";

async function readStoredSave(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null"), STORAGE_KEY);
}

test.describe("Import / Export de sauvegarde", () => {
  test("exports, resets, restores a save JSON and enforces validation rules", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", err => pageErrors.push(err.message));

    await page.goto("/index.html");
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    expect(pageErrors).toEqual([]);
    await expect(page.locator("#class-options input").first()).toBeVisible();

    // 1. Démarrage via le vrai flux UI puis ajustement de la fixture
    await page.getByRole("textbox", { name: "Nom du personnage" }).fill("ArchiveTest");
    await page.getByRole("button", { name: "Commencer à 16 ans" }).click();
    await expect(page.locator("#game-screen")).toBeVisible();

    await page.evaluate(key => {
      const current = JSON.parse(localStorage.getItem(key));
      current.run.gold = 777;
      current.run.age = 24;
      current.run.classId = "warrior";
      current.run.classHistory = ["warrior"];
      current.legacy.deaths = 3;
      current.legacy.unlockedClasses = ["none", "warrior"];
      localStorage.setItem(key, JSON.stringify(current));
    }, STORAGE_KEY);

    await page.reload();
    expect(pageErrors).toEqual([]);
    await expect(page.locator("#game-screen")).toBeVisible();

    await page.locator('[data-panel="game"]').click();
    const exportButton = page.getByRole("button", { name: "Exporter" });
    const importButton = page.getByRole("button", { name: "Importer" });
    await expect(exportButton).toBeVisible();
    await expect(importButton).toBeVisible();

    // 2. Export JSON
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      exportButton.click()
    ]);

    expect(download.suggestedFilename()).toMatch(/^retryrpg-save-\d{4}-\d{2}-\d{2}\.json$/);
    const exportedRaw = await readFile(await download.path(), "utf8");
    const exported = JSON.parse(exportedRaw);
    expect(exported.schema).toBe(3);
    expect(exported.run.name).toBe("ArchiveTest");
    expect(exported.run.gold).toBe(777);
    expect(exported.run.age).toBe(24);
    expect(exported.legacy.deaths).toBe(3);

    // 3. Effacement localStorage puis rechargement
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    expect(pageErrors).toEqual([]);
    expect((await readStoredSave(page)).run).toBeNull();

    const fileInput = page.locator("[data-import-save-input]");

    // 4. Import valide
    await fileInput.setInputFiles({
      name: "save.json",
      mimeType: "application/json",
      buffer: Buffer.from(exportedRaw, "utf8")
    });

    await expect(page.locator("#toast")).toContainText("Sauvegarde importée.");
    await expect(page.locator("#game-screen")).toBeVisible();
    await expect(page.locator("#save-status")).toContainText("Sauvegardé à l'instant");

    const restored = await readStoredSave(page);
    expect(restored.run.name).toBe("ArchiveTest");
    expect(restored.run.gold).toBe(777);
    expect(restored.run.age).toBe(24);
    expect(restored.legacy.deaths).toBe(3);
    expect(restored.legacy.unlockedClasses).toContain("warrior");

    // 5. Rejets : fichier vide, JSON invalide, structure invalide
    await fileInput.setInputFiles({
      name: "empty.json",
      mimeType: "application/json",
      buffer: Buffer.alloc(0)
    });
    await expect(page.locator("#toast")).toContainText("Fichier ou texte de sauvegarde vide.");

    await fileInput.setInputFiles({
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from("{invalid json", "utf8")
    });
    await expect(page.locator("#toast")).toContainText("JSON invalide");

    await fileInput.setInputFiles({
      name: "bad-legacy.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ legacy: null, run: null }), "utf8")
    });
    await expect(page.locator("#toast")).toContainText("Structure de sauvegarde invalide");

    await fileInput.setInputFiles({
      name: "bad-run.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ legacy: {}, run: [] }), "utf8")
    });
    await expect(page.locator("#toast")).toContainText("Structure de sauvegarde invalide");

    const afterInvalid = await readStoredSave(page);
    expect(afterInvalid.run.name).toBe("ArchiveTest");
    expect(afterInvalid.run.gold).toBe(777);

    // 6. Blocage pendant un combat actif
    await page.evaluate(async () => {
      const state = await import("/src/state.js");
      state.setCombat({ active: true });
    });

    await fileInput.setInputFiles({
      name: "during-combat.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          schema: 3,
          legacy: { deaths: 99 },
          run: { ...exported.run, name: "ShouldNotLoad", gold: 999 }
        }),
        "utf8"
      )
    });
    await expect(page.locator("#toast")).toContainText("Impossible d'importer une sauvegarde pendant un combat.");

    const afterCombatBlock = await readStoredSave(page);
    expect(afterCombatBlock.run.name).toBe("ArchiveTest");
    expect(afterCombatBlock.run.gold).toBe(777);

    await page.evaluate(async () => {
      const state = await import("/src/state.js");
      state.setCombat(null);
    });

    expect(pageErrors).toEqual([]);
  });
});
