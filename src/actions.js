import { GAME_CONFIG, CLASSES, JOBS, STATS, WEAPONS, ELEMENTS, ITEMS, ATTACKS, RANDOM_NAMES, ZONES, MASTERY_DOMAINS, MASTERY_LEVELS, BASE_JOB_XP, BASE_TRAIN_XP, GAMBLER_BETS } from "./game-data.js";
import { notify, statName, fmtGold, item, itemName, gamblerBetAmount, estimatedAlchemistHarvest, countBlacksmithMaterials } from "./game-helpers.js";
import { save, persist, runState, qty, addItem, removeItem, grantRunItem, setSaveRun, setCombat, newRun, combat, setLastDeathSummary, equippedBonuses } from "./state.js";
import { totals, lifeExpectancy, level, masteryText, growthXp, historicalLevel, recordLegacyMasteries, estimatedWork } from "./formulas.js";
import { classLineage, canChangeClass, elementalStudyGain, availableTraining, STUDIES, TRAINING, merchantTradeItems, REST_OPTIONS } from "./activities.js";
import { learnAttack, ensureClassAttack, grantStartingEquipment, startingEquipmentForClass, applyHeritageStartingMasteries } from "./progression.js";
import { spendGold, refreshShop, addShopItem, consumeAlchemistIngredients, refreshCompanionShop } from "./economy.js";
import { renderGame, renderCreate, renderDeath } from "./ui.js";

export * from "./economy.js";

export function log(text) {
  save.run.log.unshift(`${save.run.age} ans : ${text}`);
}

export function unlockChecks() {
  if (!save.run) return;
  const before = [...save.legacy.unlockedClasses, ...save.legacy.unlockedJobs];
  Object.entries(CLASSES).forEach(([id, c]) => {
    if (!save.legacy.unlockedClasses.includes(id) && c.unlock({ run: save.run, legacy: save.legacy })) {
      save.legacy.unlockedClasses.push(id);
      log(`Connaissance acquise : classe ${c.name} débloquée.`);
      notify(`${c.name} débloqué !`);
    }
  });
  Object.entries(JOBS).forEach(([id, j]) => {
    if (!save.legacy.unlockedJobs.includes(id) && j.unlock({ run: save.run, legacy: save.legacy })) {
      save.legacy.unlockedJobs.push(id);
      log(`Métier débloqué : ${j.name}.`);
      notify(`${j.name} débloqué !`);
    }
  });
  return before.length !== save.legacy.unlockedClasses.length + save.legacy.unlockedJobs.length;
}

export function gainStat(key, amount = 0.1) {
  save.run.stats[key] += amount;
}

export function gainClassXp(base, domainId = null) {
  if (!save.run || save.run.classId === "none" || base <= 0) return 0;
  const current = save.run.classId;
  let currentGain = 0;
  const domains = domainId ? [domainId] : classLineage(current);
  domains.forEach(id => {
    if (!CLASSES[id]) return;
    const gained = growthXp(base, id);
    const beforeXp = save.run.classXPById[id] || 0;
    save.run.classXPById[id] = beforeXp + gained;
    if (id === current) {
      save.run.classXP = save.run.classXPById[id];
      currentGain = gained;
    }
    if (level(save.run.classXPById[id]) > level(beforeXp)) {
      log(`Niveau de classe atteint : ${CLASSES[id].name} · ${masteryText({ xp: save.run.classXPById[id] })}.`);
    }
  });
  return currentGain;
}

export function gainJobXp(base) {
  if (!save.run || save.run.jobId === "none" || base <= 0) return 0;
  const gained = growthXp(base, save.run.jobId);
  const beforeXp = save.run.jobXP || 0;
  save.run.jobXP = beforeXp + gained;
  if (level(save.run.jobXP) > level(beforeXp)) {
    log(`Niveau de métier atteint : ${JOBS[save.run.jobId].name} · ${masteryText({ xp: save.run.jobXP })}.`);
  }
  return gained;
}

