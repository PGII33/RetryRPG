export const GAME_CONFIG = {
  START_AGE: 16,
  BASE_LIFE_EXPECTANCY: 30,
  SHOP_REFRESH_YEARS: 5,
  BASE_SHOP_SLOTS: 4,
  COMPANION_SHOP_REFRESH_YEARS: 10,
  COMPANION_SHOP_SLOTS: 3,
  STAT_UNLOCK: 6,
  EXP_UNLOCK: 20,
  JOB_ACTION_UNLOCK: 10,
  JOB_RESOURCE_UNLOCK: 15,
  EXPLORE_UNLOCK: 20,
  GOLD_SPENT_UNLOCK: 500,
  QUEST_REFRESH_YEARS: 3,
  QUEST_OFFERS: 3,
  MAX_ACTIVE_QUESTS: 4
};

export const STAT_UNLOCK = GAME_CONFIG.STAT_UNLOCK;
export const EXP_UNLOCK = GAME_CONFIG.EXP_UNLOCK;

export const UNLOCK = {
  always: () => true,
  stat: (stat, val = GAME_CONFIG.STAT_UNLOCK) => s => (s.run.maxStats[stat] || 0) >= val,
  liveStat: (stat, val = GAME_CONFIG.STAT_UNLOCK) => s => (s.run.stats[stat] || 0) >= val,
  weaponEvo: (parent, weapon, xp = GAME_CONFIG.EXP_UNLOCK) => s => s.run.classId === parent && (s.run.weaponMastery[weapon]?.xp || 0) >= xp,
  elementEvo: (parent, element, xp = GAME_CONFIG.EXP_UNLOCK) => s => s.run.classId === parent && (s.run.elementMastery[element]?.xp || 0) >= xp,
  jobCount: (prop, val = GAME_CONFIG.JOB_ACTION_UNLOCK) => s => (s.run[prop] || 0) >= val,
  legacyCount: (prop, val) => s => (s.legacy[prop] || 0) >= val
};

export const STATS = [
  ["strength", "Force"],
  ["magic", "Magie"],
  ["agility", "Agilité"],
  ["constitution", "Constitution"],
  ["knowledge", "Savoir"],
  ["luck", "Chance"]
];

export const RANDOM_NAMES = ["Ari", "Arthur", "Jade", "Oscar", "Ambre", "Emma", "Alice", "Bob", "Charlie", "Mira", "Nora", "Iris", "Léo", "Sacha", "Noé", "Alix", "Micky", "Vincent", "Ethan", "Lucien", "Aloyse", "Anna", "Léa", "Thiméo", "Sandy", "Alyson", "Clément", "Nicolas", "Ruben", "Déborah", "Antoine", "Gabriel", "Louise", "Thomas", "Paul", "Marie", "Sophie", "Julien", "Camille", "Lucas", "Chloe", "Maxime", "Manon", "Raphaël", "Silius", "Naélo", "Aura", "Aloysius Dominis", "Julien", "Julie"];
export const ELEMENTS = { fire: "Feu", ice: "Glace", wind: "Vent", earth: "Terre", darkness: "Ténèbres" };
export const WEAPONS = { sword: "Épées", axe: "Haches", hammer: "Masses et marteaux", spear: "Lances", bow: "Arcs et arbalètes", dagger: "Dagues", unarmed: "Mains nues", catalyst: "Catalyseurs" };
export const SLOTS = { main: "Arme principale", off: "Arme secondaire", helmet: "Casque", chest: "Plastron", legs: "Jambières", boots: "Bottes", gloves: "Gants", accessory1: "Accessoire 1", accessory2: "Accessoire 2" };
export const MASTERY_LEVELS = ["Débutant", "Apprenti", "Initié", "Adepte", "Confirmé", "Expert", "Maître", "Légende", "Mythe", "Dieu", "Trancendant", "Suprême"];
export const MASTERY_XP = [0, 5, 20, 45, 80, 125, 180, 500, 1500, 5000, 10000, 99999];
export const BASE_XP = 0.5;
export const BASE_JOB_XP = BASE_XP;
export const BASE_TRAIN_XP = BASE_XP;
export const BASE_WEAPON_XP = BASE_XP;
export const BASE_ELEMENT_XP = BASE_XP;
export const BASE_WIN_XP = BASE_XP;
export const BASE_DIFFICULTY_BONUS_XP = BASE_XP / 2;

export const MASTERY_DOMAINS = {
  ...Object.fromEntries(Object.entries(WEAPONS).map(([id, name]) => [
    id,
    {
      label: name,
      source: "Armes",
      passive: id === "hammer"
        ? { bluntRes: 1.2, damage: 1.5 }
        : id === "bow"
          ? { accuracy: 1.5, attackSpeed: 1 }
          : id === "dagger"
            ? { accuracy: 1, evasion: 1.2 }
            : id === "catalyst"
              ? { magicPower: 1.5, manaRegen: 0.3 }
              : id === "unarmed"
                ? { defense: 1, damage: 1 }
                : { damage: 1.2, accuracy: 0.5 }
    }
  ])),
  ...Object.fromEntries(Object.entries(ELEMENTS).map(([id, name]) => [
    id,
    { label: name, source: "Éléments", passive: { magicPower: 1.5, [`${id}Res`]: 1.5 } }
  ])),
  farmer: { label: "Fermier", source: "Métiers", passive: { workGold: 1, lifeRegen: 0.4 } },
  merchant: { label: "Marchand", source: "Métiers", passive: { workGold: 1, sellBonus: 2 } },
  scholar: { label: "Érudit", source: "Métiers", passive: { workGold: 1, studyYield: 0.8, magicPower: 1 } },
  blacksmith: { label: "Forgeron", source: "Métiers", passive: { workGold: 1, equipmentPower: 1 } },
  alchemist: { label: "Alchimiste", source: "Métiers", passive: { workGold: 1, lifeRegen: 1, magicPower: 0.5 } },
  gambler: { label: "Parieur", source: "Métiers", passive: { workGold: 1, luck: 0.5 } },
  concentration: { label: "Concentration du mana", source: "Techniques", passive: { manaRegen: 0.8, manaEfficiency: 1.5 } },
  manaExpansion: { label: "Expansion de mana", source: "Techniques", passive: { maxMana: 10 } },
  manaHeart: { label: "Cœur de mana", source: "Techniques", passive: { maxHp: 5 } },
  arcaneResonance: { label: "Résonance arcanique", source: "Techniques", passive: { magicPower: 1 } },
  timeMastery: { label: "Maîtrise du temps", source: "Techniques", passive: { lifeExpectancy: 0.5 } },
  poisonResistance: { label: "Maîtrise du poison", source: "Techniques", passive: { poisonRes: 1 } }
};

export const STAT_LABELS = {
  accuracy: "Précision",
  evasion: "Esquive",
  crit: "Coup critique",
  critDamage: "Dégâts critiques",
  attackSpeed: "Vitesse d'attaque",
  defense: "Défense physique",
  lifeRegen: "Régénération de vie",
  maxMana: "Mana maximal",
  manaRegen: "Régénération de mana",
  magicPower: "Puissance magique",
  magicResistance: "Résistance magique",
  slashRes: "Résistance tranchante",
  pierceRes: "Résistance perforante",
  bluntRes: "Résistance contondante",
  fireRes: "Résistance au feu",
  iceRes: "Résistance à la glace",
  windRes: "Résistance au vent",
  earthRes: "Résistance à la terre",
  darknessRes: "Résistance aux ténèbres",
  poisonRes: "Maitrise du poison"
};

export const PASSIVE_LABELS = {
  damage: "Dégâts",
  maxHp: "PV maximaux",
  lifeExpectancy: "ans d'espérance de vie",
  workGold: "or par travail",
  sellBonus: "Bonus de vente",
  studyYield: "Rendement d'étude",
  equipmentPower: "Efficacité d'équipement",
  manaEfficiency: "Efficacité de récupération du mana"
};

export const RES_KEYS = {
  slash: "slashRes",
  pierce: "pierceRes",
  blunt: "bluntRes",
  fire: "fireRes",
  ice: "iceRes",
  wind: "windRes",
  earth: "earthRes",
  darkness: "darknessRes",
  magic: "magicResistance"
};

export const CLASSES = {
  none: { name: "Sans classe", description: "Une voie libre, sans bonus de spécialisation.", stat: null, unlock: UNLOCK.always },
  warrior: { name: "Guerrier", description: "Force, défense physique et maîtrise des armes.", stat: "strength", unlock: UNLOCK.stat("strength") },
  knight: { name: "Chevalier", description: "Évolution du Guerrier spécialisée dans les épées.", stat: "strength", parent: "warrior", hidden: true, weapon: "sword", unlock: UNLOCK.weaponEvo("warrior", "sword") },
  lancer: { name: "Lancier", description: "Évolution du Guerrier spécialisée dans les lances.", stat: "strength", parent: "warrior", hidden: true, weapon: "spear", unlock: UNLOCK.weaponEvo("warrior", "spear") },
  hammerer: { name: "Marteleur", description: "Évolution du Guerrier spécialisée dans les marteaux.", stat: "strength", parent: "warrior", hidden: true, weapon: "hammer", unlock: UNLOCK.weaponEvo("warrior", "hammer") },
  reaver: { name: "Hacheur", description: "Évolution du Guerrier spécialisée dans les haches.", stat: "strength", parent: "warrior", hidden: true, weapon: "axe", unlock: UNLOCK.weaponEvo("warrior", "axe") },
  bloodBerserker: { name: "Berserker Sanguinaire", description: "Évolution du Guerrier qui sacrifie ses propres PV pour déchaîner des frappes sanglantes.", stat: "strength", parent: "warrior", hidden: true, unlock: () => false },
  dragonSlayer: { name: "Tueur de Dragons", description: "Évolution du Guerrier spécialisée dans la traque et l'abattage des dragons.", stat: "strength", parent: "warrior", hidden: true, unlock: () => false },
  mage: { name: "Mage", description: "Mana, puissance magique et théorie arcanique.", stat: "magic", unlock: UNLOCK.stat("magic") },
  fireMage: { name: "Mage de feu", description: "Spécialiste des sorts ardents et des dégâts prolongés.", stat: "magic", element: "fire", parent: "mage", hidden: true, unlock: UNLOCK.elementEvo("mage", "fire") },
  iceMage: { name: "Mage de glace", description: "Spécialiste du contrôle et du ralentissement.", stat: "magic", element: "ice", parent: "mage", hidden: true, unlock: UNLOCK.elementEvo("mage", "ice") },
  windMage: { name: "Mage de vent", description: "Spécialiste des sorts rapides et de l'esquive.", stat: "magic", element: "wind", parent: "mage", hidden: true, unlock: UNLOCK.elementEvo("mage", "wind") },
  earthMage: { name: "Mage de terre", description: "Spécialiste des sorts lourds et de la résistance.", stat: "magic", element: "earth", parent: "mage", hidden: true, unlock: UNLOCK.elementEvo("mage", "earth") },
  darkMage: { name: "Sorcier des Ténèbres", description: "Spécialiste des sorts d'ombre, d'aveuglement et de magie abyssale.", stat: "magic", element: "darkness", parent: "mage", hidden: true, unlock: UNLOCK.elementEvo("mage", "darkness") },
  chronomancer: { name: "Chronomancien", description: "Évolution du Mage qui manipule le temps et sacrifie son âge pour frapper.", stat: "magic", parent: "mage", hidden: true, unlock: () => false },
  evoker: { name: "Évocateur", description: "Spécialiste des catalyseurs dont les élémentaires invoqués sont plus résistants et plus puissants (+30 %).", stat: "magic", parent: "mage", hidden: true, unlock: UNLOCK.weaponEvo("mage", "catalyst") },
  primordial: { name: "Arcaniste primordial", description: "Affinité rare avec les quatre éléments.", stat: "magic", parent: "mage", hidden: true, unlock: s => s.run.classId === "mage" && s.legacy.primalHeart === true },
  ranger: { name: "Rôdeur", description: "Exploration et survie.", stat: "agility", unlock: UNLOCK.stat("agility") },
  archer: { name: "Archer", description: "Évolution du Rôdeur spécialisée dans les arcs.", stat: "agility", parent: "ranger", hidden: true, weapon: "bow", unlock: UNLOCK.weaponEvo("ranger", "bow") },
  rogue: { name: "Voleur", description: "Évolution du Rôdeur spécialisée dans la précision et les dagues.", stat: "agility", parent: "ranger", hidden: true, weapon: "dagger", unlock: UNLOCK.weaponEvo("ranger", "dagger") },
  relicHunter: { name: "Chasseur de reliques", description: "Évolution du Rôdeur dont la puissance croît avec les trésors et reliques qu'il transporte.", stat: "agility", parent: "ranger", hidden: true, unlock: s => s.run.classId === "ranger" && (s.run.discoveredZones?.length || 0) >= 5 && (s.run.itemsFound || 0) >= 8 },
  venomancer: { name: "Maître des Venins", description: "Évolution du Rôdeur qui manipule les toxines mortelles tout en résistant au poison.", stat: "agility", parent: "ranger", hidden: true, unlock: s => s.run.classId === "ranger" && (s.run.techniqueMastery?.poisonResistance?.xp || 0) >= MASTERY_XP[1] },
  luckyman: { name: "Fortuneur", description: "Chance élevée pour des tirages avantageux.", stat: "luck", unlock: UNLOCK.liveStat("luck") },
  richman: { name: "Plein aux as", description: "Évolution du Fortuneur qui convertit sa fortune brute en puissance de frappe.", stat: "luck", parent: "luckyman", hidden: true, unlock: s => s.run.classId === "luckyman" && (s.run.goldSpent || 0) >= GAME_CONFIG.GOLD_SPENT_UNLOCK },
  fateProdigy: { name: "Prodige du destin", description: "Continuité du Fortuneur capable de plier les probabilités à sa volonté.", stat: "luck", parent: "luckyman", hidden: true, unlock: s => s.run.classId === "luckyman" && (s.run.clearedZones || []).includes("catacombs") },
  fortuneOracle: { name: "Oracle de la Fortune", description: "Évolution du Fortuneur guidée par la chance pure, frappant avec précision et attirant l'or.", stat: "luck", parent: "luckyman", hidden: true, unlock: () => false },
  chaosHarlequin: { name: "Arlequin du Chaos", description: "Évolution du Fortuneur qui embrasse le hasard total pour infliger des dégâts imprévisibles et des altérations.", stat: "luck", parent: "luckyman", hidden: true, unlock: () => false },
  guardian: { name: "Gardien", description: "Constitution, défense physique et combat à mains nues.", stat: "constitution", unlock: UNLOCK.stat("constitution") },
  colossus: { name: "Colosse", description: "Évolution du Gardien spécialisée dans les frappes contondantes à mains nues et la résistance.", stat: "constitution", parent: "guardian", hidden: true, weapon: "unarmed", unlock: UNLOCK.weaponEvo("guardian", "unarmed") },
  citadel: { name: "Citadelle", description: "Évolution du Gardien qui convertit sa défense et sa Protection en riposte.", stat: "constitution", parent: "guardian", hidden: true, unlock: () => false },
  monk: { name: "Moine", description: "Évolution du Gardien qui canalise son mana dans des frappes à mains nues.", stat: "constitution", parent: "guardian", hidden: true, unlock: s => s.run.classId === "guardian" && (s.run.techniqueMastery?.concentration?.xp || 0) >= MASTERY_XP[2] },
  savant: { name: "Savant", description: "Savoir, analyse des défenses ennemies et étude du mana.", stat: "knowledge", unlock: UNLOCK.stat("knowledge") },
  archivist: { name: "Archiviste", description: "Évolution du Savant dont la puissance croît avec la maîtrise cumulée des lectures d'archives.", stat: "knowledge", parent: "savant", hidden: true, unlock: s => s.run.classId === "savant" && ARCHIVE_TECHNIQUE_IDS.some(id => (s.run.techniqueMastery?.[id]?.xp || 0) >= MASTERY_XP[2]) },
  strategist: { name: "Stratège", description: "Évolution du Savant qui coordonne ses alliés et réduit leurs coûts en or et en mana.", stat: "knowledge", parent: "savant", hidden: true, unlock: s => s.run.classId === "savant" && (s.run.maxAlliesInWonCombat || 0) >= 2 },
  engineer: { name: "Ingénieur", description: "Évolution du Savant qui met son Savoir au service d'engins perforants et explosifs.", stat: "knowledge", parent: "savant", hidden: true, unlock: s => s.run.classId === "savant" && (s.run.materials || 0) >= GAME_CONFIG.JOB_RESOURCE_UNLOCK },
};

