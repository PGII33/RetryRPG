import { CREATURES } from "./game-data.js";
import { companionById, elementalById } from "./catalog.js";
import { save } from "./state.js";
import { totals } from "./formulas.js";
import { elementalStats } from "./progression.js";
import { normalizePlayerStatuses } from "./combat-statuses.js";

export function attachCombatGetters(c) {
  if (!c || typeof c !== "object") return c;
  if (!Object.getOwnPropertyDescriptor(c, "enemy")) {
    Object.defineProperty(c, "enemy", {
      get() {
        return this.enemies?.[0] || null;
      },
      enumerable: false,
      configurable: true
    });
  }
  return c;
}

/** Construit l'état initial d'un combat solo ou coopératif. */
export function createCombat({ zone, allies, enemies, log, coopEncounterId = null, stepDelayMs = 500 }) {
  return attachCombatGetters({
    zone,
    isCoop: Boolean(coopEncounterId),
    coopEncounterId,
    allies,
    enemies,
    selectedTarget: 0,
    turn: 1,
    turnQueue: [],
    queueIndex: 0,
    waitingForAllyIndex: null,
    isStepping: false,
    stepDelayMs,
    actingId: null,
    lastTargetId: null,
    log,
    finished: false
  });
}

export function instantiateCreature(creatureId, index = 0, hpScale = 1) {
  const tpl = CREATURES[creatureId];
  if (!tpl) {
    return {
      id: creatureId || "unknown",
      uid: `enemy-${index}`,
      name: creatureId || "Créature",
      hp: 55,
      maxHp: 55,
      defense: 4,
      speed: 8,
      power: 6,
      res: { slash: 0, pierce: 0, blunt: 0, fire: 0, ice: 0, wind: 0, earth: 0, darkness: 0, magic: 0 },
      attacks: ["bite"],
      statuses: []
    };
  }
  const scaledHp = Math.round(tpl.hp * hpScale);
  return {
    id: tpl.id,
    uid: `enemy-${index}`,
    name: tpl.name,
    hp: scaledHp,
    maxHp: scaledHp,
    defense: tpl.defense,
    speed: tpl.speed,
    power: tpl.power,
    res: { ...tpl.res },
    attacks: [...tpl.attacks],
    statuses: []
  };
}

export function enemiesForZone(zone) {
  if (Array.isArray(zone.encounters) && zone.encounters.length) {
    const group = zone.encounters[Math.floor(Math.random() * zone.encounters.length)];
    return group.map((cid, idx) => instantiateCreature(cid, idx));
  }
  const fallbackName = zone.enemy[Math.floor(Math.random() * zone.enemy.length)];
  const hp = 42 + zone.difficulty * 18;
  return [
    {
      id: `zone-${zone.id}`,
      uid: "enemy-0",
      name: fallbackName,
      hp,
      maxHp: hp,
      defense: 4 + zone.difficulty * 2,
      speed: 8 + zone.difficulty,
      power: 5 + zone.difficulty * 2,
      res: {
        slash: zone.difficulty * 2,
        pierce: zone.difficulty,
        blunt: Math.max(0, zone.difficulty - 2),
        fire: zone.difficulty % 3 === 0 ? 28 : 5,
        ice: zone.difficulty % 4 === 0 ? 25 : 5,
        wind: 5,
        earth: zone.difficulty % 2 ? 18 : 4,
        magic: zone.difficulty * 2
      },
      attacks: ["bite"],
      statuses: []
    }
  ];
}

export function buildPlayerAlly(run) {
  const tot = totals();
  const auto = Boolean(run.allyAutoModes?.player);
  return {
    id: "player",
    uid: "ally-0",
    isPlayer: true,
    name: run.name || "Héros",
    hp: run.hp,
    maxHp: run.maxHp,
    mana: run.mana,
    maxMana: Math.ceil(tot.maxMana),
    speed: tot.attackSpeed,
    defense: tot.defense,
    power: tot.strength,
    magicPower: tot.magicPower,
    attacks: run.equippedAttacks,
    auto,
    statuses: normalizePlayerStatuses(run)
  };
}

export function buildCompanionAlly(compId, index, run) {
  const c = companionById(compId);
  if (!c) return null;
  const savedAuto = run.allyAutoModes?.[c.id];
  return {
    id: c.id,
    uid: `ally-${index}`,
    isCompanion: true,
    name: c.name,
    role: c.role,
    hp: c.hp,
    maxHp: c.maxHp,
    mana: c.mana,
    maxMana: c.maxMana,
    speed: c.speed,
    defense: c.defense,
    power: c.power,
    magicPower: c.magicPower,
    attacks: [...c.attacks],
    auto: typeof savedAuto === "boolean" ? savedAuto : c.auto,
    statuses: []
  };
}