export function gainMastery(kind, id, amount = 1) {
  const d = save.run[kind][id];
  const beforeLevel = level(d.xp);
  const histLevel = historicalLevel(id);
  const masteryBonus = +(Math.max(beforeLevel, histLevel) * 0.5).toFixed(2);
  const totalAmount = +(amount + masteryBonus).toFixed(2);
  d.xp = +(d.xp + totalAmount).toFixed(2);

  const unlocks =
    kind === "elementMastery"
      ? { fire: ["fire"], ice: ["ice"], wind: ["wind"], earth: ["earth"], darkness: ["darkness"] }
      : { sword: ["slash"], spear: ["pierce"], hammer: ["smash"], bow: ["shot"], catalyst: ["wind"] };
  const technique = unlocks[id]?.[0];
  if (technique && d.xp >= 8 && !save.run.learned.includes(technique)) {
    learnAttack(save.run, technique);
    log(`Technique débloquée : ${ATTACKS.find(a => a.id === technique)?.name}.`);
  }

  const label =
    kind === "weaponMastery"
      ? WEAPONS[id]
      : kind === "elementMastery"
        ? ELEMENTS[id]
        : MASTERY_DOMAINS[id]?.label || id;

  if (level(d.xp) > beforeLevel) {
    log(`Niveau de compétence atteint : ${label} · ${masteryText(d)}.`);
  }
  return totalAmount;
}

export function contractDisease() {
  if (save.run.diseases.length) return;
  const names = [
    ["Rhume", "Légère", 1],
    ["Fièvre des marais", "Modérée", 2],
    ["Peste grise", "Grave", 3]
  ];
  const d = names[Math.floor(Math.random() * names.length)];
  save.run.diseases.push({ name: d[0], severity: d[1], progression: d[2] });
  log(`Maladie contractée : ${d[0]} (${d[1]}).`);
  notify(`Vous avez contracté une maladie : ${d[0]} (${d[1]}) !`);
}

export function deathCauseCategory(reason = "") {
  const lower = String(reason).toLowerCase();
  if (lower.includes("volontairement") || lower.includes("suicide")) return "Suicide";
  if (lower.includes("combat") || lower.includes("coop")) return "Combat";
  if (lower.includes("maladie")) return "Maladie";
  if (lower.includes("vieillissement") || lower.includes("vieillesse")) return "Vieillesse";
  return "Autre";
}

export function progressDisease() {
  save.run.diseases.forEach(d => {
    if (Math.random() < 0.35) {
      d.progression++;
      if (d.progression >= 4 && d.severity !== "Critique") {
        d.severity = d.severity === "Légère" ? "Modérée" : d.severity === "Modérée" ? "Grave" : "Critique";
        d.progression = 0;
        log(`${d.name} s'aggrave : gravité ${d.severity}.`);
        notify(`Votre maladie s'aggrave : ${d.name} (${d.severity}) !`);
      }
      if (d.severity === "Critique" && Math.random() < 0.28) {
        die(`La maladie ${d.name} devient mortelle.`);
      }
    }
  });
}

export function checkAgingMortality() {
  const r = save.run;
  if (!r) return false;
  const maxAge = lifeExpectancy();
  if (r.age >= maxAge - 3 && Math.random() < 0.08 + (r.age - (maxAge - 3)) * 0.1) {
    die("Le vieillissement vous emporte.");
    return true;
  }
  return false;
}

export function advanceYear() {
  const r = save.run;
  r.age++;
  r.actions++;
  save.legacy.totalActions++;
  const s = totals();
  r.hp = Math.min(r.maxHp, r.hp + s.lifeRegen);
  r.mana = Math.min(s.maxMana, r.mana + s.manaRegen);
  if (r.age % GAME_CONFIG.SHOP_REFRESH_YEARS === 0) refreshShop();
  if (r.age % GAME_CONFIG.COMPANION_SHOP_REFRESH_YEARS === 0) refreshCompanionShop();
  progressDisease();
  if (Math.random() < Math.max(0.03, 0.14 - s.constitution * 0.006)) contractDisease();
  checkAgingMortality();
  if (!save.run) return;
  r.maxStats = { ...r.maxStats };
  Object.keys(r.stats).forEach(k => (r.maxStats[k] = Math.max(r.maxStats[k], r.stats[k])));
  unlockChecks();
  persist();
}