export const CLASS_STARTING_EQUIPMENT = {
  none: null,
  warrior: null,
  mage: null,
  ranger: null,
  luckyman: null,
  richman: null,
  fateProdigy: null,
  fortuneOracle: null,
  chaosHarlequin: null,
  relicHunter: null,
  venomancer: null,
  bloodBerserker: null,
  dragonSlayer: null,
  fireMage: null,
  iceMage: null,
  windMage: null,
  earthMage: null,
  darkMage: null,
  chronomancer: null,
  primordial: null,
  guardian: null,
  colossus: null,
  citadel: null,
  monk: null,
  savant: null,
  archivist: null,
  strategist: null,
  engineer: null,
  knight: "iron-sword",
  lancer: "wooden-spear",
  hammerer: "mallet-hammer",
  reaver: "wood-axe",
  evoker: "oak-staff",
  archer: "short-bow",
  rogue: "iron-dagger"
};

export const JOBS = {
  none: { name: "Sans métier", description: "Travail simple, revenus faibles.", stat: null, unlock: UNLOCK.always, work: 12 },
  farmer: { name: "Fermier", description: "Agriculture et cuisine : revenus stables, plats et constitution.", stat: "constitution", unlock: UNLOCK.jobCount("workActions"), work: 28 },
  merchant: { name: "Marchand", description: "Commerce : meilleurs revenus et prix de vente.", stat: "luck", unlock: UNLOCK.legacyCount("goldEarned", 200), work: 38 },
  gambler: { name: "Parieur", description: "Chance : tirages, jeux et opportunités.", stat: "luck", unlock: UNLOCK.jobCount("explorations", GAME_CONFIG.EXPLORE_UNLOCK), work: 10 },
  scholar: { name: "Érudit", description: "Recherche : savoir, mana et progression élémentaire.", stat: "knowledge", unlock: UNLOCK.jobCount("studyActions"), work: 18 },
  blacksmith: { name: "Forgeron", description: "Forge : matériaux, équipement et maîtrise des marteaux.", stat: "strength", unlock: UNLOCK.jobCount("materials", GAME_CONFIG.JOB_RESOURCE_UNLOCK), work: 32 },
  alchemist: { name: "Alchimiste", description: "Savoir, soins et consommables.", stat: "knowledge", unlock: UNLOCK.jobCount("ingredients", GAME_CONFIG.JOB_RESOURCE_UNLOCK), work: 22 }
};

Object.entries(CLASSES).filter(([id]) => id !== "none").forEach(([id, data]) => {
  MASTERY_DOMAINS[id] = { label: data.name, source: "Classes", passive: { lifeExpectancy: 0.5 } };
});
Object.keys(JOBS).filter(id => id !== "none").forEach(id => {
  MASTERY_DOMAINS[id].passive.lifeExpectancy = 0.5;
});

