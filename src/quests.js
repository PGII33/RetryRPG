import { GAME_CONFIG, ITEMS, ZONES } from "./game-data.js";
import { item } from "./catalog.js";
import { fmtGold } from "./format.js";
import { notify, warn } from "./feedback.js";
import { itemName } from "./game-helpers.js";
import { save, combat, grantRunItem, persist, qty, removeItem } from "./state.js";
import { eligibleShopItems } from "./stock.js";
import { isZoneLocked } from "./activities.js";
import { spendGold } from "./economy.js";
import { log } from "./gains.js";
import { QUEST_TYPES, questObjective } from "./quest-rules.js";
import { renderGame } from "./render.js";

const { MAX_ACTIVE_QUESTS, QUEST_OFFERS, QUEST_REFRESH_YEARS } = GAME_CONFIG;
/** Valeur de base, en pièces d'or, de chaque étape selon la difficulté de la zone. */
const STEP_VALUE = {
  hunt: difficulty => 15 + 10 * difficulty,
  explore: difficulty => 12 + 6 * difficulty
};
const DELIVERY_MARGIN = 1.3;
const TRADE_DISCOUNT = 0.8;
const DELIVERABLE_KINDS = ["material", "ingredient", "valuable"];
const ROLL_ATTEMPTS = 12;

const pickRandom = list => list[Math.floor(Math.random() * list.length)];
const between = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const roundTo5 = value => Math.max(5, Math.round(value / 5) * 5);

/** Récompense d'une valeur donnée : de l'or, un objet de valeur proche, ou les deux. */
function rollReward(value) {
  const itemWorth = share => pickRandom(eligibleShopItems().filter(i => i.price >= value * share * 0.7 && i.price <= value * share * 1.3));
  const roll = Math.random();
  if (roll >= 0.8) {
    const reward = itemWorth(0.6);
    if (reward) return { gold: roundTo5(value * 0.4), item: reward.id };
  } else if (roll >= 0.5) {
    const reward = itemWorth(1);
    if (reward) return { gold: 0, item: reward.id };
  }
  return { gold: roundTo5(value), item: null };
}

/** Une chasse ou une exploration laisse le temps de vieillir d'autant d'années que d'étapes, plus cinq. */
const deadlineFor = need => save.run.age + need + 5;

const QUEST_ROLLS = {
  hunt(zones) {
    const zone = pickRandom(zones);
    const target = pickRandom([...new Set(zone.encounters.flat())]);
    const need = between(1, 3);
    return { target, zone: zone.id, need, deadline: deadlineFor(need), ...rollReward(need * STEP_VALUE.hunt(zone.difficulty)) };
  },
  explore(zones) {
    const zone = pickRandom(zones);
    const need = between(2, 3);
    return { target: zone.id, zone: zone.id, need, deadline: deadlineFor(need), ...rollReward(need * STEP_VALUE.explore(zone.difficulty)) };
  },
  deliver(zones) {
    const found = zones.flatMap(zone => zone.reward).filter(id => DELIVERABLE_KINDS.includes(item(id).kind));
    const grown = save.run.jobId === "farmer" ? ITEMS.filter(i => i.kind === "produce").map(i => i.id) : [];
    const target = pickRandom([...new Set([...found, ...grown])]);
    if (!target) return null;
    const need = item(target).price > 40 ? between(1, 2) : between(3, 5);
    return { target, need, deadline: null, ...rollReward(item(target).price * need * DELIVERY_MARGIN) };
  },
  trade() {
    const budget = Math.max(60, (save.run.gold || 0) * 1.5);
    const reward = pickRandom(eligibleShopItems().filter(i => i.price >= 30 && i.price <= budget));
    return { target: reward.id, need: 1, gold: 0, item: reward.id, cost: roundTo5(reward.price * TRADE_DISCOUNT), deadline: null };
  }
};

function rollOffer() {
  const { quests } = save.run;
  const zones = ZONES.filter(zone => !isZoneLocked(zone));
  const known = [...quests.offers, ...quests.active];
  for (let attempt = 0; attempt < ROLL_ATTEMPTS; attempt++) {
    const type = pickRandom(Object.keys(QUEST_TYPES));
    const quest = QUEST_ROLLS[type](zones);
    if (!quest || known.some(other => other.type === type && other.target === quest.target)) continue;
    return { uid: quests.nextUid++, type, progress: 0, giver: pickRandom(QUEST_TYPES[type].givers), ...quest };
  }
  return null;
}