export function completeAction(text, gains = {}, shouldAdvance = true) {
  if (shouldAdvance) advanceYear();
  if (!save.run) return;
  const beforeStats = { ...save.run.stats };
  Object.entries(gains).forEach(([k, v]) => gainStat(k, v));
  const classGain = classLineage(save.run.classId)
    .map(id => (CLASSES[id].stat && gains[CLASSES[id].stat] ? gainClassXp(gains[CLASSES[id].stat], id) : 0))
    .reduce((total, value) => total + value, 0);
  const details = Object.entries(gains)
    .filter(([key]) => STATS.some(([id]) => id === key) && save.run.stats[key] !== beforeStats[key])
    .map(([key]) => `+${(save.run.stats[key] - beforeStats[key]).toFixed(2)} ${statName(key)}`);
  if (classGain) details.push(`+${classGain} XP de classe`);
  unlockChecks();
  log(`${text}${details.length ? ` · ${details.join(" · ")}` : ""}`);
  persist();
  renderGame();
}

export function rest() {
  advanceYear();
  if (!save.run) return;
  const r = save.run;
  r.hp = Math.min(r.maxHp, r.hp + 18);
  r.mana = Math.min(totals().maxMana, r.mana + 12);
  if (r.diseases.length && Math.random() < 0.45) {
    const healed = r.diseases.shift();
    log(`Repos efficace : ${healed.name} est guérie.`);
    notify(`Vous êtes guéri de : ${healed.name} !`);
  } else {
    log("Repos : récupération partielle.");
  }
  persist();
  renderGame();
}

function requireJob(jobId, label) {
  if (save.run.jobId !== jobId) {
    notify(`Cette activité est réservée aux ${label}.`);
    return false;
  }
  return true;
}

function finishJobWork(text, gains = {}, xpMultiplier = 1, shouldAdvance = true) {
  save.run.workActions++;
  const jobXp = gainJobXp(BASE_JOB_XP * xpMultiplier);
  const xpSuffix = jobXp ? ` · +${jobXp} XP de métier` : "";
  return completeAction(`${text}${xpSuffix}.`, gains, shouldAdvance);
}

function handleAlchemistPotion(ingredientCost, potionId, potionLabel, effectText) {
  if (!requireJob("alchemist", "alchimistes")) return;
  const used = consumeAlchemistIngredients(ingredientCost);
  if (!used.length) {
    return notify(`Ingrédients insuffisants (${ingredientCost} ingrédients requis).`);
  }
  addItem(potionId);
  return finishJobWork(
    `Alchimie : ${potionLabel} préparée instantanément (-${ingredientCost} ingrédients · ${effectText})`,
    { knowledge: 0.2 },
    1,
    false
  );
}