export const ITEMS = [
  { id: "colossus-heart", name: "Cœur du colosse", kind: "equipment", rarity: "Mythique", price: 0, sell: 180, slot: "accessory1", bonus: { constitution: 2, defense: 4 }, req: {}, description: "Trophée du Colosse de givre, obtenu à deux joueurs." },
  { id: "hydra-fang", name: "Croc de l'hydre", kind: "equipment", rarity: "Mythique", price: 0, sell: 240, slot: "accessory2", bonus: { agility: 2, attackSpeed: 3 }, req: {}, description: "Trophée de l'Hydre des tempêtes, obtenu à deux joueurs." },
  { id: "abyss-mantle", name: "Manteau abyssal", kind: "equipment", rarity: "Mythique", price: 0, sell: 320, slot: "chest", bonus: { magic: 3, maxMana: 20, darknessRes: 20 }, req: {}, description: "Trophée du Dévoreur abyssal, obtenu à deux joueurs." },
  { id: "titan-crown", name: "Couronne du titan", kind: "equipment", rarity: "Mythique", price: 0, sell: 500, slot: "helmet", bonus: { strength: 3, magic: 3, constitution: 3, luck: 3 }, req: {}, description: "Trophée du Titan des origines, obtenu à deux joueurs." },
  { id: "golem-core", name: "Noyau de golem", kind: "special", rarity: "Mythique", price: 0, sell: 200, classUnlock: "citadel", description: "Un cœur minéral indestructible permettant à un Gardien d'évoluer en Citadelle." },
  { id: "iron-sword", name: "Épée de fer", kind: "equipment", rarity: "Commun", slot: "main", weapon: "sword", price: 42, sell: 24, bonus: { strength: 1, accuracy: 2 }, req: { strength: 4 } },
  { id: "hunter-bow", name: "Arc du pisteur", kind: "equipment", rarity: "Inhabituel", slot: "main", weapon: "bow", price: 78, sell: 42, bonus: { agility: 2, accuracy: 4 }, req: { agility: 5 } },
  { id: "oak-staff", name: "Bâton d'aubier", kind: "equipment", rarity: "Commun", slot: "main", weapon: "catalyst", price: 55, sell: 30, bonus: { magic: 1, maxMana: 8, magicPower: 2 }, req: { magic: 4 } },
  { id: "war-hammer", name: "Marteau de guerre", kind: "equipment", rarity: "Rare", slot: "main", weapon: "hammer", price: 130, sell: 70, bonus: { strength: 3, bluntRes: 4, defense: 3 }, req: { strength: 7 } },
  { id: "leather-hood", name: "Capuche de cuir", kind: "equipment", rarity: "Commun", slot: "helmet", price: 35, sell: 18, bonus: { agility: 1, evasion: 2 }, req: { agility: 3 } },
  { id: "guardian-mail", name: "Cotte du gardien", kind: "equipment", rarity: "Rare", slot: "chest", price: 120, sell: 65, bonus: { constitution: 2, defense: 7, slashRes: 5 }, req: { strength: 5, constitution: 6 } },
  { id: "traveler-boots", name: "Bottes de voyage", kind: "equipment", rarity: "Inhabituel", slot: "boots", price: 65, sell: 35, bonus: { agility: 1, evasion: 3, windRes: 3 }, req: { agility: 4 } },
  { id: "wisdom-ring", name: "Anneau de sagesse", kind: "equipment", rarity: "Rare", slot: "accessory1", price: 115, sell: 60, bonus: { knowledge: 2, maxMana: 12, magicPower: 3 }, req: { knowledge: 6 } },
  { id: "health-potion", name: "Potion de soin", kind: "consumable", rarity: "Commun", price: 28, sell: 10, effect: { hp: 25 }, description: "Restaure 25 PV.", stock: 3 },
  { id: "greater-health-potion", name: "Potion de soin avancée", kind: "consumable", rarity: "Inhabituel", price: 50, sell: 25, craft_only: true, effect: { hp: 60 }, description: "Restaure 60 PV." },
  { id: "bread", name: "Pain", kind: "consumable", rarity: "Commun", price: 16, sell: 10, craft_only: true, effect: { hp: 20 }, description: "Restaure 20 PV.", stock: 2 },
  { id: "omelette", name: "Omelette", kind: "consumable", rarity: "Commun", price: 22, sell: 14, craft_only: true, effect: { hp: 30 }, description: "Restaure 30 PV." },
  { id: "pancakes", name: "Crêpes", kind: "consumable", rarity: "Inhabituel", price: 40, sell: 26, craft_only: true, effect: { hp: 35, mana: 10 }, description: "Restaure 35 PV et 10 mana." },
  { id: "cake", name: "Gâteau", kind: "consumable", rarity: "Rare", price: 70, sell: 45, craft_only: true, effect: { hp: 60, mana: 25 }, description: "Restaure 60 PV et 25 mana." },
  { id: "feast", name: "Festin", kind: "consumable", rarity: "Rare", price: 150, sell: 100, craft_only: true, effect: { stat: "constitution", amount: 0.5 }, description: "Augmente durablement la Constitution de 0.5." },
  { id: "mana-potion", name: "Potion de mana", kind: "consumable", rarity: "Inhabituel", price: 46, sell: 17, effect: { mana: 18 }, description: "Restaure 18 mana.", stock: 2 },
  { id: "greater-mana-potion", name: "Potion de mana avancée", kind: "consumable", rarity: "Rare", price: 75, sell: 35, craft_only: true, effect: { mana: 40 }, description: "Restaure 40 mana." },
  { id: "tonic-constitution", name: "Tonique de constitution", kind: "consumable", rarity: "Rare", price: 145, sell: 55, effect: { stat: "constitution", amount: 1 }, description: "Augmente durablement la Constitution.", stock: 1 },
  { id: "old-gem", name: "Gemme ancienne", kind: "valuable", rarity: "Rare", price: 70, sell: 42, description: "Objet de valeur trouvé en exploration." },
  { id: "ore", name: "Minerai de fer", kind: "material", rarity: "Commun", price: 16, sell: 9, description: "Matériau utile au forgeron." },
  { id: "ember", name: "Braise élémentaire", kind: "material", rarity: "Rare", price: 48, sell: 25, description: "Matériau chargé de magie." },
  { id: "medicinal-herb", name: "Herbe médicinale", kind: "ingredient", rarity: "Commun", price: 14, sell: 7, craft_only: true, description: "Une plante apaisante utilisée dans les remèdes et élixirs." },
  { id: "moon-dew", name: "Rosée lunaire", kind: "ingredient", rarity: "Inhabituel", price: 24, sell: 12, craft_only: true, description: "Une goutte brillante recueillie à l'aube, riche en mana." },
  { id: "slime-gel", name: "Gelée d'alchimie", kind: "ingredient", rarity: "Commun", price: 18, sell: 9, craft_only: true, description: "Un extrait visqueux servant de base aux préparations." },
  { id: "mystic-root", name: "Racine mystique", kind: "ingredient", rarity: "Rare", price: 36, sell: 18, craft_only: true, description: "Une racine ancienne recherchée pour les potions avancées." },
  { id: "flour", name: "Farine", kind: "produce", rarity: "Commun", price: 8, sell: 4, craft_only: true, description: "Moulue à la ferme, base de nombreuses recettes." },
  { id: "egg", name: "Œuf", kind: "produce", rarity: "Commun", price: 10, sell: 5, craft_only: true, description: "Un œuf frais du poulailler." },
  { id: "milk", name: "Lait", kind: "produce", rarity: "Commun", price: 10, sell: 5, craft_only: true, description: "Du lait entier tiré le matin même." },
  { id: "sugar", name: "Sucre", kind: "produce", rarity: "Commun", price: 12, sell: 6, craft_only: true, description: "Un sucre doré, indispensable aux desserts." },
  { id: "warrior-blade", name: "Lame du rempart", kind: "equipment", rarity: "Rare", slot: "main", weapon: "sword", classWeapon: "warrior", price: 150, sell: 82, bonus: { strength: 2, defense: 4, accuracy: 2 }, req: { strength: 5 }, description: "Une épée équilibrée pour le Guerrier." },
  { id: "mage-focus", name: "Focaliseur astral", kind: "equipment", rarity: "Rare", slot: "main", weapon: "catalyst", classWeapon: "mage", price: 165, sell: 90, bonus: { magic: 2, maxMana: 18, magicPower: 5 }, req: { magic: 6 }, description: "Un catalyseur conçu pour le Mage." },
  { id: "flame-scepter", name: "Sceptre incandescent", kind: "equipment", rarity: "Rare", slot: "main", weapon: "catalyst", classWeapon: "fireMage", price: 180, sell: 98, bonus: { magic: 2, magicPower: 6, fireRes: 4 }, req: { magic: 7 }, description: "Le foyer du Mage de feu." },
  { id: "frost-orb", name: "Orbe cryogène", kind: "equipment", rarity: "Rare", slot: "main", weapon: "catalyst", classWeapon: "iceMage", price: 180, sell: 98, bonus: { magic: 2, magicPower: 5, iceRes: 5 }, req: { magic: 7 }, description: "Un orbe pour le Mage de glace." },
  { id: "rogue-daggers", name: "Dagues jumelles", kind: "equipment", rarity: "Rare", slot: "main", weapon: "dagger", classWeapon: "rogue", price: 145, sell: 78, bonus: { agility: 2, accuracy: 5, crit: 3 }, req: { agility: 6 }, description: "Les lames rapides du Voleur." },
  { id: "ranger-longbow", name: "Arc des lisières", kind: "equipment", rarity: "Rare", slot: "main", weapon: "bow", classWeapon: "ranger", price: 155, sell: 84, bonus: { agility: 2, attackSpeed: 3, accuracy: 5 }, req: { agility: 6 }, description: "Un arc pour le Rôdeur." },
  { id: "primal-heart", name: "Cœur primordial", kind: "special", rarity: "Mythique", price: 0, sell: 250, classUnlock: "primordial", description: "Une relique arcanique permettant à un Mage d'évoluer en Arcaniste primordial." },
  { id: "iron-helm", name: "Heaume de garde", kind: "equipment", rarity: "Commun", slot: "helmet", price: 48, sell: 25, bonus: { constitution: 1, defense: 3 }, req: { constitution: 4 }, description: "Protège efficacement la tête." },
  { id: "scholar-hood", name: "Capuche de l'érudit", kind: "equipment", rarity: "Inhabituel", slot: "helmet", price: 70, sell: 38, bonus: { knowledge: 2, magicResistance: 2 }, req: { knowledge: 4 }, description: "Un couvre-chef chargé de notes." },
  { id: "scale-cuirass", name: "Cuirasse d'écailles", kind: "equipment", rarity: "Inhabituel", slot: "chest", price: 92, sell: 50, bonus: { strength: 1, constitution: 2, defense: 5 }, req: { strength: 5 }, description: "Une armure solide et mobile." },
  { id: "arcane-robe", name: "Robe des courants", kind: "equipment", rarity: "Rare", slot: "chest", price: 125, sell: 68, bonus: { magic: 2, maxMana: 10, magicResistance: 4 }, req: { magic: 6 }, description: "Une robe amplifiant les flux." },
  { id: "iron-greaves", name: "Grèves ferrées", kind: "equipment", rarity: "Commun", slot: "legs", price: 52, sell: 28, bonus: { constitution: 1, defense: 3, bluntRes: 2 }, req: { constitution: 4 }, description: "Des jambières robustes." },
  { id: "swift-greaves", name: "Jambières de course", kind: "equipment", rarity: "Inhabituel", slot: "legs", price: 78, sell: 42, bonus: { agility: 2, evasion: 3 }, req: { agility: 5 }, description: "Allègent les déplacements." },
  { id: "grip-gauntlets", name: "Gantelets d'impact", kind: "equipment", rarity: "Inhabituel", slot: "gloves", price: 74, sell: 40, bonus: { strength: 2, damage: 2 }, req: { strength: 5 }, description: "Renforcent les frappes." },
  { id: "weaver-gloves", name: "Gants de tisseur", kind: "equipment", rarity: "Rare", slot: "gloves", price: 105, sell: 57, bonus: { magic: 1, accuracy: 3, manaRegen: 1 }, req: { magic: 5 }, description: "Facilitent la manipulation du mana." },
  { id: "iron-buckler", name: "Rondache de fer", kind: "equipment", rarity: "Commun", slot: "off", price: 58, sell: 31, bonus: { defense: 5, slashRes: 3 }, req: { strength: 4 }, description: "Un bouclier secondaire fiable." },
  { id: "focus-tome", name: "Tome de focalisation", kind: "equipment", rarity: "Rare", slot: "off", price: 118, sell: 64, bonus: { knowledge: 2, maxMana: 14, magicPower: 2 }, req: { knowledge: 6 }, description: "Un grimoire utilisable en main secondaire." },
  { id: "luck-charm", name: "Talisman de fortune", kind: "equipment", rarity: "Inhabituel", slot: "accessory1", price: 82, sell: 44, bonus: { luck: 2, crit: 2 }, req: { luck: 5 }, description: "Attire les occasions favorables." },
  { id: "ember-pendant", name: "Pendentif de braise", kind: "equipment", rarity: "Rare", slot: "accessory2", price: 132, sell: 72, bonus: { fireRes: 8, magicPower: 2 }, req: { magic: 5 }, description: "Résiste aux flammes et les attise." },
  { id: "wind-feather", name: "Plume des vents", kind: "equipment", rarity: "Inhabituel", slot: "accessory2", price: 88, sell: 48, bonus: { evasion: 3, windRes: 5, attackSpeed: 1 }, req: { agility: 5 }, description: "Un charme léger qui favorise l'esquive." },
  { id: "wanderer-boots", name: "Bottes de piste", kind: "equipment", rarity: "Commun", slot: "boots", price: 44, sell: 24, bonus: { agility: 1, evasion: 2 }, req: { agility: 3 }, description: "Des bottes fiables pour voyager." },
  { id: "mana-sandals", name: "Sandales de flux", kind: "equipment", rarity: "Rare", slot: "boots", price: 96, sell: 52, bonus: { magic: 1, manaRegen: 2, windRes: 3 }, req: { magic: 5 }, description: "Accélèrent la circulation du mana." },
  { id: "apprentice-wraps", name: "Bandages d'entraînement", kind: "equipment", rarity: "Commun", slot: "gloves", price: 18, sell: 9, bonus: { defense: 1 }, req: {}, description: "Des bandages simples pour protéger les mains." },
  { id: "wooden-spear", name: "Lance en frêne", kind: "equipment", rarity: "Commun", slot: "main", weapon: "spear", price: 40, sell: 20, bonus: { strength: 1, accuracy: 2 }, req: {}, description: "Une lance légère adaptée aux premières escarmouches." },
  { id: "steel-spear", name: "Lance d'acier", kind: "equipment", rarity: "Rare", slot: "main", weapon: "spear", price: 90, sell: 35, bonus: { strength: 1.5, accuracy: 3, evasion : 1 }, req: { agility : 7, strenght : 4}, description: "Une lance lourde et robuste." },
  { id: "wood-axe", name: "Hache de bûcheron", kind: "equipment", rarity: "Commun", slot: "main", weapon: "axe", price: 44, sell: 22, bonus: { strength: 1, damage: 1 }, req: {}, description: "Une hache robuste capable de fendre les défenses." },
  { id: "mallet-hammer", name: "Masse d'arme", kind: "equipment", rarity: "Commun", slot: "main", weapon: "hammer", price: 46, sell: 23, bonus: { strength: 1, bluntRes: 2 }, req: {}, description: "Une masse lourde conçue pour asséner des chocs violents." },
  { id: "short-bow", name: "Arc court", kind: "equipment", rarity: "Commun", slot: "main", weapon: "bow", price: 40, sell: 20, bonus: { agility: 1, accuracy: 2 }, req: {}, description: "Un arc maniable pour les tireurs débutants." },
  { id: "iron-dagger", name: "Poignard de fer", kind: "equipment", rarity: "Commun", slot: "main", weapon: "dagger", price: 38, sell: 19, bonus: { agility: 1, crit: 1 }, req: {}, description: "Une lame courte facile à dissimuler." },
  { id: "lucky-coin", name: "Pièce porte-bonheur", kind: "equipment", rarity: "Commun", slot: "accessory2", price: 30, sell: 15, bonus: { luck: 1 }, req: {}, description: "Une pièce usée qui semble attirer la fortune." },
  { id: "blood-chalice", name: "Calice de sang", kind: "special", rarity: "Rare", price: 0, sell: 120, classUnlock: "bloodBerserker", description: "Une relique écarlate permettant à un Guerrier d'évoluer en Berserker Sanguinaire." },
  { id: "dragon-scale", name: "Écaille draconique", kind: "special", rarity: "Mythique", price: 0, sell: 200, classUnlock: "dragonSlayer", description: "Une écaille impénétrable permettant à un Guerrier d'évoluer en Tueur de Dragons." },
  { id: "hourglass-eternity", name: "Sablier d'éternité", kind: "special", rarity: "Mythique", price: 0, sell: 220, classUnlock: "chronomancer", description: "Un artefact temporel permettant à un Mage d'évoluer en Chronomancien." },
  { id: "destiny-coin", name: "Pièce du Destin", kind: "special", rarity: "Mythique", price: 120, sell: 40, shopEligible: true, description: "Une pièce mystique réservée au Fortuneur : Pile ou Face scelle votre évolution." }
];