export function buildElementalAlly(elemOrId, index, run) {
  const elemental = typeof elemOrId === "string"
    ? elementalById(elemOrId)
    : elemOrId;
  if (!elemental) return null;
  const stats = elementalStats(elemental, run);
  const auto = run.allyAutoModes?.[elemental.id] ?? elemental.auto ?? true;
  return {
    id: elemental.id,
    uid: `ally-${index}`,
    isElemental: true,
    element: elemental.element,
    affinityLevel: stats.affinityLevel,
    name: `${elemental.name} (${stats.affinityLabel})`,
    role: elemental.role,
    hp: stats.hp,
    maxHp: stats.maxHp,
    mana: stats.mana,
    maxMana: stats.maxMana,
    speed: stats.speed,
    defense: stats.defense,
    power: stats.power,
    magicPower: stats.magicPower,
    attacks: stats.attacks,
    auto,
    statuses: []
  };
}

export function buildGuestAlly(snapshot) {
  return {
    id: "player-2",
    uid: "ally-1",
    isGuest: true,
    name: snapshot.name || "Joueur 2",
    hp: snapshot.hp,
    maxHp: snapshot.maxHp,
    mana: snapshot.mana,
    maxMana: snapshot.maxMana,
    speed: snapshot.totals?.attackSpeed || 10,
    defense: snapshot.totals?.defense || 5,
    power: snapshot.totals?.strength || 8,
    magicPower: snapshot.totals?.magicPower || 5,
    attacks: snapshot.equippedAttacks?.length ? [...snapshot.equippedAttacks] : ["punch"],
    auto: Boolean(snapshot.auto),
    statuses: [],
    snapshot
  };
}

export function syncPlayerAllyFromRun(c) {
  const r = save.run;
  const p = c?.allies?.[0];
  if (!r || !p || !p.isPlayer) return;
  const tot = totals();
  p.hp = r.hp;
  p.maxHp = r.maxHp;
  p.mana = r.mana;
  p.maxMana = Math.ceil(tot.maxMana);
  p.speed = tot.attackSpeed;
  p.defense = tot.defense;
  p.power = tot.strength;
  p.magicPower = tot.magicPower;
  p.statuses = normalizePlayerStatuses(r);
}

export function syncRunFromPlayerAlly(c) {
  const r = save.run;
  const p = c?.allies?.[0];
  if (!r || !p || !p.isPlayer) return;
  r.hp = p.hp;
  r.mana = p.mana;
  r.statuses = p.statuses;
}

export function syncGuestRunFromRemoteCombat(remoteCombat) {
  const r = save.run;
  const guestAlly = remoteCombat?.allies?.[1];
  if (!r || !guestAlly) return;
  r.hp = Math.max(0, Math.min(r.maxHp, guestAlly.hp));
  r.mana = Math.max(0, guestAlly.mana);
  r.statuses = Array.isArray(guestAlly.statuses)
    ? guestAlly.statuses.map(s => (typeof s === "object" ? { ...s } : s))
    : [];
  r.allyAutoModes ||= { player: false };
  r.allyAutoModes.guest = Boolean(guestAlly.auto);
}

export function firstLivingEnemyIndex(c) {
  const idx = (c?.enemies || []).findIndex(e => e.hp > 0);
  return idx >= 0 ? idx : 0;
}

export function ensureValidSelectedTarget(c) {
  if (!c?.enemies?.length) return 0;
  if (!c.enemies[c.selectedTarget] || c.enemies[c.selectedTarget].hp <= 0) {
    c.selectedTarget = firstLivingEnemyIndex(c);
  }
  return c.selectedTarget;
}

export function allEnemiesDead(c) {
  return (c?.enemies || []).every(e => e.hp <= 0);
}

/** Personnage d'un joueur, hôte ou invité. */
export const isPlayerUnit = unit => Boolean(unit?.isPlayer || unit?.isGuest);

/** Unité que commande le joueur invité : son personnage et les alliés qu'il a amenés. */
export const isGuestControlled = unit => Boolean(unit?.isGuest || unit?.owner === "guest");

/** À deux joueurs, le combat est perdu quand les deux personnages sont tombés, même s'il reste des alliés. */
export function allAlliesDead(c) {
  const allies = c?.allies || [];
  return (c?.isCoop ? allies.filter(isPlayerUnit) : allies).every(a => a.hp <= 0);
}
