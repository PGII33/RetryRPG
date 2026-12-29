import { test } from "@playwright/test";
import { resetBrowserSave } from "./helpers/test-utils.js";
import { registerLifecycleUiTests } from "./suites/lifecycle-ui.js";
import { registerProgressionLegacyTests } from "./suites/progression-legacy.js";
import { registerClassesJobsTests } from "./suites/classes-jobs.js";
import { registerAllUnlocksTests } from "./suites/unlocks-all.js";
import { registerActionsEconomyTests } from "./suites/actions-economy.js";
import { registerCombatStatusesTests } from "./suites/combat-statuses.js";
import { registerBoardTests } from "./suites/board.js";
import { registerQuestTests } from "./suites/quests.js";
import { registerCodexTests } from "./suites/codex.js";
import { registerUiFeedbackTests } from "./suites/ui-feedback.js";
import { registerDuoTests } from "./suites/duo.js";

test.beforeEach(async ({ page }) => {
  await resetBrowserSave(page);
});

registerLifecycleUiTests();
registerProgressionLegacyTests();
registerClassesJobsTests();
registerAllUnlocksTests();
registerActionsEconomyTests();
registerCombatStatusesTests();
registerBoardTests();
registerQuestTests();
registerCodexTests();
registerUiFeedbackTests();
registerDuoTests();