export const COMPANIONS = [
  { id: "lyra", name: "Lyra l'Herboriste", role: "Soutien", hp: 90, maxHp: 90, mana: 55, maxMana: 55, speed: 11, defense: 5, power: 8, magicPower: 14, attacks: ["heal", "wind", "ice"], auto: true, unlockCost: 150, combatCost: 20, description: "Soigne les alliés blessés et ralentit les ennemis." },
  { id: "kael", name: "Kael le Rempart", role: "Avant-garde", hp: 135, maxHp: 135, mana: 30, maxMana: 30, speed: 8, defense: 12, power: 14, magicPower: 2, attacks: ["smash", "guard", "hammerer-smash"], auto: true, unlockCost: 220, combatCost: 30, description: "Encaisse les coups et assène des dégâts contondants." },
  { id: "sylva", name: "Sylva la Pisteur", role: "Tireuse", hp: 92, maxHp: 92, mana: 35, maxMana: 35, speed: 16, defense: 6, power: 13, magicPower: 4, attacks: ["pierce", "shot", "rogue-strike"], auto: true, unlockCost: 280, combatCost: 40, description: "Très rapide, excelle contre les cibles vulnérables au perçant." },
  { id: "ignis", name: "Ignis le Pyromancien", role: "Mage", hp: 85, maxHp: 85, mana: 65, maxMana: 65, speed: 12, defense: 4, power: 10, magicPower: 18, attacks: ["fire", "fire-sphere", "slash"], auto: true, unlockCost: 360, combatCost: 55, description: "Inflige de lourds dégâts de feu et des brûlures." }
];

/** `attacks` : couples `[attaque, rang d'affinité requis]`, du plus bas au plus haut. */
export const ELEMENTALS = [
  {
    id: "elem-fire",
    name: "Élémentaire de feu",
    element: "fire",
    role: "Invocation · Feu",
    reqLevel: 1,
    baseHp: 75,
    baseMana: 55,
    baseSpeed: 12,
    baseDefense: 5,
    basePower: 9,
    baseMagicPower: 15,
    attacks: [["fire-punch", 1], ["fire", 1], ["fire-sphere", 2], ["ember-rain", 3], ["supernova", 6]],
    auto: true,
    baseUnlockMana: 25,
    baseCombatMana: 8,
    description: "Esprit ardent lié à l'affinité du Feu. Inflige de lourds dégâts ignés et des brûlures."
  },
  {
    id: "elem-ice",
    name: "Élémentaire de glace",
    element: "ice",
    role: "Invocation · Glace",
    reqLevel: 1,
    baseHp: 85,
    baseMana: 55,
    baseSpeed: 10,
    baseDefense: 7,
    basePower: 8,
    baseMagicPower: 14,
    attacks: [["ice-punch", 1], ["ice", 1], ["ice-spear", 2], ["frost-coffin", 3], ["absolute-zero", 6]],
    auto: true,
    baseUnlockMana: 25,
    baseCombatMana: 8,
    description: "Esprit givré lié à l'affinité de la Glace. Ralentit les ennemis et encaisse les assauts."
  },
  {
    id: "elem-wind",
    name: "Élémentaire de vent",
    element: "wind",
    role: "Invocation · Vent",
    reqLevel: 1,
    baseHp: 70,
    baseMana: 50,
    baseSpeed: 16,
    baseDefense: 4,
    basePower: 9,
    baseMagicPower: 13,
    attacks: [["wind-punch", 1], ["wind", 1], ["wind-cyclone", 2], ["twin-gusts", 3], ["cyclone-eye", 6]],
    auto: true,
    baseUnlockMana: 22,
    baseCombatMana: 7,
    description: "Esprit vif lié à l'affinité du Vent. Frappe rapidement et harcèle les lignes ennemies."
  },
  {
    id: "elem-earth",
    name: "Élémentaire de terre",
    element: "earth",
    role: "Invocation · Terre",
    reqLevel: 1,
    baseHp: 110,
    baseMana: 45,
    baseSpeed: 7,
    baseDefense: 11,
    basePower: 11,
    baseMagicPower: 13,
    attacks: [["earth-punch", 1], ["earth", 1], ["earth-shard", 2], ["stone-carapace", 3], ["fault-line", 6]],
    auto: true,
    baseUnlockMana: 28,
    baseCombatMana: 9,
    description: "Colosse minéral lié à l'affinité de la Terre. Protège le groupe et fissure les défenses."
  },
  {
    id: "elem-darkness",
    name: "Élémentaire des ténèbres",
    element: "darkness",
    role: "Invocation · Ténèbres",
    reqLevel: 1,
    baseHp: 80,
    baseMana: 60,
    baseSpeed: 13,
    baseDefense: 5,
    basePower: 10,
    baseMagicPower: 16,
    attacks: [["darkness-punch", 1], ["darkness", 1], ["abyssal-nova", 2], ["soul-drain", 3], ["eclipse", 6]],
    auto: true,
    baseUnlockMana: 28,
    baseCombatMana: 9,
    description: "Esprit d'ombre lié à l'affinité des Ténèbres. Aveugle et affaiblit ses cibles."
  }
];

export const CREATURES = {
  "frost-colossus": { id: "frost-colossus", name: "Colosse de givre", hp: 320, defense: 14, speed: 10, power: 14, res: { slash: 25, pierce: 30, blunt: -20, fire: -35, ice: 80, wind: 20, earth: 10, magic: 10 }, attacks: ["avalanche", "titan-fist"] },
  "storm-hydra": { id: "storm-hydra", name: "Hydre des tempêtes", hp: 450, defense: 16, speed: 16, power: 20, res: { slash: -20, pierce: 20, blunt: 20, fire: -25, ice: 20, wind: 75, earth: 10, magic: 15 }, attacks: ["venom-storm", "titan-fist"] },
  "abyss-devourer": { id: "abyss-devourer", name: "Dévoreur abyssal", hp: 600, defense: 20, speed: 20, power: 26, res: { slash: 30, pierce: 30, blunt: 15, fire: 10, ice: 20, wind: 20, earth: -20, darkness: 85, magic: -10 }, attacks: ["void-wave", "titan-fist", "soul-shatter"] },
  "origin-titan": { id: "origin-titan", name: "Titan des origines", hp: 850, defense: 26, speed: 24, power: 32, res: { slash: 35, pierce: 35, blunt: 25, fire: 35, ice: 35, wind: 35, earth: 35, magic: 25 }, attacks: ["cataclysm-blast", "titan-fist", "sovereign-judgment"] },
  "ancient-wolf": { id: "ancient-wolf", name: "Loup ancien", hp: 62, defense: 3, speed: 5, power: 5, res: { slash: -15, pierce: 0, blunt: 0, fire: -25, ice: 10, wind: 5, earth: 10, magic: 0 }, attacks: ["bite", "claw"] },
  "goblin-prowler": { id: "goblin-prowler", name: "Gobelin rôdeur", hp: 60, defense: 2, speed: 4, power: 5, res: { slash: 0, pierce: -10, blunt: -15, fire: 0, ice: 0, wind: 10, earth: 0, magic: 0 }, attacks: ["club-hit", "dart"] },
  "rusted-sentinel": { id: "rusted-sentinel", name: "Sentinelle rouillée", hp: 85, defense: 9, speed: 7, power: 8, res: { slash: 45, pierce: 40, blunt: -30, fire: 10, ice: 15, wind: 20, earth: -15, magic: 5 }, attacks: ["heavy-slam", "shield-bash"] },
  "cave-bat": { id: "cave-bat", name: "Chauve-souris", hp: 58, defense: 3, speed: 17, power: 7, res: { slash: 0, pierce: -25, blunt: 10, fire: -20, ice: 5, wind: 35, earth: 0, magic: 5 }, attacks: ["sonic-screech", "fang-bite"] },
  "cliff-harpy": { id: "cliff-harpy", name: "Harpie des falaises", hp: 76, defense: 5, speed: 19, power: 9, res: { slash: 5, pierce: -30, blunt: 10, fire: -15, ice: 5, wind: 50, earth: 20, magic: 5 }, attacks: ["talon-rend", "gale-gust"] },
  "breeze-spirit": { id: "breeze-spirit", name: "Esprit de brise", hp: 72, defense: 4, speed: 18, power: 8, res: { slash: 25, pierce: 20, blunt: 15, fire: 0, ice: 10, wind: 85, earth: -30, magic: -15 }, attacks: ["gale-gust", "wind-heal"] },
  "cursed-skeleton": { id: "cursed-skeleton", name: "Squelette maudit", hp: 92, defense: 8, speed: 10, power: 11, res: { slash: 25, pierce: 65, blunt: -40, fire: -30, ice: 55, wind: 10, earth: 10, magic: 0 }, attacks: ["bone-slash", "chill-touch"] },
  "spectral-priest": { id: "spectral-priest", name: "Prêtre spectral", hp: 84, defense: 5, speed: 12, power: 10, res: { slash: 45, pierce: 45, blunt: 45, fire: -25, ice: 40, wind: 15, earth: 10, magic: -30 }, attacks: ["dark-bolt", "unholy-mend"] },
  "phantom-looter": { id: "phantom-looter", name: "Pillard fantôme", hp: 88, defense: 6, speed: 15, power: 11, res: { slash: 20, pierce: 35, blunt: 40, fire: -20, ice: 30, wind: 15, earth: 5, magic: -30 }, attacks: ["shadow-stab", "venom-blade"] },
  "mimic": { id: "mimic", name: "Mimique", hp: 115, defense: 12, speed: 9, power: 13, res: { slash: 35, pierce: 30, blunt: -20, fire: -35, ice: 15, wind: 10, earth: 20, magic: 20 }, attacks: ["crushing-bite", "acid-spit"] },
  "iron-golem": { id: "iron-golem", name: "Golem de fer", hp: 150, defense: 18, speed: 6, power: 15, res: { slash: 70, pierce: 75, blunt: -25, fire: 30, ice: 25, wind: 20, earth: 35, magic: -35 }, attacks: ["iron-crush", "fortify"] },
  "kobold-queen": { id: "kobold-queen", name: "Reine des kobolds", hp: 105, defense: 8, speed: 14, power: 12, res: { slash: -15, pierce: 10, blunt: 10, fire: 25, ice: -25, wind: 10, earth: 35, magic: 10 }, attacks: ["pick-strike", "rally-cry"] },
  "earth-elemental": { id: "earth-elemental", name: "Élémentaire de terre", hp: 145, defense: 16, speed: 7, power: 14, res: { slash: 50, pierce: 55, blunt: -20, fire: 25, ice: 15, wind: -35, earth: 90, magic: 10 }, attacks: ["quake-stomp", "stone-skin"] },
  "rock-worm": { id: "rock-worm", name: "Ver des roches", hp: 125, defense: 12, speed: 11, power: 13, res: { slash: 15, pierce: -20, blunt: 20, fire: 30, ice: -30, wind: 0, earth: 60, magic: 5 }, attacks: ["tremor-bite", "acid-spit"] },
  "toxic-slime": { id: "toxic-slime", name: "Slime toxique", hp: 130, defense: 10, speed: 9, power: 13, res: { slash: 20, pierce: 55, blunt: 65, fire: -35, ice: 15, wind: 10, earth: 40, magic: -25 }, attacks: ["toxic-splash", "venom-wave"] },
  "swamp-hydra": { id: "swamp-hydra", name: "Hydre des marais", hp: 175, defense: 11, speed: 13, power: 16, res: { slash: -20, pierce: 10, blunt: 15, fire: -35, ice: 30, wind: 10, earth: 30, magic: 10 }, attacks: ["hydra-fangs", "venom-wave"] },
  "storm-griffin": { id: "storm-griffin", name: "Griffon des tempêtes", hp: 145, defense: 10, speed: 23, power: 16, res: { slash: 20, pierce: -20, blunt: 15, fire: 10, ice: 15, wind: 65, earth: -30, magic: 10 }, attacks: ["tempest-dive", "gale-gust"] },
  "wind-elemental": { id: "wind-elemental", name: "Élémentaire de vent", hp: 130, defense: 8, speed: 25, power: 15, res: { slash: 35, pierce: 35, blunt: 25, fire: -15, ice: 15, wind: 95, earth: -40, magic: 15 }, attacks: ["cyclone-burst", "wind-heal"] },
  "ice-elemental": { id: "ice-elemental", name: "Élémentaire de glace", hp: 165, defense: 13, speed: 12, power: 16, res: { slash: 25, pierce: 45, blunt: -25, fire: -45, ice: 95, wind: 30, earth: 15, magic: 15 }, attacks: ["frost-nova", "chill-touch"] },
  "winter-warden": { id: "winter-warden", name: "Gardienne hivernale", hp: 180, defense: 15, speed: 15, power: 17, res: { slash: 30, pierce: 20, blunt: -15, fire: -35, ice: 75, wind: 25, earth: 10, magic: 25 }, attacks: ["glacial-lance", "ice-barrier"] },
  "salamander": { id: "salamander", name: "Salamandre", hp: 185, defense: 12, speed: 17, power: 18, res: { slash: 10, pierce: -15, blunt: 15, fire: 85, ice: -45, wind: 10, earth: 30, magic: 10 }, attacks: ["flame-lash", "lava-breath"] },
  "ember-lord": { id: "ember-lord", name: "Seigneur de braise", hp: 220, defense: 15, speed: 15, power: 20, res: { slash: 35, pierce: 20, blunt: 25, fire: 95, ice: -40, wind: 15, earth: 25, magic: -15 }, attacks: ["inferno-wave", "ember-guard"] },
  "arcane-construct": { id: "arcane-construct", name: "Construct arcanique", hp: 210, defense: 18, speed: 13, power: 19, res: { slash: -20, pierce: 25, blunt: -35, fire: 40, ice: 40, wind: 40, earth: 40, magic: 75 }, attacks: ["arcane-beam", "iron-crush"] },
  "wandering-archmage": { id: "wandering-archmage", name: "Archimage errant", hp: 195, defense: 11, speed: 18, power: 22, res: { slash: -25, pierce: -30, blunt: 0, fire: 45, ice: 45, wind: 30, earth: 25, magic: 70 }, attacks: ["arcane-storm", "arcane-mend"] },
  "silver-valkyrie": { id: "silver-valkyrie", name: "Valkyrie d'argent", hp: 215, defense: 15, speed: 22, power: 21, res: { slash: 45, pierce: 20, blunt: -25, fire: 15, ice: 20, wind: 45, earth: -20, magic: 35 }, attacks: ["celestial-slash", "tempest-dive"] },
  "celestial-guard": { id: "celestial-guard", name: "Garde céleste", hp: 245, defense: 20, speed: 14, power: 20, res: { slash: 55, pierce: 55, blunt: 30, fire: -20, ice: 25, wind: 25, earth: 30, magic: -30 }, attacks: ["halberd-thrust", "fortify"] },
  "shattered-titan": { id: "shattered-titan", name: "Titan brisé", hp: 290, defense: 22, speed: 10, power: 24, res: { slash: 60, pierce: 60, blunt: 20, fire: 35, ice: 20, wind: -25, earth: 60, magic: -35 }, attacks: ["titan-slam", "quake-stomp"] },
  "abyssal-eye": { id: "abyssal-eye", name: "Œil abyssal", hp: 230, defense: 12, speed: 20, power: 23, res: { slash: -20, pierce: -35, blunt: 15, fire: 40, ice: 40, wind: 25, earth: 25, magic: 65 }, attacks: ["void-gaze", "dark-bolt"] },
  "primordial-guardian": { id: "primordial-guardian", name: "Gardien primordial", hp: 360, defense: 20, speed: 17, power: 26, res: { slash: 35, pierce: 35, blunt: 35, fire: 50, ice: 50, wind: 50, earth: 50, magic: 20 }, attacks: ["primal-burst", "titan-slam", "arcane-mend"] },
  "warlord": { id: "warlord", name: "Seigneur de guerre", hp: 330, defense: 22, speed: 18, power: 27, res: { slash: 55, pierce: 45, blunt: 40, fire: 20, ice: -20, wind: 15, earth: 25, magic: -30 }, attacks: ["warlord-cleave", "rally-cry"] },
  "obsidian-colossus": { id: "obsidian-colossus", name: "Colosse d'obsidienne", hp: 390, defense: 26, speed: 11, power: 28, res: { slash: 65, pierce: 65, blunt: -30, fire: 80, ice: -25, wind: 20, earth: 55, magic: 20 }, attacks: ["obsidian-smash", "fortify"] },
  "elemental-avatar": { id: "elemental-avatar", name: "Avatar élémentaire", hp: 350, defense: 18, speed: 21, power: 29, res: { slash: -20, pierce: -20, blunt: -20, fire: 60, ice: 60, wind: 60, earth: 60, magic: 45 }, attacks: ["primal-burst", "cyclone-burst", "frost-nova"] },
  "void-archon": { id: "void-archon", name: "Archonte du vide", hp: 340, defense: 17, speed: 23, power: 30, res: { slash: 20, pierce: 20, blunt: -25, fire: -25, ice: 45, wind: 45, earth: 20, magic: 80 }, attacks: ["void-gaze", "arcane-storm", "arcane-mend"] },
  "shadow-reaper": { id: "shadow-reaper", name: "Faucheur d'ombres", hp: 360, defense: 18, speed: 28, power: 31, res: { slash: 45, pierce: 45, blunt: 15, fire: -25, ice: 25, wind: 50, earth: 15, magic: -20 }, attacks: ["shadow-reap", "venom-blade"] },
  "chaos-sphinx": { id: "chaos-sphinx", name: "Sphinx du chaos", hp: 410, defense: 21, speed: 20, power: 30, res: { slash: 25, pierce: -25, blunt: 40, fire: 30, ice: -20, wind: 25, earth: 50, magic: 55 }, attacks: ["chaos-riddle", "inferno-wave"] },
  "telluric-behemoth": { id: "telluric-behemoth", name: "Béhémoth tellurique", hp: 470, defense: 28, speed: 13, power: 34, res: { slash: 60, pierce: 60, blunt: 30, fire: 40, ice: 20, wind: -35, earth: 90, magic: -25 }, attacks: ["cataclysm-quake", "stone-skin"] },
  "ash-dragon": { id: "ash-dragon", name: "Dragon de cendre", hp: 450, defense: 23, speed: 24, power: 35, res: { slash: 30, pierce: -20, blunt: 25, fire: 90, ice: -40, wind: 40, earth: 45, magic: 25 }, attacks: ["ash-breath", "talon-rend"] },
  "elder-dragon": { id: "elder-dragon", name: "Dragon ancien", hp: 320, defense: 20, speed: 16, power: 24, res: { slash: 25, pierce: -15, blunt: 20, fire: 85, ice: -25, wind: 25, earth: 35, darkness: 20, magic: 30 }, attacks: ["dragon-breath", "dragon-claws"] },
  "eternal-sovereign": { id: "eternal-sovereign", name: "Souverain éternel", hp: 540, defense: 26, speed: 22, power: 38, res: { slash: 50, pierce: 50, blunt: 50, fire: 45, ice: 45, wind: 45, earth: 45, magic: 55 }, attacks: ["sovereign-judgment", "celestial-slash", "arcane-mend"] },
  "soul-architect": { id: "soul-architect", name: "Architecte des âmes", hp: 500, defense: 24, speed: 25, power: 37, res: { slash: 30, pierce: 30, blunt: -20, fire: -20, ice: 55, wind: 55, earth: 30, magic: 75 }, attacks: ["soul-shatter", "void-gaze", "unholy-mend"] }
};

