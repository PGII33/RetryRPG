import { GAME_CONFIG, STATS, WEAPONS, ELEMENTS, MASTERY_DOMAINS, ATTACKS, CLASSES, ITEMS, COMPANIONS, ELEMENTALS, emptyMastery, TECHNIQUE_IDS  } from "./game-data.js";
import { loadSave, saveGame } from "./storage.js";
import { heritageProgress, ensureClassAttack } from "./progression.js";

export function newLegacy() {
  return {
    deaths: 0,
    abandoned: 0,
    totalActions: 0,
    bestAge: 16,
    goldEarned: 0,
    unlockedClasses: ["none"],
    unlockedJobs: ["none"],
    talents: [],
    classStatBonuses: {},
    history: {},
    characters: [],
    discoveries: [],
    primalHeart: false,
    itemUpgrades: {},
    lastDeathSummary: null
  };
}

export function defaultSave() {
  return { schema: 3, legacy: newLegacy(), run: null };
}

export function newRun() {
  return {
    age: 16,
    actions: 0,
    gold: 40,
    hp: 100,
    maxHp: 100,
    mana: 30,
    classId: "none",
    classHistory: [],
    jobId: "none",
    stats: Object.fromEntries(STATS.map(([id]) => [id, 3 + Math.floor(Math.random() * 3)])),
    maxStats: Object.fromEntries(STATS.map(([id]) => [id, 3])),
    diseases: [],
    statuses: [],
    inventory: { "health-potion": 1 },
    equipment: {},
    weaponMastery: emptyMastery(Object.keys(WEAPONS)),
    elementMastery: emptyMastery(Object.keys(ELEMENTS)),
    techniqueMastery: Object.fromEntries(TECHNIQUE_IDS.map(id => [id, { xp: 0 }])),
    discoveredZones: [],
    clearedZones: [],
    goldSpent: 0,
    classXP: 0,
    classXPById: {},
    jobXP: 0,
    explorations: 0,
    studyActions: 0,
    workActions: 0,
    itemsFound: 0,
    materials: 0,
    ingredients: 0,
    maxAlliesInWonCombat: 0,
    shopStock: rollShopStock(),
    companionShopStock: rollCompanionShopStock([]),
    learned: ["punch"],
    equippedAttacks: ["punch", null, null, null],
    unlockedCompanions: [],
    selectedCompanions: [],
    unlockedElementals: [],
    selectedElementals: [],
    allyAutoModes: { player: false },
    log: []
  };
}

export function normalizeRun(r) {
  if (!r) return null;
  r.stats ||= Object.fromEntries(STATS.map(([id]) => [id, 3]));
  r.maxStats ||= { ...r.stats };
  r.inventory ||= {};
  r.equipment ||= {};
  r.weaponMastery ||= emptyMastery(Object.keys(WEAPONS));
  r.elementMastery ||= emptyMastery(Object.keys(ELEMENTS));
  Object.keys(WEAPONS).forEach(id => (r.weaponMastery[id] ||= { xp: 0 }));
  Object.keys(ELEMENTS).forEach(id => (r.elementMastery[id] ||= { xp: 0 }));

  r.techniqueMastery ||= {};
  if (typeof r.techniqueMastery.concentration === "number") {
    r.techniqueMastery.concentration = { xp: r.techniqueMastery.concentration * 5 };
  }
  TECHNIQUE_IDS.forEach(id => {
    r.techniqueMastery[id] ||= { xp: 0 };
  });

  r.discoveredZones ||= [];
  r.clearedZones ||= [];
  r.goldSpent ||= 0;
  r.maxAlliesInWonCombat = Number.isFinite(r.maxAlliesInWonCombat) && r.maxAlliesInWonCombat >= 0
    ? Math.floor(r.maxAlliesInWonCombat)
    : 0;
  r.log ||= [];
  r.statuses ||= [];
  r.classXPById ||= {};

  if (r.classId && r.classId !== "none" && r.classXP && r.classXPById[r.classId] === undefined) {
    r.classXPById[r.classId] = r.classXP;
  }
  if (!Array.isArray(r.classHistory)) {
    const inferred = new Set(Object.keys(r.classXPById).filter(id => id && id !== "none" && CLASSES[id]));
    (r.learned || []).forEach(attackId => {
      const atk = ATTACKS.find(a => a.id === attackId);
      if (atk?.classId && CLASSES[atk.classId]) inferred.add(atk.classId);
    });
    if (r.classId && r.classId !== "none" && CLASSES[r.classId]) inferred.add(r.classId);
    r.classHistory = [...inferred];
  }
  if (Array.isArray(r.classHistory)) {
    const withParents = [];
    for (const id of [...r.classHistory, ...(r.classId && r.classId !== "none" ? [r.classId] : [])]) {
      const chain = [];
      let cur = id;
      while (cur && cur !== "none" && CLASSES[cur]) {
        chain.unshift(cur);
        cur = CLASSES[cur].parent;
      }
      chain.forEach(c => {
        if (!withParents.includes(c)) withParents.push(c);
      });
    }
    r.classHistory = withParents;
  }

  r.learned ||= ["punch"];
  if (!r.learned.includes("punch") && r.learned.includes("slash")) {
    r.learned = r.learned.map(id => (id === "slash" ? "punch" : id));
    if (Array.isArray(r.equippedAttacks)) {
      r.equippedAttacks = r.equippedAttacks.map(id => (id === "slash" ? "punch" : id));
    }
  }
  r.learned = [...new Set(r.learned)];
  if (!r.learned.includes("punch")) r.learned.unshift("punch");
  r.equippedAttacks ||= ["punch", null, null, null];
  r.unlockedCompanions = Array.isArray(r.unlockedCompanions)
    ? [...new Set(r.unlockedCompanions.filter(id => COMPANIONS.some(c => c.id === id)))]
    : [];
  r.companionShopStock = normalizeCompanionShopStock(r.companionShopStock, r.unlockedCompanions);
  r.selectedCompanions = Array.isArray(r.selectedCompanions)
    ? [...new Set(r.selectedCompanions.filter(id => r.unlockedCompanions.includes(id)))]
    : [];
  r.unlockedElementals = Array.isArray(r.unlockedElementals)
    ? [...new Set(r.unlockedElementals.filter(id => ELEMENTALS.some(e => e.id === id)))]
    : [];
  r.selectedElementals = Array.isArray(r.selectedElementals)
    ? [...new Set(r.selectedElementals.filter(id => r.unlockedElementals.includes(id)))]
    : [];
  if (!r.allyAutoModes || typeof r.allyAutoModes !== "object") r.allyAutoModes = {};
  if (typeof r.allyAutoModes.player !== "boolean") r.allyAutoModes.player = false;
  const discoveredCount = Array.isArray(r.discoveredZones) ? r.discoveredZones.length : 0;
  r.shopStock = normalizeShopStock(r.shopStock, GAME_CONFIG.BASE_SHOP_SLOTS + discoveredCount);

  r.masteryLevels ||= {};
  Object.keys(MASTERY_DOMAINS).forEach(id => {
    r.masteryLevels[id] = heritageProgress(id, r).level;
  });
  ensureClassAttack(r);
  return r;
}

