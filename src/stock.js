import { GAME_CONFIG, ITEMS, COMPANIONS } from "./game-data.js";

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

export function normalizeCompanionShopStock(stock, unlockedIds = []) {
  if (!Array.isArray(stock)) {
    return rollCompanionShopStock(unlockedIds);
  }
  return [...new Set(
    stock.filter(id => COMPANIONS.some(c => c.id === id) && !unlockedIds.includes(id))
  )].slice(0, GAME_CONFIG.COMPANION_SHOP_SLOTS);
}

/** Indique si le commerce se renouvelle de lui-même lorsque le personnage atteint cet âge. */
export function isShopRenewalAge(age) {
  return age % GAME_CONFIG.SHOP_REFRESH_YEARS === 0;
}

export function eligibleShopItems() {
  return ITEMS.filter(i => i.price && (i.kind !== "special" || i.shopEligible) && !i.craft_only);
}

function createRandomShopEntry(candidates = eligibleShopItems()) {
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

export function normalizeShopStock(stock, count = GAME_CONFIG.BASE_SHOP_SLOTS) {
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