export const ATTACKS = [
  { id: "punch", name: "Coup de poing", type: "physical", damage: "blunt", power: 5, accuracy: 95, mana: 0, weapon: "unarmed", desc: "L'attaque de base accessible à tous." },
  { id: "guardian-bash", name: "Coup de rempart", type: "physical", damage: "blunt", power: 10, accuracy: 93, mana: 0, classId: "guardian", defenseScaling: 0.4, desc: "Une frappe solide du Gardien qui exploite sa Défense physique." },
  { id: "colossus-slam", name: "Écrasement colossal", type: "physical", damage: "blunt", power: 18, accuracy: 86, mana: 5, weapon: "unarmed", classId: "colossus", defenseScaling: 0.65, status: ["stun"], statusChance: 0.35, desc: "Un choc à mains nues amplifié par la Défense pouvant étourdir la cible." },
  { id: "titan-fist", name: "Poing titanesque", type: "physical", damage: "blunt", power: 22, accuracy: 82, mana: 8, weapon: "unarmed", classId: "colossus", defenseScaling: 0.85, status: ["stun"], statusChance: 0.45, desc: "Une frappe contondante écrasante à fort potentiel d'étourdissement." },
  { id: "bastion-strike", name: "Frappe du bastion", type: "physical", damage: "blunt", power: 16, accuracy: 92, mana: 5, classId: "citadel", defenseScaling: 0.7, guardDamageMult: 1.5, desc: "Un coup défensif renforcé par la Défense (dégâts ×1.5 sous Protection)." },
  { id: "aegis-counter", name: "Contre de l'égide", type: "physical", damage: "blunt", power: 21, accuracy: 94, mana: 8, classId: "citadel", defenseScaling: 0.9, guardDamageMult: 1.75, status: ["defenseDown"], statusChance: 0.4, desc: "Fissure la défense adverse et frappe ×1.75 plus fort sous Protection." },
  { id: "twin-palm", name: "Paume double", type: "physical", damage: "blunt", power: 18, accuracy: 95, mana: 5, weapon: "unarmed", classId: "monk", hits: 2, defenseScaling: 0.5, desc: "Deux frappes de paume enchaînées, renforcées par la Défense." },
  { id: "inner-breath", name: "Souffle intérieur", type: "physical", damage: "blunt", power: 16, accuracy: 93, mana: 9, weapon: "unarmed", classId: "monk", defenseScaling: 0.6, lifesteal: 0.5, desc: "Une frappe canalisée qui rend la moitié des dégâts à l'allié le plus blessé." },
  { id: "savant-analysis", name: "Analyse tactique", type: "magic", damage: "magic", power: 11, accuracy: 96, mana: 5, classId: "savant", knowledgeScaling: 0.7, status: ["defenseDown"], statusChance: 0.5, desc: "Une attaque analytique guidée par le Savoir pouvant réduire la défense adverse." },
  { id: "archivist-tome", name: "Sentence des archives", type: "magic", damage: "magic", power: 15, accuracy: 95, mana: 7, classId: "archivist", knowledgeScaling: 0.5, archiveMasteryScaling: 4, desc: "Projette l'énergie des manuscrits étudiés (+4 puissance par rang cumulé d'archive)." },
  { id: "codex-burst", name: "Déflagration du codex", type: "magic", damage: "magic", power: 20, accuracy: 92, mana: 10, classId: "archivist", knowledgeScaling: 0.6, archiveMasteryScaling: 6, status: ["defenseDown"], statusChance: 0.4, desc: "Libère les savoirs archivés (+6 puissance par rang cumulé d'archive)." },
  { id: "strategist-command", name: "Ordre coordonné", type: "physical", damage: "pierce", power: 14, accuracy: 97, mana: 5, classId: "strategist", knowledgeScaling: 0.6, status: ["defenseDown"], statusChance: 0.5, desc: "Une frappe méthodique qui expose les failles ennemies." },
  { id: "grand-scheme", name: "Manœuvre magistrale", type: "magic", damage: "magic", power: 19, accuracy: 96, mana: 8, classId: "strategist", knowledgeScaling: 0.8, status: ["slow", "defenseDown"], statusChance: 0.45, desc: "Désorganise l'ennemi en combinant Ralentissement et Défense réduite." },
  { id: "mechanical-bolt", name: "Carreau mécanique", type: "physical", damage: "pierce", power: 16, accuracy: 96, mana: 5, classId: "engineer", knowledgeScaling: 0.6, ignoreDefense: 0.5, desc: "Un trait propulsé qui ignore 50% des résistances positives de la cible." },
  { id: "grenade", name: "Grenade artisanale", type: "physical", damage: "blunt", power: 14, accuracy: 90, mana: 10, classId: "engineer", knowledgeScaling: 0.5, target: "all", desc: "Une charge explosive qui frappe tous les ennemis." },
  { id: "fire-punch", name: "Poing ardent", type: "physical", damage: "fire", element: "fire", power: 7, accuracy: 93, mana: 0, status: ["burn"], statusChance: 0.35, desc: "Une frappe enflammée qui peut brûler la cible." },
  { id: "ice-punch", name: "Poing glacial", type: "physical", damage: "ice", element: "ice", power: 7, accuracy: 95, mana: 0, status: ["slow"], statusChance: 0.4, desc: "Un coup givré qui peut ralentir la cible." },
  { id: "wind-punch", name: "Poing cyclonique", type: "physical", damage: "wind", element: "wind", power: 6, accuracy: 98, mana: 0, status: ["offBalance"], statusChance: 0.35, desc: "Une frappe fulgurante portée par le vent, très précise, qui peut déséquilibrer la cible." },
  { id: "earth-punch", name: "Poing tellurique", type: "physical", damage: "earth", element: "earth", power: 9, accuracy: 88, mana: 0, status: ["defenseDown"], statusChance: 0.35, desc: "Un impact lourd chargé d'énergie tellurique pouvant fissurer la défense." },
  { id: "darkness-punch", name: "Poing ténébreux", type: "physical", damage: "darkness", element: "darkness", power: 8, accuracy: 93, mana: 0, status: ["blind"], statusChance: 0.35, desc: "Une frappe d'ombre qui peut aveugler la cible." },
  { id: "slash", name: "Frappe tranchante", type: "physical", damage: "slash", power: 9, accuracy: 92, mana: 0, weapon: "sword", desc: "Une attaque fiable à l'épée." },
  { id: "pierce", name: "Estoc précis", type: "physical", damage: "pierce", power: 8, accuracy: 97, mana: 0, weapon: "spear", desc: "Une attaque de lance à la précision élevée." },
  { id: "smash", name: "Grand coup", type: "physical", damage: "blunt", power: 13, accuracy: 80, mana: 0, weapon: "hammer", desc: "Lent mais puissant." },
  { id: "shot", name: "Tir lointain", type: "physical", damage: "pierce", power: 9, accuracy: 91, mana: 0, weapon: "bow", desc: "Frappe à distance." },
  { id: "fire", name: "Braise", type: "magic", damage: "fire", element: "fire", power: 12, accuracy: 90, mana: 8, status: ["burn"], desc: "Brûle la cible." },
  { id: "ice", name: "Éclat de glace", type: "magic", damage: "ice", element: "ice", power: 12, accuracy: 94, mana: 7, status: ["slow"], desc: "Ralentit la cible." },
  { id: "wind", name: "Lame de vent", type: "magic", damage: "wind", element: "wind", power: 11, accuracy: 97, mana: 6, status: ["offBalance"], desc: "Rapide et précise, déséquilibre la cible." },
  { id: "earth", name: "Secousse tellurique", type: "magic", damage: "earth", element: "earth", power: 17, accuracy: 84, mana: 10, desc: "Frappe lourde et lente." },
  { id: "darkness", name: "Voile d'ombre", type: "magic", damage: "darkness", element: "darkness", power: 12, accuracy: 94, mana: 8, status: ["blind"], desc: "Enveloppe l'ennemi d'obscurité et l'aveugle (-25 Précision)." },
  { id: "heal", name: "Soin", type: "heal", power: 0, accuracy: 100, mana: 10, desc: "Restaure des PV." },
  // Attaques exclusives des élémentaires invoqués : ni classe ni maîtrise ne les enseigne au joueur.
  { id: "ember-rain", name: "Pluie de braises", type: "magic", damage: "fire", element: "fire", power: 14, accuracy: 90, mana: 12, target: "all", status: ["burn"], statusChance: 0.5, desc: "Une averse incandescente s'abat sur tous les ennemis et peut les brûler." },
  { id: "supernova", name: "Supernova", type: "magic", damage: "fire", element: "fire", power: 45, accuracy: 90, mana: 20, hpCost: 0.15, hpDamageMult: 1, desc: "L'élémentaire consume 15 % de ses PV max dans une explosion dévastatrice." },
  { id: "frost-coffin", name: "Cercueil de givre", type: "magic", damage: "ice", element: "ice", power: 16, accuracy: 92, mana: 12, status: ["stun"], statusChance: 0.6, desc: "Enferme la cible dans la glace et peut l'étourdir." },
  { id: "absolute-zero", name: "Zéro absolu", type: "magic", damage: "ice", element: "ice", power: 20, accuracy: 92, mana: 20, target: "all", status: ["slow"], desc: "Fige l'air du champ de bataille et ralentit tous les ennemis." },
  { id: "twin-gusts", name: "Double rafale", type: "magic", damage: "wind", element: "wind", power: 20, accuracy: 98, mana: 10, hits: 2, status: ["offBalance"], desc: "Deux frappes successives : la première déséquilibre la cible pour la seconde." },
  { id: "cyclone-eye", name: "Œil du cyclone", type: "magic", damage: "wind", element: "wind", power: 22, accuracy: 100, mana: 20, target: "all", status: ["offBalance"], desc: "Une tempête presque inévitable qui déséquilibre tous les ennemis." },
  { id: "stone-carapace", name: "Carapace de pierre", type: "buff", element: "earth", power: 0, accuracy: 100, mana: 12, target: "all", desc: "Enveloppe toute l'équipe de roche : Protection pour chaque allié." },
  { id: "fault-line", name: "Faille", type: "magic", damage: "earth", element: "earth", power: 30, accuracy: 86, mana: 18, status: ["defenseDown", { id: "stun", chance: 0.4 }], desc: "Ouvre le sol sous la cible : brise sa défense et peut l'étourdir." },
  { id: "soul-drain", name: "Drain d'âme", type: "magic", damage: "darkness", element: "darkness", power: 16, accuracy: 94, mana: 12, lifesteal: 0.5, desc: "Rend la moitié des dégâts infligés à l'allié le plus blessé." },
  { id: "eclipse", name: "Éclipse", type: "magic", damage: "darkness", element: "darkness", power: 18, accuracy: 93, mana: 20, target: "all", status: ["blind"], desc: "Plonge tous les ennemis dans le noir et les aveugle." },
  { id: "guard", name: "Garde", type: "buff", power: 0, accuracy: 100, mana: 4, desc: "Protection temporaire réduisant les dégâts subis." },
  { id: "mana-sphere", name: "Sphère de mana", type: "magic", damage: "magic", power: 14, accuracy: 94, mana: 7, classId: "mage", desc: "Une sphère arcanique qui renforce la maîtrise du Mage." },
  { id: "warrior-strike", name: "Frappe du guerrier", type: "physical", damage: "blunt", power: 11, accuracy: 92, mana: 0, classId: "warrior", desc: "Une frappe fondée sur la force du Guerrier." },
  { id: "knight-slash", name: "Coup d'épée", type: "physical", damage: "slash", power: 16, accuracy: 94, mana: 3, weapon: "sword", classId: "knight", desc: "Le coup emblématique du Chevalier." },
  { id: "lancer-thrust", name: "Pointe de lance", type: "physical", damage: "pierce", power: 14, accuracy: 96, mana: 4, weapon: "spear", classId: "lancer", status: ["defenseDown"], desc: "Une attaque précise du Lancier qui perce les défenses." },
  { id: "archer-shot", name: "Tir de précision", type: "physical", damage: "pierce", power: 16, accuracy: 98, mana: 3, weapon: "bow", classId: "archer", desc: "Un tir maîtrisé de l'Archer." },
  { id: "rogue-strike", name: "Frappe sournoise", type: "physical", damage: "pierce", power: 14, accuracy: 96, mana: 3, weapon: "dagger", classId: "rogue", status: ["poison"], desc: "Une attaque rapide et empoisonnée du Voleur." },
  { id: "ranger-strike", name: "Coup rapide", type: "physical", damage: "pierce", power: 12, accuracy: 95, mana: 0, classId: "ranger", desc: "Un tir précis du Rôdeur." },
  { id: "relic-strike", name: "Frappe de relique", type: "physical", damage: "pierce", power: 14, accuracy: 96, mana: 5, relicScaling: 1.5, classId: "relicHunter", status: ["defenseDown"], statusChance: 0.5, desc: "Exploite l'énergie des reliques transportées (+1.5 puissance par objet rare, mythique ou de valeur)." },
  { id: "fire-sphere", name: "Sphère ardente", type: "magic", damage: "fire", element: "fire", power: 17, accuracy: 90, mana: 9, classId: "fireMage", status: ["burn"], desc: "Une sphère de flammes du Mage de feu." },
  { id: "ice-spear", name: "Lance de glace", type: "magic", damage: "ice", element: "ice", power: 17, accuracy: 93, mana: 9, classId: "iceMage", status: ["slow"], desc: "Un projectile glacé du Mage de glace." },
  { id: "wind-cyclone", name: "Cyclone tranchant", type: "magic", damage: "wind", element: "wind", power: 17, accuracy: 97, mana: 8, classId: "windMage", status: ["offBalance"], desc: "Un courant violent du Mage de vent qui déséquilibre la cible." },
  { id: "earth-shard", name: "Éclat tellurique", type: "magic", damage: "earth", element: "earth", power: 19, accuracy: 86, mana: 10, classId: "earthMage", status: ["defenseDown"], desc: "Une masse de terre condensée qui fissure la défense." },
  { id: "origin-ray", name: "Rayon des origines", type: "magic", damage: "magic", power: 24, accuracy: 89, mana: 13, classId: "primordial", status: ["burn", "slow", "defenseDown"], desc: "La puissance des quatre éléments réunis. Applique Brûlure, Ralentissement et Défense réduite." },
  { id: "lucky-punch", name: "Lucky Punch", type: "physical", damage: "blunt", power: 6, accuracy: 88, mana: 0, classId: "luckyman", luckScaling: 0.6, luckCritBonus: 10, desc: "Un coup imprévisible dont la puissance et les chances de critique augmentent avec la Chance." },
  { id: "gold-rain", name: "Pluie d'or", type: "physical", damage: "blunt", power: 16, accuracy: 95, mana: 0, goldCost: 15, luckScaling: 0.7, goldScaling: 0.04, classId: "richman", desc: "Projette 15 pièces d'or à pleine puissance. Les dégâts augmentent avec votre Chance et votre or en poche." },
  { id: "fate-draw", name: "Tirage du destin", type: "magic", damage: "magic", power: 15, accuracy: 96, mana: 8, luckScaling: 0.9, luckCritBonus: 18, randomStatus: ["burn", "slow", "poison", "defenseDown"], classId: "fateProdigy", desc: "Manipule le destin pour frapper avec une chance critique décuplée et infliger une altération aléatoire." },
  { id: "hammerer-smash", name: "Impact dévastateur", type: "physical", damage: "blunt", power: 19, accuracy: 83, mana: 6, weapon: "hammer", classId: "hammerer", status: ["stun"], statusChance: 0.4, desc: "Un coup de marteau écrasant pouvant étourdir la cible." },
  { id: "reaver-cleave", name: "Entaille sauvage", type: "physical", damage: "slash", power: 18, accuracy: 90, mana: 5, weapon: "axe", classId: "reaver", desc: "Un puissant coup de hache capable de fendre les défenses adverses." },
  { id: "evoker-overload", name: "Surcharge arcanique", type: "magic", damage: "magic", power: 20, accuracy: 93, mana: 11, weapon: "catalyst", classId: "evoker", desc: "Le catalyseur concentre le mana pour libérer une décharge arcanique dévastatrice." },
  { id: "crimson-slash", name: "Entaille écarlate", type: "physical", damage: "slash", power: 20, accuracy: 93, mana: 0, hpCost: 0.12, hpDamageMult: 1.5, classId: "bloodBerserker", desc: "Sacrifie 12% de vos PV max pour asséner une entaille sanglante (dégâts ×1.5)." },
  { id: "blood-frenzy", name: "Frénésie sanglante", type: "physical", damage: "slash", power: 26, accuracy: 90, mana: 0, hpCost: 0.18, hpDamageMult: 1.85, classId: "bloodBerserker", desc: "Sacrifie 18% de vos PV max pour déchaîner une rage dévastatrice (dégâts ×1.85)." },
  { id: "dragon-piercer", name: "Perce-dragon", type: "physical", damage: "pierce", power: 22, accuracy: 94, mana: 6, ignoreDefense: 0.5, classId: "dragonSlayer", desc: "Une frappe perforante lourde qui ignore 50% des résistances positives de la cible." },
  { id: "wyrm-cleaver", name: "Fendeur de wyrm", type: "physical", damage: "slash", power: 26, accuracy: 90, mana: 8, ignoreDefense: 0.65, classId: "dragonSlayer", desc: "Un coup colossal qui fend les écailles et ignore 65% des résistances positives." },
  { id: "abyssal-nova", name: "Nova abyssale", type: "magic", damage: "darkness", element: "darkness", power: 19, accuracy: 91, mana: 10, classId: "darkMage", status: ["blind"], statusChance: 0.6, desc: "Libère une explosion de ténèbres pouvant aveugler la cible." },
  { id: "chrono-bolt", name: "Trait temporel", type: "magic", damage: "magic", power: 17, accuracy: 95, mana: 0, ageCost: 1, lifeExpectancyScaling: true, classId: "chronomancer", desc: "Consomme 1 an d'âge. Les dégâts augmentent selon votre espérance de vie et les années restantes." },
  { id: "temporal-collapse", name: "Effondrement temporel", type: "magic", damage: "magic", power: 42, accuracy: 92, mana: 0, ageCost: 2, lifeExpectancyScaling: true, classId: "chronomancer", desc: "Consomme 2 ans d'âge pour libérer une distorsion temporelle dévastatrice." },
  { id: "toxic-fang", name: "Croc toxique", type: "physical", damage: "pierce", power: 16, accuracy: 96, mana: 5, classId: "venomancer", selfPoison: true, status: ["poison"], desc: "Empoisonne la cible et le lanceur avec un venin (niv. 1 à 7 selon votre Maîtrise du poison)." },
  { id: "miasma-burst", name: "Éruption de miasmes", type: "magic", damage: "magic", power: 21, accuracy: 93, mana: 9, classId: "venomancer", selfPoison: true, status: ["poison"], desc: "Libère un nuage toxique qui infecte la cible et le lanceur (poison niv. 1 à 7)." },
  { id: "golden-verdict", name: "Verdict doré", type: "magic", damage: "magic", power: 16, accuracy: 99, mana: 5, luckScaling: 0.9, luckCritBonus: 12, goldGain: 10, classId: "fortuneOracle", desc: "Une frappe quasi immanquable portée par la Chance qui rapporte de l'or en combat." },
  { id: "predestined-strike", name: "Frappe prédestinée", type: "physical", damage: "blunt", power: 20, accuracy: 100, mana: 7, luckScaling: 1.1, luckCritBonus: 18, goldGain: 18, classId: "fortuneOracle", desc: "Un coup inéluctable amplifié par la Chance qui génère un bonus d'or." },
  { id: "chaos-toss", name: "Lancer chaotique", type: "physical", damage: "pierce", power: 14, accuracy: 92, mana: 4, luckScaling: 0.6, chaosVariance: [0.5, 2.5], randomStatus: ["burn", "slow", "stun", "poison", "defenseDown", "blind"], classId: "chaosHarlequin", desc: "Inflige des dégâts imprévisibles (×0.5 à ×2.5 selon la Chance) et une altération aléatoire." },
  { id: "jester-roulette", name: "Roulette du bouffon", type: "magic", damage: "magic", power: 18, accuracy: 90, mana: 8, luckScaling: 0.8, luckCritBonus: 12, chaosVariance: [0.5, 2.5], randomStatus: ["burn", "slow", "stun", "poison", "defenseDown", "blind"], classId: "chaosHarlequin", desc: "Déclenche une décharge chaotique à variance extrême (×0.5 à ×2.5) avec altération aléatoire." }
];