export function normalizeLoadedSave(raw) {
  if (raw.schema !== 3) raw.schema = 3;
  if (raw.legacy) raw.legacy.itemUpgrades ||= {};
  if (raw.run) normalizeRun(raw.run);
  return raw;
}

export let save = loadSave(defaultSave, normalizeLoadedSave);
export function setSave(newSave) {
  save = newSave;
}
export function setSaveRun(run) {
  save.run = run;
}
export let activeTab = "summary";
export function setActiveTab(tab) {
  activeTab = tab;
}
export let activeActionTab = "study";
export function setActiveActionTab(tab) {
  activeActionTab = tab;
}
export let combat = null;
export function setCombat(c) {
  combat = c;
}
export let lastDeathSummary = save.legacy?.lastDeathSummary || null;
export function setLastDeathSummary(summary) {
  lastDeathSummary = summary;
  if (save.legacy) {
    save.legacy.lastDeathSummary = summary;
  }
}
export function persist() {
  saveGame(save);
}
export function runState() {
  return normalizeRun(save.run);
}

export function normalizeHeritage() {
  const legacy = save.legacy;
  legacy.heritageDomains ||= {};
  if (legacy.heritageMigrationVersion !== 1) {
    Object.entries(legacy.masteryBonuses || {}).forEach(([id, old]) => {
      if (legacy.heritageDomains[id]) return;
      const migratedValues = { ...(old.values || {}) };
      if (migratedValues.workYield !== undefined) {
        migratedValues.workGold = migratedValues.workYield;
        delete migratedValues.workYield;
      }
      legacy.heritageDomains[id] = {
        currentLevel: 0,
        lastLevel: Number.isFinite(old.level) ? old.level : 0,
        lastXp: Number.isFinite(old.bestXp) ? old.bestXp : 0,
        lastAcquired: {},
        lastCharacter: "",
        permanent: migratedValues
      };
    });
    legacy.heritageMigrationVersion = 1;
  }
  if (legacy.heritageMigrationVersion !== 2) {
    Object.entries(legacy.masteryBonuses || {}).forEach(([id, old]) => {
      const domain = legacy.heritageDomains[id];
      if (!domain || Object.keys(domain.lastAcquired || {}).length) return;
      domain.lastLevel = Number.isFinite(old.level) ? old.level : domain.lastLevel;
      domain.lastXp = Number.isFinite(old.bestXp) ? old.bestXp : domain.lastXp;
      domain.lastAcquired = { ...(domain.permanent || {}) };
    });
    legacy.heritageMigrationVersion = 2;
  }
  Object.keys(MASTERY_DOMAINS).forEach(id => {
    legacy.heritageDomains[id] ||= {
      currentLevel: 0,
      lastLevel: 0,
      lastXp: 0,
      lastAcquired: {},
      lastCharacter: "",
      permanent: {}
    };
    const domain = legacy.heritageDomains[id];
    domain.currentLevel = Number.isFinite(domain.currentLevel) ? domain.currentLevel : 0;
    domain.lastLevel = Number.isFinite(domain.lastLevel) ? domain.lastLevel : 0;
    domain.lastXp = Number.isFinite(domain.lastXp) ? domain.lastXp : 0;
    domain.lastAcquired ||= {};
    domain.lastCharacter ||= "";
    domain.permanent ||= {};
  });
}