function formatGatheredItems(names) {
  const counts = new Map();
  names.forEach(name => {
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts.entries()]
    .map(([name, n]) => `${name} * ${n}`)
    .join(", ");
}

const ACTION_HANDLERS = {
  rest() {
    return rest();
  },
  work(r) {
    const job = JOBS[r.jobId];
    const earnings = estimatedWork();
    r.gold += earnings;
    save.legacy.goldEarned += earnings;
    return finishJobWork(`Travail de ${job.name} : +${fmtGold(earnings, "or")}`, job.stat ? { [job.stat]: 0.2 } : {});
  },
  "work:bread"() {
    if (!requireJob("farmer", "fermiers")) return;
    addItem("bread");
    return finishJobWork("Travail de Fermier : Pain produit et ajouté à l'inventaire", { constitution: 0.2 }, 2);
  },
"work:merchant:items"() {
    if (!requireJob("merchant", "marchands")) return;
    const items = merchantTradeItems();
    if (!items.length) {
      return finishJobWork("Commerce de Marchand : aucune marchandise abordable trouvée", { luck: 0.2 });
    }
    items.forEach(it => grantRunItem(it.id));
    const summary = formatGatheredItems(items.map(it => itemName(it.id)));
    const totalVal = items.reduce((sum, it) => sum + it.price, 0);
    return finishJobWork(`Commerce de Marchand : ${summary} obtenu(s) (valeur d'achat : ${fmtGold(totalVal)})`, { luck: 0.2 });
  },
  "work:blacksmith:gather"() {
    if (!requireJob("blacksmith", "forgerons")) return;
    const count = Math.max(1, 1 + Math.floor(((totals().luck || 0) + (totals().strength || 0)) / 5));
    const found = [];
    for (let i = 0; i < count; i++) {
      const matId = Math.random() < 0.25 ? "ember" : "ore";
      grantRunItem(matId);
      found.push(item(matId).name);
    }
    return finishJobWork(`Prospection de Forgeron : ${formatGatheredItems(found)} obtenu(s)`, { strength: 0.2 });
  },
  "work:scholar:read"(r) {
    return readScholarArchive(r, {
      cost: 20,
      techId: "manaExpansion",
      title: "Lecture arcanique",
      restoreMana: 15
    });
  },
  "work:scholar:mana-heart"(r) {
    return readScholarArchive(r, {
      cost: 20,
      techId: "manaHeart",
      title: "Archive du cœur de mana",
      restoreHp: 15
    });
  },
  "work:scholar:arcane-resonance"(r) {
    return readScholarArchive(r, {
      cost: 30,
      techId: "arcaneResonance",
      title: "Archive de la résonance arcanique",
      restoreMana: 15
    });
  },
  "work:scholar:time-mastery"(r) {
    return readScholarArchive(r, {
      cost: 40,
      techId: "timeMastery",
      title: "Archive du maître du temps",
      restoreHp: 10,
      restoreMana: 10
    });
  },
  "work:alchemist:gather"() {
    if (!requireJob("alchemist", "alchimistes")) return;
    const pool = ITEMS.filter(i => i.kind === "ingredient");
    if (!pool.length) return notify("Aucun ingrédient défini dans le catalogue.");
    const foundCount = estimatedAlchemistHarvest(totals());
    const found = [];
    for (let k = 0; k < foundCount; k++) {
      const picked = pool[Math.floor(Math.random() * pool.length)];
      grantRunItem(picked.id);
      found.push(picked.name);
    }
    return finishJobWork(`Recherche d'ingrédients : ${formatGatheredItems(found)} récolté(s)`, { knowledge: 0.2, luck: 0.1 });
  },
  "work:alchemist:cure:ingredients"(r) {
    if (!requireJob("alchemist", "alchimistes")) return;
    if (!r.diseases.length) return notify("Vous ne souffrez d'aucune maladie à soigner.");
    const used = consumeAlchemistIngredients(1);
    if (!used.length) return notify("Aucun ingrédient disponible pour préparer le remède (1 requis).");
    const cured = r.diseases.shift() || { name: "Maladie" };
    notify(`Remède efficace : ${cured.name} est guérie !`);
    return finishJobWork(`Remède alchimique (ingrédients) : ${cured.name} guérie instantanément (-1 ${used[0]})`, { knowledge: 0.2 }, 1, false);
  },
  "work:alchemist:potion:hp"() {
    return handleAlchemistPotion(2, "greater-health-potion", "Potion de soin avancée", "+60 PV");
  },
  "work:alchemist:potion:mana"() {
    return handleAlchemistPotion(3, "greater-mana-potion", "Potion de mana avancée", "+40 mana");
  }
};

export function doAction(id) {
  if (combat) return notify("Impossible d'effectuer une action pendant un combat.");
  const r = save.run;

  if (id.startsWith("study:")) {
    const type = id.slice(6);
    const study = STUDIES.find(activity => activity.id === type);
    if (!study || !study.available(r)) return notify("Cette étude n'est pas encore accessible.");

    const cost = study.cost || 0;
    if (cost > 0 && (r.gold || 0) < cost) {
      return notify(`Vous n'avez pas assez d'or (${fmtGold(cost)} nécessaires).`);
    }
    if (cost > 0) spendGold(cost);

    const masteryGain = type.startsWith("element-")
      ? gainMastery("elementMastery", type.slice(8), elementalStudyGain(r.classId, type.slice(8)))
      : 0;
    r.studyActions++;
    const costTag = cost > 0 ? ` (-${fmtGold(cost, "or")})` : "";
    return completeAction(
      `Étude accomplie${costTag}${masteryGain ? ` : +${masteryGain} XP de compétence.` : "."}`,
      study.gains
    );
  }

  if (id.startsWith("train:")) {
    const type = id.slice(6);
    const activity = TRAINING.find(entry => entry.id === type);
    if (!activity || !availableTraining().includes(activity)) return notify("Cet entraînement n'est pas accessible.");
    let masteryGain = 0;
    if (type.startsWith("weapon-")) {
      masteryGain = gainMastery("weaponMastery", type.slice(7), BASE_TRAIN_XP);
    } else if (type === "concentration") {
      masteryGain = gainMastery("techniqueMastery", "concentration", BASE_TRAIN_XP);
    }
    const gains = Object.fromEntries(Object.entries(activity.gains).filter(([key]) => key !== "concentration"));
    return completeAction(`Entraînement accompli${masteryGain ? ` : +${masteryGain} XP de compétence.` : "."}`, gains);
  }

  if (id.startsWith("work:gambler:")) {
    if (!requireJob("gambler", "parieurs")) return;
    const cfg = GAMBLER_BETS[id.slice(13)];
    if (!cfg) return notify("Type de pari inconnu.");

    const bet = gamblerBetAmount(r.gold || 0, cfg);
    if (bet <= 0 || (r.gold || 0) < bet) {
      return notify(`Vous n'avez pas assez d'or pour ce pari (${fmtGold(bet)} requis).`);
    }

    const luck = totals().luck || 0;
    const chance = Math.min(cfg.maxCap, Math.max(0.05, cfg.baseChance + luck * 0.02));
    if (Math.random() < chance) {
      const netGain = Math.round(bet * (cfg.multiplier - 1));
      r.gold += netGain;
      save.legacy.goldEarned += netGain;
      return finishJobWork(
        `${cfg.label} réussi ! Gain : +${fmtGold(netGain, "or")} (${fmtGold(Math.round(bet * cfg.multiplier))} au total)`,
        { luck: 0.2 },
        cfg.multiplier
      );
    }
    spendGold(bet);
    r.workActions++;
    return completeAction(`${cfg.label} perdu... Vous perdez ${fmtGold(bet, "or")}.`, { luck: 0.2 });
  }

  if (id.startsWith("work:blacksmith:upgrade:")) {
    if (!requireJob("blacksmith", "forgerons")) return;
    const itemId = id.slice("work:blacksmith:upgrade:".length);
    const it = item(itemId);
    const ownsItem = qty(itemId) > 0 || Object.values(r.equipment || {}).includes(itemId);
    if (!it || it.kind !== "equipment" || !ownsItem) {
      return notify("Équipement introuvable ou non possédé.");
    }

    save.legacy.itemUpgrades ||= {};
    const lvl = save.legacy.itemUpgrades[itemId] || 0;
    const matCost = 1 + lvl;
    const goldCost = 10 * (lvl + 1);
    const availableMaterials = countBlacksmithMaterials();
    if (availableMaterials < matCost) {
      return notify(`Matériaux insuffisants (${matCost} requis).`);
    }
    if ((r.gold || 0) < goldCost) {
      return notify(`Vous n'avez pas assez d'or (${fmtGold(goldCost)} nécessaires).`);
    }

    let remaining = matCost;
    const consumed = {};
    const materialItems = [
      item("ore"),
      item("ember"),
      ...ITEMS.filter(it => it.kind === "material" && it.id !== "ore" && it.id !== "ember")
    ].filter(Boolean);

    for (const mat of materialItems) {
      while (remaining > 0 && qty(mat.id) > 0) {
        removeItem(mat.id);
        consumed[mat.name] = (consumed[mat.name] || 0) + 1;
        remaining--;
      }
    }

    spendGold(goldCost);
    save.legacy.itemUpgrades[itemId] = lvl + 1;
    const matSummary = Object.entries(consumed)
      .map(([name, count]) => `${count} ${name}`)
      .join(", ");
    return finishJobWork(
      `Forge : ${it.name} amélioré en ${itemName(itemId)} (-${fmtGold(goldCost, "or")}, -${matSummary})`,
      { strength: 0.25 },
      1,
      false
    );
  }

  if (id.startsWith("rest:")) {
    return restPaid(id.slice(5));
  }
  const handler = ACTION_HANDLERS[id];
  if (handler) return handler(r);
}

export function exploreZone(zoneId) {
  if (combat) return notify("Impossible d'explorer pendant un combat.");
  const z = ZONES.find(x => x.id === zoneId);
  if (!z) return;
  const r = runState();
  const s = totals();
  const locked = z.req && (z.req.stat ? s[z.req.stat] < z.req.value : level(r.elementMastery[z.req.element]?.xp || 0) < z.req.value);
  if (locked) return notify("Cette zone n'est pas encore accessible.");
  if (!r.discoveredZones.includes(z.id)) {
    if (r.classId === "relicHunter" && Math.random() < 0.25) {
      grantRunItem("old-gem");
    }
    r.discoveredZones.push(z.id);
    save.legacy.discoveries = [...new Set([...(save.legacy.discoveries || []), z.id])];
    addShopItem(1);
  }
  r.explorations++;
  const reward = Math.random() < 0.7 ? z.reward[Math.floor(Math.random() * z.reward.length)] : null;
  if (reward) {
    grantRunItem(reward);
  }
  completeAction(
    reward ? `Exploration de ${z.name} : ${itemName(reward)} trouvé.` : `Exploration de ${z.name} : aucune ressource trouvée.`,
    { agility: 0.2, luck: 0.15 }
  );
}

export function toggleElemental(id) {
  if (combat) return notify("Impossible de modifier vos invocations pendant un combat.");
  const r = runState();
  if (!r || !(r.unlockedElementals || []).includes(id)) return;
  r.selectedElementals ||= [];
  if (r.selectedElementals.includes(id)) {
    r.selectedElementals = r.selectedElementals.filter(eid => eid !== id);
  } else {
    r.selectedElementals.push(id);
  }
  persist();
  renderGame();
}

export function setAttack(id) {
  if (!save.run.learned.includes(id) || save.run.equippedAttacks.includes(id)) return;
  const slot = save.run.equippedAttacks.findIndex(value => !value);
  if (slot < 0) return notify("Tous les emplacements sont occupés.");
  equipAttackToSlot(id, slot);
}

export function equipAttackToSlot(id, slot) {
  if (!save.run.learned.includes(id) || slot < 0 || slot >= save.run.equippedAttacks.length) return;
  const previous = save.run.equippedAttacks.findIndex(value => value === id);
  if (previous >= 0) save.run.equippedAttacks[previous] = null;
  save.run.equippedAttacks[slot] = id;
  log(`Attaque équipée : ${ATTACKS.find(a => a.id === id)?.name} dans l'emplacement ${slot + 1}.`);
  persist();
  renderGame();
}

export function removeAttackFromSlot(slot) {
  if (slot < 0 || slot >= save.run.equippedAttacks.length) return;
  const id = save.run.equippedAttacks[slot];
  if (!id) return;
  save.run.equippedAttacks[slot] = null;
  log(`Attaque retirée : ${ATTACKS.find(a => a.id === id)?.name}.`);
  persist();
  renderGame();
}

export function chooseClass(id, fromItem = false) {
  const target = CLASSES[id];
  const isEvolution = Boolean(target?.hidden && save.run.classId !== "none");
  if (!target || save.run.classId === id || (!fromItem && !canChangeClass(id))) return;
  save.run.classId = id;
  save.run.classXP = 0;
  save.run.classXPById[id] ||= 0;
  save.run.classHistory ||= [];
  if (id !== "none" && !save.run.classHistory.includes(id)) {
    save.run.classHistory.push(id);
  }
  ensureClassAttack(save.run);
  log(`${isEvolution ? "Évolution" : "Classe"} choisie pendant la run : ${target.name}.`);

  if (isEvolution) {
    const starterId = startingEquipmentForClass(id);
    const alreadyHasIt = starterId && (qty(starterId) > 0 || Object.values(save.run.equipment || {}).includes(starterId));
    if (starterId && !alreadyHasIt) {
      const starterItem = grantStartingEquipment(save.run);
      if (starterItem) {
        log(`Équipement d'évolution obtenu : ${itemName(starterItem.id)}.`);
      }
    }
  }

  persist();
  renderGame();
}

export function chooseJob(id) {
  if (save.run.jobId !== "none" || !save.legacy.unlockedJobs.includes(id)) return;
  save.run.jobId = id;
  save.run.jobXP = 0;
  log(`Métier choisi pendant la run : ${JOBS[id].name}.`);
  persist();
  renderGame();
}

export function die(reason) {
  const r = save.run;
  log(reason);
  const causeCategory = deathCauseCategory(reason);
  save.legacy.deaths++;
  recordLegacyMasteries(r);
  save.legacy.bestAge = Math.max(save.legacy.bestAge, r.age);
  Object.entries(r.maxStats).forEach(([k, v]) => (save.legacy.history[k] = Math.max(save.legacy.history[k] || 0, v)));
  const classLevel = r.classId === "none" ? 0 : historicalLevel(r.classId);
  if (r.classId !== "none" && CLASSES[r.classId].stat) {
    save.legacy.classStatBonuses[r.classId] = Math.max(
      save.legacy.classStatBonuses[r.classId] || 0,
      Math.min(0.9, 0.25 + classLevel * 0.1)
    );
  }
  const talents = [{ name: `Connaissances de ${JOBS[r.jobId].name}`, stat: JOBS[r.jobId].stat }].filter(t => t.stat);
  talents.forEach(t => {
    if (!save.legacy.talents.some(x => x.name === t.name)) {
      save.legacy.talents.push({ ...t, amount: 0.25, source: r.name });
    }
  });

  const eqBonuses = equippedBonuses();
  const tot = totals();
  const summaryEntry = {
    name: r.name,
    stats: { ...r.stats },
    totalStats: Object.fromEntries(STATS.map(([id]) => [id, tot[id] ?? r.stats?.[id] ?? 0])),
    equippedBonuses: Object.fromEntries(STATS.map(([id]) => [id, eqBonuses[id] || 0])),
    classId: r.classId,
    jobId: r.jobId,
    age: r.age,
    classLevel: masteryText({ xp: r.classXP }),
    jobLevel: masteryText({ xp: r.jobXP }),
    achievements: [...r.learned],
    discoveries: r.itemsFound,
    discoveredZonesCount: (r.discoveredZones || []).length,
    clearedZonesCount: (r.clearedZones || []).length,
    gold: r.gold || 0,
    goldSpent: r.goldSpent || 0,
    actions: r.actions || 0,
    causeCategory,
    reason,
    log: [...r.log]
  };

  save.legacy.characters.unshift(summaryEntry);
  setLastDeathSummary(summaryEntry);
  setSaveRun(null);
  setCombat(null);
  persist();
  renderDeath();
}

export function abandonLife() {
  if (combat) return notify("Impossible d'abandonner pendant un combat.");
  if (!save.run || !confirm("Tuer le personnage actuel et commencer une nouvelle vie ?")) return;
  die("Personnage tué volontairement pour commencer une nouvelle vie.");
}

export function startLife(e) {
  e.preventDefault();
  const data = new FormData(e.target);
  const r = newRun();
  r.classId = data.get("class");
  r.jobId = data.get("job");
  const enteredName = String(data.get("name") || "").trim();
  r.name = enteredName || RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
  r.maxStats = { ...r.stats };
  save.legacy.talents
    .filter(t => !t.classId || t.classId === r.classId)
    .forEach(t => {
      r.stats[t.stat] += t.amount;
    });
  r.talents = [...save.legacy.talents];
  const classStatBonus = save.legacy.classStatBonuses[r.classId];
  if (classStatBonus && CLASSES[r.classId].stat) r.stats[CLASSES[r.classId].stat] += classStatBonus;
  Object.values(save.legacy.masteryBonuses || {}).forEach(domain => {
    Object.entries(domain.values || {}).forEach(([key, value]) => {
      if (STATS.some(([id]) => id === key)) r.stats[key] += value;
    });
  });
  const cls = CLASSES[r.classId];
  const job = JOBS[r.jobId];
  if (cls.stat) r.stats[cls.stat]++;
  if (job.stat) r.stats[job.stat]++;
  r.maxStats = { ...r.stats };
  r.classHistory = r.classId && r.classId !== "none" ? classLineage(r.classId) : [];
  ensureClassAttack(r);
  const startedMasteries = applyHeritageStartingMasteries(r, save.legacy);
  const starterItem = grantStartingEquipment(r);
  const bonusMaxHp = historicalLevel("manaHeart") * (MASTERY_DOMAINS.manaHeart?.passive?.maxHp || 5);
  r.maxHp = 100 + bonusMaxHp;
  r.hp = r.maxHp;
  setSaveRun(r);
  r.mana = totals().maxMana;
  log("Naissance. Les héritages accélèrent l'apprentissage de cette génération.");
  if (startedMasteries.length) {
    const summary = startedMasteries
      .map(m => `${m.label} (${MASTERY_LEVELS[m.level]})`)
      .join(", ");
    log(`Maîtrises héritées dès la naissance : ${summary}.`);
  }
  if (starterItem) {
    log(`Équipement de départ obtenu : ${starterItem.name}.`);
  }
  unlockChecks();
  setLastDeathSummary(null);
  persist();
  renderCreate();
}

function readScholarArchive(r, { cost, techId, title, restoreHp = 0, restoreMana = 0 }) {
  if (!requireJob("scholar", "érudits")) return;
  if ((r.gold || 0) < cost) return notify(`Vous n'avez pas assez d'or (${fmtGold(cost)} nécessaires).`);
  spendGold(cost);
  if (restoreHp > 0) r.hp = Math.min(r.maxHp, r.hp + restoreHp);
  if (restoreMana > 0) r.mana = Math.min(totals().maxMana, r.mana + restoreMana);
  const mg = gainMastery("techniqueMastery", techId, 2);
  const label = MASTERY_DOMAINS[techId]?.label || techId;
  return finishJobWork(
    `${title} : -${fmtGold(cost, "or")} · +${mg} XP en ${label}`,
    { knowledge: 0.25, magic: 0.2 },
    1,
    false
  );
}

export function restPaid(optionId) {
  const r = save.run;
  if (!r) return;
  const opt = REST_OPTIONS.find(entry => entry.id === optionId);
  if (!opt) return notify("Option de repos inconnue.");

  if (opt.cureDisease && !r.diseases.length) {
    return notify("Vous ne souffrez d'aucune maladie à soigner.");
  }
  if ((r.gold || 0) < opt.cost) {
    return notify(`Vous n'avez pas assez d'or (${fmtGold(opt.cost)} nécessaires).`);
  }

  spendGold(opt.cost);
  advanceYear();
  if (!save.run) return;

  if (opt.cureDisease) {
    const cured = r.diseases.shift() || { name: "Maladie" };
    log(`${opt.name} : ${cured.name} guérie à coup sûr (-${fmtGold(opt.cost, "or")}).`);
  } else {
    const gains = [];
    if (opt.hp) {
      r.hp = Math.min(r.maxHp, r.hp + opt.hp);
      gains.push(`+${opt.hp} PV`);
    }
    if (opt.mana) {
      r.mana = Math.min(totals().maxMana, r.mana + opt.mana);
      gains.push(`+${opt.mana} mana`);
    }
    log(`${opt.name} : ${gains.join(", ")} (-${fmtGold(opt.cost, "or")}).`);
  }

  persist();
  renderGame();
}