export const ZONES = [
  { id: "forest", name: "Forêt ancienne", difficulty: 1, description: "Loups et gobelins entre les racines.", enemy: ["Loup ancien", "Gobelin rôdeur"], encounters: [["ancient-wolf"], ["goblin-prowler"]], reward: ["ore", "health-potion", "medicinal-herb"] },
  { id: "ruins", name: "Ruines oubliées", difficulty: 2, description: "Des sentinelles gardent les pierres.", enemy: ["Sentinelle rouillée", "Chauve-souris"], encounters: [["rusted-sentinel", "cave-bat"], ["cave-bat", "cave-bat"]], reward: ["old-gem", "ore"], req: { stat: "knowledge", value: 5 } },
  { id: "canyon", name: "Gorges venteuses", difficulty: 2, description: "Des courants violents balaient les parois rocheuses.", enemy: ["Harpie des falaises", "Esprit de brise"], encounters: [["cliff-harpy", "breeze-spirit"], ["cliff-harpy", "cliff-harpy"]], reward: ["wind-feather", "wanderer-boots", "medicinal-herb"], req: { stat: "agility", value: 5 } },
  { id: "crypt", name: "Crypte maudite", difficulty: 3, description: "Les morts y refusent le repos.", enemy: ["Squelette maudit", "Prêtre spectral"], encounters: [["cursed-skeleton", "spectral-priest"], ["cursed-skeleton", "cursed-skeleton"]], reward: ["mana-potion", "old-gem", "blood-chalice"], req: { stat: "constitution", value: 6 } },
  { id: "catacombs", name: "Catacombes oubliées", difficulty: 3, description: "Des passages cachés regorgent de trésors piégés.", enemy: ["Pillard fantôme", "Mimique"], encounters: [["phantom-looter", "mimic"], ["phantom-looter", "phantom-looter"]], reward: ["luck-charm", "old-gem", "iron-dagger"], req: { stat: "luck", value: 6 } },
  { id: "mines", name: "Mines profondes", difficulty: 4, description: "La roche tremble sous les marteaux.", enemy: ["Golem de fer", "Reine des kobolds"], encounters: [["iron-golem", "kobold-queen"], ["kobold-queen", "rusted-sentinel"]], reward: ["ore", "war-hammer", "golem-core"], req: { stat: "strength", value: 7 } },
  { id: "cavern", name: "Caverne tellurique", difficulty: 4, description: "Les cristaux souterrains résonnent d'une énergie lourde.", enemy: ["Élémentaire de terre", "Ver des roches"], encounters: [["earth-elemental", "rock-worm"], ["rock-worm", "rock-worm"]], reward: ["ore", "oak-staff", "iron-greaves", "golem-core"], req: { element: "earth", value: 1 } },
  { id: "swamp", name: "Marais toxique", difficulty: 5, description: "Chaque brume peut être un poison.", enemy: ["Slime toxique", "Hydre des marais"], encounters: [["toxic-slime", "swamp-hydra"], ["toxic-slime", "toxic-slime"]], reward: ["tonic-constitution", "ember", "slime-gel"], req: { stat: "constitution", value: 8 } },
  { id: "peaks", name: "Cimes des tempêtes", difficulty: 5, description: "La foudre et les bourrasques frappent sans relâche.", enemy: ["Griffon des tempêtes", "Élémentaire de vent"], encounters: [["storm-griffin", "wind-elemental"], ["storm-griffin", "cliff-harpy"]], reward: ["wind-feather", "traveler-boots", "moon-dew"], req: { element: "wind", value: 1 } },
  { id: "sanctuary", name: "Sanctuaire gelé", difficulty: 6, description: "La glace conserve une magie ancienne.", enemy: ["Élémentaire de glace", "Gardienne hivernale"], encounters: [["ice-elemental", "winter-warden"], ["ice-elemental", "cursed-skeleton"]], reward: ["mana-potion", "wisdom-ring", "moon-dew"], req: { element: "ice", value: 1 } },
  { id: "volcano", name: "Volcan ardent", difficulty: 7, description: "La lave nourrit des monstres furieux.", enemy: ["Salamandre", "Seigneur de braise"], encounters: [["salamander", "ember-lord"], ["salamander", "salamander"]], reward: ["ember"], req: { element: "fire", value: 2 } },
  { id: "tower", name: "Tour des arcanes", difficulty: 8, description: "Les sorts y prennent vie.", enemy: ["Construct arcanique", "Archimage errant"], encounters: [["arcane-construct", "wandering-archmage"], ["arcane-construct", "arcane-construct"]], reward: ["wisdom-ring", "ember", "mystic-root", "hourglass-eternity"], req: { stat: "magic", value: 10 } },
  { id: "dragon-lair", name: "Antre du Dragon", difficulty: 8, description: "Une caverne calcinée où sommeille un dragon millénaire.", enemy: ["Dragon ancien"], encounters: [["elder-dragon"]], reward: ["dragon-scale", "ember", "guardian-mail"], req: { stat: "strength", value: 10 } },
  { id: "citadel", name: "Citadelle céleste", difficulty: 8, description: "Une forteresse suspendue gardée par des duellistes d'élite.", enemy: ["Valkyrie d'argent", "Garde céleste"], encounters: [["silver-valkyrie", "celestial-guard"], ["silver-valkyrie", "silver-valkyrie"]], reward: ["swift-greaves", "arcane-robe", "mystic-root"], req: { stat: "agility", value: 11 } },
  { id: "abyss", name: "Abîme des titans", difficulty: 9, description: "Les colosses ne tolèrent aucune faiblesse.", enemy: ["Titan brisé", "Œil abyssal"], encounters: [["shattered-titan", "abyssal-eye"], ["abyssal-eye", "abyssal-eye"]], reward: ["guardian-mail", "old-gem"], req: { stat: "constitution", value: 12 } },
  { id: "origins", name: "Donjon des origines", difficulty: 10, description: "Le Gardien primordial attend au commencement.", enemy: ["Gardien primordial"], encounters: [["primordial-guardian"]], reward: ["primal-heart"], boss: true, req: { stat: "magic", value: 13 } },
  { id: "bastion", name: "Bastion des seigneurs", difficulty: 11, description: "Une forteresse d'acier tenue par des champions immortels.", enemy: ["Seigneur de guerre", "Colosse d'obsidienne"], encounters: [["warlord", "obsidian-colossus"]], reward: ["warrior-blade", "guardian-mail", "tonic-constitution"], req: { stat: "strength", value: 14 } },
  { id: "nexus", name: "Nexus astral", difficulty: 12, description: "Les flux élémentaires s'entrechoquent hors du temps.", enemy: ["Avatar élémentaire", "Archonte du vide"], encounters: [["elemental-avatar", "void-archon"]], reward: ["mage-focus", "ember-pendant", "mystic-root"], req: { stat: "knowledge", value: 15 } },
  { id: "rift", name: "Faille du destin", difficulty: 13, description: "Un labyrinthe instable où seule une fortune insolente permet de survivre.", enemy: ["Faucheur d'ombres", "Sphinx du chaos"], encounters: [["shadow-reaper", "chaos-sphinx"]], reward: ["rogue-daggers", "ranger-longbow"], req: { stat: "luck", value: 15 } },
  { id: "cataclysm", name: "Cratère du cataclysme", difficulty: 14, description: "La terre et le magma fusionnent sous une pression écrasante.", enemy: ["Béhémoth tellurique", "Dragon de cendre"], encounters: [["telluric-behemoth", "ash-dragon"]], reward: ["tonic-constitution", "ember"], req: { element: "earth", value: 4 } },
  { id: "pantheon", name: "Panthéon de l'éternité", difficulty: 15, description: "Le sanctuaire ultime où reposent les créateurs de la lignée.", enemy: ["Souverain éternel", "Architecte des âmes"], encounters: [["eternal-sovereign", "soul-architect"]], reward: ["tonic-constitution"], boss: true, req: { stat: "constitution", value: 18 } }
];