export function ensureSaveShape() {
  save.legacy ||= newLegacy();
  save.legacy.masteryBonuses ||= {};
  save.legacy.talents ||= [];
  save.legacy.classStatBonuses ||= {};
  save.legacy.unlockedClasses ||= ["none"];
  save.legacy.unlockedJobs ||= ["none"];
  save.legacy.itemUpgrades ||= {};
  normalizeHeritage();
  save.legacy.lastDeathSummary ??= null;
  if (save.run) normalizeRun(save.run);
}

export function qty(id) {
  return save.run?.inventory?.[id] || 0;
}

export function addItem(id, amount = 1) {
  if (!save.run) return;
  save.run.inventory[id] = qty(id) + amount;
}

export function grantRunItem(id, amount = 1, { countAsFound = true } = {}) {
  const r = save.run;
  if (!r || !id || amount <= 0) return;
  addItem(id, amount);
  const entry = ITEMS.find(it => it.id === id);
  if (countAsFound) {
    r.itemsFound = (r.itemsFound || 0) + amount;
  }
  if (entry?.kind === "material") {
    r.materials = (r.materials || 0) + amount;
  }
  if (entry?.kind === "ingredient") {
    r.ingredients = (r.ingredients || 0) + amount;
  }
}

export function removeItem(id, amount = 1) {
  if (!save.run) return;
  save.run.inventory[id] = Math.max(0, qty(id) - amount);
  if (!save.run.inventory[id]) {
    delete save.run.inventory[id];
    Object.entries(save.run.equipment || {}).forEach(([slot, eqId]) => {
      if (eqId === id) delete save.run.equipment[slot];
    });
  }
}

export function equippedBonuses() {
  const out = {};
  if (!save.run?.equipment) return out;
  Object.values(save.run.equipment).forEach(id => {
    const lvl = save.legacy?.itemUpgrades?.[id] || 0;
    const it = ITEMS.find(entry => entry.id === id);
    Object.entries(it?.bonus || {}).forEach(([k, val]) => {
      const upgraded = lvl > 0 ? +(val * (1 + lvl * 0.1)).toFixed(2) : val;
      out[k] = +((out[k] || 0) + upgraded).toFixed(2);
    });
  });
  return out;
}

export function rollCompanionShopStock(
  unlockedIds = [],
  maxSlots = GAME_CONFIG.COMPANION_SHOP_SLOTS
) {
  const pool = COMPANIONS
    .filter(c => !unlockedIds.includes(c.id))
    .map(c => c.id);
  const selected = [];
  while (pool.length > 0 && selected.length < maxSlots) {
    const idx = Math.floor(Math.random() * pool.length);
    selected.push(pool.splice(idx, 1)[0]);
  }
  return selected;
}

function normalizeCompanionShopStock(stock, unlockedIds = []) {
  if (!Array.isArray(stock)) {
    return rollCompanionShopStock(unlockedIds);
  }
  return [...new Set(
    stock.filter(id => COMPANIONS.some(c => c.id === id) && !unlockedIds.includes(id))
  )].slice(0, GAME_CONFIG.COMPANION_SHOP_SLOTS);
}

// Supprimer :
// const DEFAULT_SHOP_ITEMS = ["iron-sword", "leather-hood", "health-potion", "old-gem"];

export function eligibleShopItems() {
  return ITEMS.filter(i => i.price && (i.kind !== "special" || i.shopEligible) && !i.craft_only);
}

export function createRandomShopEntry(candidates = eligibleShopItems()) {
  if (!candidates.length) return null;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return { id: chosen.id, sold: false };
}

export function rollShopStock(
  count = GAME_CONFIG.BASE_SHOP_SLOTS,
  candidates = eligibleShopItems()
) {
  const nextStock = [];
  if (!candidates.length || count <= 0) return nextStock;
  for (let i = 0; i < count; i++) {
    const entry = createRandomShopEntry(candidates);
    if (entry) nextStock.push(entry);
  }
  return nextStock;
}

function normalizeShopStock(stock, count = GAME_CONFIG.BASE_SHOP_SLOTS) {
  if (!Array.isArray(stock) || !stock.length) {
    return rollShopStock(count);
  }
  const normalized = stock
    .map(entry =>
      typeof entry === "string"
        ? { id: entry, sold: false }
        : { id: entry?.id, sold: Boolean(entry?.sold) }
    )
    .filter(entry => typeof entry.id === "string" && ITEMS.some(i => i.id === entry.id));
  return normalized.length ? normalized : rollShopStock(count);
}