/** Remplace les quêtes proposées ; celles qui sont suivies restent en cours. */
export function refreshQuestOffers() {
  const { quests } = save.run;
  quests.offers = [];
  for (let i = 0; i < QUEST_OFFERS; i++) {
    const offer = rollOffer();
    if (offer) quests.offers.push(offer);
  }
}

/** Avancement : une livraison compte ce que contient le sac, les autres quêtes ce qui a été accompli. */
export function questProgress(quest) {
  return Math.min(quest.need, quest.type === "deliver" ? qty(quest.target) : quest.progress);
}

export const isQuestReady = quest => questProgress(quest) >= quest.need;

export function questReward(quest) {
  return [quest.gold ? fmtGold(quest.gold) : "", quest.item ? itemName(quest.item) : ""].filter(Boolean).join(" + ");
}

function advanceQuests(matches) {
  save.run.quests.active.filter(quest => !isQuestReady(quest)).forEach(quest => {
    const steps = matches(quest);
    if (!steps) return;
    quest.progress += steps;
    if (!isQuestReady(quest)) return;
    log(`Quête prête à rendre : ${questObjective(quest)}.`);
    notify(`Quête accomplie : ${questObjective(quest)}`, "success");
  });
}

/** À appeler après chaque victoire, solo ou en duo, avec les monstres vaincus. */
export function recordVictory(enemies = []) {
  advanceQuests(quest => (quest.type === "hunt" ? enemies.filter(enemy => enemy.id === quest.target).length : 0));
}

export function recordExploration(zoneId) {
  advanceQuests(quest => (quest.type === "explore" && quest.target === zoneId ? 1 : 0));
}

/** Passage d'une année : quêtes expirées, puis nouvelles propositions à échéance fixe. */
export function ageQuests() {
  const { quests, age } = save.run;
  const expired = quests.active.filter(quest => quest.deadline !== null && age > quest.deadline && !isQuestReady(quest));
  expired.forEach(quest => {
    log(`Quête expirée : ${questObjective(quest)}.`);
    notify(`Quête expirée : ${questObjective(quest)}`);
  });
  quests.active = quests.active.filter(quest => !expired.includes(quest));
  if (age % QUEST_REFRESH_YEARS === 0) refreshQuestOffers();
}

function giveReward(quest) {
  const r = save.run;
  if (quest.gold) {
    r.gold = (r.gold || 0) + quest.gold;
    save.legacy.goldEarned = (save.legacy.goldEarned || 0) + quest.gold;
  }
  if (quest.item) grantRunItem(quest.item, 1, { countAsFound: false });
  r.quests.completed++;
  log(`Quête terminée : ${questObjective(quest)} (${questReward(quest)}).`);
  notify(`Récompense reçue : ${questReward(quest)}`, "success");
}

const findQuest = (list, uid) => list.find(quest => quest.uid === Number(uid));

function commit() {
  persist();
  renderGame();
}

/** Accepte une quête proposée ; une affaire se règle aussitôt. */
export function acceptQuest(uid) {
  if (combat || !save.run) return;
  const { quests } = save.run;
  const quest = findQuest(quests.offers, uid);
  if (!quest) return;
  if (quest.type === "trade") {
    if ((save.run.gold || 0) < quest.cost) return warn(`Or insuffisant (${fmtGold(quest.cost)} requis).`);
    spendGold(quest.cost);
    giveReward(quest);
  } else {
    if (quests.active.length >= MAX_ACTIVE_QUESTS) return warn(`Vous suivez déjà ${MAX_ACTIVE_QUESTS} quêtes.`);
    quests.active.push(quest);
    log(`Quête acceptée : ${questObjective(quest)} (${questReward(quest)}).`);
  }
  quests.offers = quests.offers.filter(other => other !== quest);
  commit();
}

export function claimQuest(uid) {
  if (combat || !save.run) return;
  const { quests } = save.run;
  const quest = findQuest(quests.active, uid);
  if (!quest || !isQuestReady(quest)) return;
  if (quest.type === "deliver") removeItem(quest.target, quest.need);
  quests.active = quests.active.filter(other => other !== quest);
  giveReward(quest);
  commit();
}

/** Une quête abandonnée redevient disponible jusqu'au prochain renouvellement, sans son avancement. */
export function dropQuest(uid) {
  if (combat || !save.run) return;
  const { quests } = save.run;
  const quest = findQuest(quests.active, uid);
  if (!quest) return;
  quests.active = quests.active.filter(other => other !== quest);
  quests.offers.push({ ...quest, progress: 0 });
  log(`Quête abandonnée : ${questObjective(quest)}.`);
  commit();
}