export const ENEMY_ATTACKS = {
  "titan-fist": { id: "titan-fist", name: "Poing titanesque", type: "physical", damage: "blunt", power: 18, accuracy: 88, target: "single", status: ["stun"], statusChance: 0.2 },
  "avalanche": { id: "avalanche", name: "Avalanche", type: "magic", damage: "ice", power: 6, accuracy: 90, target: "all", status: ["slow"], statusChance: 0.4 },
  "venom-storm": { id: "venom-storm", name: "Tempête de venin", type: "magic", damage: "wind", power: 6, accuracy: 92, target: "all", status: ["poison"], statusChance: 0.4 },
  "void-wave": { id: "void-wave", name: "Vague du néant", type: "magic", damage: "darkness", power: 8, accuracy: 92, target: "all", status: ["blind"], statusChance: 0.4 },
  "cataclysm-blast": { id: "cataclysm-blast", name: "Déflagration originelle", type: "magic", damage: "fire", power: 10, accuracy: 93, target: "all", status: ["burn"], statusChance: 0.5 },
  "bite": { id: "bite", name: "Morsure sauvage", type: "physical", damage: "pierce", power: 2, accuracy: 95, target: "single" },
  "claw": { id: "claw", name: "Coup de griffes", type: "physical", damage: "slash", power: 2, accuracy: 92, target: "single" },
  "club-hit": { id: "club-hit", name: "Coup de gourdin", type: "physical", damage: "blunt", power: 2, accuracy: 90, target: "single" },
  "dart": { id: "dart", name: "Trait furtif", type: "physical", damage: "pierce", power: 1, accuracy: 96, target: "single" },
  "heavy-slam": { id: "heavy-slam", name: "Écrasement lourd", type: "physical", damage: "blunt", power: 5, accuracy: 86, target: "single" },
  "shield-bash": { id: "shield-bash", name: "Coup de bouclier", type: "physical", damage: "blunt", power: 3, accuracy: 92, target: "single", status: ["stun"], statusChance: 0.25 },
  "sonic-screech": { id: "sonic-screech", name: "Cri strident", type: "magic", damage: "wind", power: 3, accuracy: 95, target: "all" },
  "fang-bite": { id: "fang-bite", name: "Morsure vive", type: "physical", damage: "pierce", power: 4, accuracy: 94, target: "single" },
  "talon-rend": { id: "talon-rend", name: "Serres lacérantes", type: "physical", damage: "slash", power: 5, accuracy: 94, target: "single" },
  "gale-gust": { id: "gale-gust", name: "Bourrasque tranchante", type: "magic", damage: "wind", power: 4, accuracy: 92, target: "all", status: ["slow"], statusChance: 0.25 },
  "wind-heal": { id: "wind-heal", name: "Souffle régénérant", type: "heal", damage: "wind", power: 14, accuracy: 100, target: "single" },
  "bone-slash": { id: "bone-slash", name: "Entaille d'os", type: "physical", damage: "slash", power: 5, accuracy: 90, target: "single" },
  "chill-touch": { id: "chill-touch", name: "Étreinte glaciale", type: "magic", damage: "ice", power: 4, accuracy: 93, target: "single", status: ["slow"], statusChance: 0.4 },
  "dark-bolt": { id: "dark-bolt", name: "Trait ténébreux", type: "magic", damage: "magic", power: 6, accuracy: 94, target: "single" },
  "unholy-mend": { id: "unholy-mend", name: "Suture spectrale", type: "heal", damage: "magic", power: 18, accuracy: 100, target: "single" },
  "shadow-stab": { id: "shadow-stab", name: "Poignard fantôme", type: "physical", damage: "pierce", power: 6, accuracy: 96, target: "single" },
  "venom-blade": { id: "venom-blade", name: "Lame venimeuse", type: "physical", damage: "pierce", power: 5, accuracy: 93, target: "single", status: ["poison"], statusChance: 0.55 },
  "crushing-bite": { id: "crushing-bite", name: "Mâchoire d'acier", type: "physical", damage: "blunt", power: 7, accuracy: 88, target: "single", status: ["defenseDown"], statusChance: 0.4 },
  "acid-spit": { id: "acid-spit", name: "Jet corrosif", type: "magic", damage: "earth", power: 5, accuracy: 92, target: "all", status: ["defenseDown"], statusChance: 0.35 },
  "iron-crush": { id: "iron-crush", name: "Marteau colossal", type: "physical", damage: "blunt", power: 8, accuracy: 84, target: "single", status: ["stun"], statusChance: 0.3 },
  "fortify": { id: "fortify", name: "Bastion d'acier", type: "buff", damage: "blunt", power: 0, accuracy: 100, target: "single" },
  "pick-strike": { id: "pick-strike", name: "Coup de pioche", type: "physical", damage: "pierce", power: 6, accuracy: 92, target: "single", status: ["defenseDown"], statusChance: 0.3 },
  "rally-cry": { id: "rally-cry", name: "Cri de ralliement", type: "buff", damage: "blunt", power: 0, accuracy: 100, target: "all" },
  "quake-stomp": { id: "quake-stomp", name: "Secousse sismique", type: "magic", damage: "earth", power: 7, accuracy: 88, target: "all", status: ["slow"], statusChance: 0.3 },
  "stone-skin": { id: "stone-skin", name: "Peau de granit", type: "buff", damage: "earth", power: 0, accuracy: 100, target: "single" },
  "tremor-bite": { id: "tremor-bite", name: "Morsure tellurique", type: "physical", damage: "pierce", power: 7, accuracy: 90, target: "single" },
  "toxic-splash": { id: "toxic-splash", name: "Éclaboussure acide", type: "magic", damage: "earth", power: 6, accuracy: 92, target: "single", status: ["poison"], statusChance: 0.65 },
  "venom-wave": { id: "venom-wave", name: "Vague toxique", type: "magic", damage: "magic", power: 6, accuracy: 90, target: "all", status: ["poison"], statusChance: 0.45 },
  "hydra-fangs": { id: "hydra-fangs", name: "Crocs multiples", type: "physical", damage: "pierce", power: 8, accuracy: 91, target: "single", status: ["poison"], statusChance: 0.4 },
  "tempest-dive": { id: "tempest-dive", name: "Piqué fulgurant", type: "physical", damage: "slash", power: 8, accuracy: 96, target: "single" },
  "cyclone-burst": { id: "cyclone-burst", name: "Déflagration d'air", type: "magic", damage: "wind", power: 8, accuracy: 94, target: "all" },
  "frost-nova": { id: "frost-nova", name: "Nova de givre", type: "magic", damage: "ice", power: 8, accuracy: 93, target: "all", status: ["slow"], statusChance: 0.55 },
  "glacial-lance": { id: "glacial-lance", name: "Lance boréale", type: "magic", damage: "ice", power: 9, accuracy: 95, target: "single", status: ["slow"], statusChance: 0.5 },
  "ice-barrier": { id: "ice-barrier", name: "Égide de givre", type: "buff", damage: "ice", power: 0, accuracy: 100, target: "single" },
  "flame-lash": { id: "flame-lash", name: "Fouet ardent", type: "magic", damage: "fire", power: 9, accuracy: 92, target: "single", status: ["burn"], statusChance: 0.6 },
  "lava-breath": { id: "lava-breath", name: "Souffle de magma", type: "magic", damage: "fire", power: 8, accuracy: 90, target: "all", status: ["burn"], statusChance: 0.45 },
  "inferno-wave": { id: "inferno-wave", name: "Onde infernale", type: "magic", damage: "fire", power: 10, accuracy: 92, target: "all", status: ["burn"], statusChance: 0.55 },
  "ember-guard": { id: "ember-guard", name: "Manteau de braise", type: "buff", damage: "fire", power: 0, accuracy: 100, target: "single" },
  "arcane-beam": { id: "arcane-beam", name: "Rayon arcanique", type: "magic", damage: "magic", power: 10, accuracy: 96, target: "single" },
  "arcane-storm": { id: "arcane-storm", name: "Orage arcanique", type: "magic", damage: "magic", power: 9, accuracy: 93, target: "all", status: ["defenseDown"], statusChance: 0.35 },
  "arcane-mend": { id: "arcane-mend", name: "Restauration arcanique", type: "heal", damage: "magic", power: 36, accuracy: 100, target: "all" },
  "celestial-slash": { id: "celestial-slash", name: "Lame céleste", type: "physical", damage: "slash", power: 11, accuracy: 96, target: "single" },
  "halberd-thrust": { id: "halberd-thrust", name: "Estoc sacré", type: "physical", damage: "pierce", power: 11, accuracy: 95, target: "single", status: ["defenseDown"], statusChance: 0.4 },
  "titan-slam": { id: "titan-slam", name: "Frappe titanesque", type: "physical", damage: "blunt", power: 13, accuracy: 86, target: "single", status: ["stun"], statusChance: 0.35 },
  "void-gaze": { id: "void-gaze", name: "Regard du néant", type: "magic", damage: "magic", power: 11, accuracy: 94, target: "all", status: ["slow"], statusChance: 0.4 },
  "primal-burst": { id: "primal-burst", name: "Déferlante primordiale", type: "magic", damage: "magic", power: 12, accuracy: 94, target: "all", status: ["burn"], statusChance: 0.4 },
  "warlord-cleave": { id: "warlord-cleave", name: "Fendoir du seigneur", type: "physical", damage: "slash", power: 14, accuracy: 92, target: "single", status: ["defenseDown"], statusChance: 0.45 },
  "obsidian-smash": { id: "obsidian-smash", name: "Choc d'obsidienne", type: "physical", damage: "blunt", power: 15, accuracy: 87, target: "single", status: ["stun"], statusChance: 0.35 },
  "shadow-reap": { id: "shadow-reap", name: "Fauchage d'ombre", type: "physical", damage: "slash", power: 14, accuracy: 97, target: "single", status: ["poison"], statusChance: 0.45 },
  "chaos-riddle": { id: "chaos-riddle", name: "Énigme du chaos", type: "magic", damage: "magic", power: 13, accuracy: 94, target: "all", status: ["slow"], statusChance: 0.45 },
  "cataclysm-quake": { id: "cataclysm-quake", name: "Séisme du cataclysme", type: "magic", damage: "earth", power: 15, accuracy: 90, target: "all", status: ["stun"], statusChance: 0.25 },
  "ash-breath": { id: "ash-breath", name: "Souffle de cendre", type: "magic", damage: "fire", power: 15, accuracy: 93, target: "all", status: ["burn"], statusChance: 0.6 },
  "sovereign-judgment": { id: "sovereign-judgment", name: "Jugement éternel", type: "magic", damage: "magic", power: 16, accuracy: 96, target: "all", status: ["defenseDown"], statusChance: 0.45 },
  "soul-shatter": { id: "soul-shatter", name: "Brisure d'âme", type: "magic", damage: "magic", power: 16, accuracy: 95, target: "single", status: ["slow"], statusChance: 0.5 },
  "dragon-breath": { id: "dragon-breath", name: "Souffle draconique", type: "magic", damage: "fire", power: 11, accuracy: 92, target: "all", status: ["burn"], statusChance: 0.5 },
  "dragon-claws": { id: "dragon-claws", name: "Griffes du wyrm", type: "physical", damage: "slash", power: 11, accuracy: 94, target: "single", status: ["defenseDown"], statusChance: 0.35 }
};

/** Boss du mode 2J : `boss` désigne la créature, `trophy` la récompense exclusive de chaque survivant. */
export const BOSSES = [
  { id: "frost-colossus-hunt", name: "Le Colosse de givre", difficulty: 8, description: "Une montagne de glace qui balaie tout le groupe.", boss: "frost-colossus", trophy: "colossus-heart", gold: 150 },
  { id: "storm-hydra-hunt", name: "L'Hydre des tempêtes", difficulty: 10, description: "Ses têtes crachent venin et bourrasques sur tout le monde.", boss: "storm-hydra", trophy: "hydra-fang", gold: 250 },
  { id: "abyss-devourer-hunt", name: "Le Dévoreur abyssal", difficulty: 12, description: "Une ombre affamée qui aveugle avant de frapper.", boss: "abyss-devourer", trophy: "abyss-mantle", gold: 400 },
  { id: "origin-titan-hunt", name: "Le Titan des origines", difficulty: 15, description: "Le plus grand péril connu de la lignée.", boss: "origin-titan", trophy: "titan-crown", gold: 700 }
];

/** Les statistiques d'un boss suivent le nombre de joueurs : PV par joueur, puis bonus par joueur supplémentaire. */
export const BOSS_SCALING = { powerPerExtraPlayer: 4, defensePerExtraPlayer: 2 };

export const STATUS = {
  burn: "Brûlure",
  slow: "Ralentissement",
  stun: "Étourdissement",
  poison: "Poison",
  defenseDown: "Défense réduite",
  blind: "Aveuglement",
  offBalance: "Déséquilibre",
  guard: "Protection"
};

export const emptyMastery = keys => Object.fromEntries(keys.map(id => [id, { xp: 0 }]));

export const GAMBLER_BETS = {
  prudent: { label: "Pari prudent", description: "Miser au moins 10 po ou 20% de votre or pour un gain sûr.", betRatio: 0.20, minBet: 10, multiplier: 1.5, baseChance: 0.62, maxCap: 0.95 },
  moderate: { label: "Pari modéré", description: "Miser au moins 25 po ou 35% de votre or pour doubler la mise.", betRatio: 0.35, minBet: 25, multiplier: 2.0, baseChance: 0.48, maxCap: 0.92 },
  bold: { label: "Pari audacieux", description: "Miser au moins 50 po ou 50% de votre or pour un gain substantiel.", betRatio: 0.50, minBet: 50, multiplier: 2.6, baseChance: 0.36, maxCap: 0.88 },
  risky: { label: "Pari risqué", description: "Miser au moins 100 po ou 75% de votre or à haute cote.", betRatio: 0.75, minBet: 100, multiplier: 3.5, baseChance: 0.24, maxCap: 0.82 },
  allin: { label: "Tout ou rien", description: "Miser l'intégralité de votre or (minimum 30 po) pour tenter le jackpot.", betRatio: 1.0, minBet: 30, multiplier: 4.5, baseChance: 0.16, maxCap: 0.78 },
  jackpot: { label: "Coup de folie", description: "Miser l'intégralité de votre fortune (minimum 150 po) sur un tirage extrême.", betRatio: 1.0, minBet: 150, multiplier: 7.0, baseChance: 0.08, maxCap: 0.65 }
};

export const TECHNIQUE_IDS = [
  "concentration",
  "manaExpansion",
  "poisonResistance",
  "manaHeart",
  "arcaneResonance",
  "timeMastery"
];

export const ARCHIVE_TECHNIQUE_IDS = [
  "manaExpansion",
  "manaHeart",
  "arcaneResonance",
  "timeMastery"
];
